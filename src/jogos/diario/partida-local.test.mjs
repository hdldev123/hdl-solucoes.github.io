import test from 'node:test';
import assert from 'node:assert/strict';
import { gravarPartida, lerPartida, partidaNova } from './partida-local.js';
import { armazenamentoFalso } from './armazenamento-falso.mjs';

test('a partida de hoje volta como foi gravada, com o envio', () => {
  const arm = armazenamentoFalso();
  const p = { ...partidaNova('2026-12-10', 1), jogadas: [{ n: 1 }, { n: 5 }], fim: { codigo: '2', valor: 2 }, envio: { situacao: 'pendente' } };
  gravarPartida('zz', p, arm);
  assert.ok(arm.dados.has('hdl-jogos:zz:partida'));
  assert.deepEqual(lerPartida('zz', '2026-12-10', 1, arm), p);
  gravarPartida('zz', { ...p, envio: { situacao: 'enviado', enviadoEm: 123, registrado: true } }, arm);
  assert.deepEqual(lerPartida('zz', '2026-12-10', 1, arm)?.envio, { situacao: 'enviado', enviadoEm: 123, registrado: true });
});

test('a troca de dia descarta a partida de ontem', () => {
  const arm = armazenamentoFalso();
  gravarPartida('zz', partidaNova('2026-12-09', 1), arm);
  assert.equal(lerPartida('zz', '2026-12-10', 1, arm), null);
});

test('outra versão das regras e dados corrompidos viram partida nova', () => {
  const arm = armazenamentoFalso();
  gravarPartida('zz', partidaNova('2026-12-10', 1), arm);
  assert.equal(lerPartida('zz', '2026-12-10', 2, arm), null);
  for (const lixo of ['{', 'null', '[]', JSON.stringify({ formato: 1, dia: '2026-12-10', regras: 1, jogadas: 'x' })]) {
    assert.equal(lerPartida('zz', '2026-12-10', 1, armazenamentoFalso({ 'hdl-jogos:zz:partida': lixo })), null);
  }
  const semEnvio = lerPartida('zz', '2026-12-10', 1, armazenamentoFalso({ 'hdl-jogos:zz:partida': JSON.stringify({ ...partidaNova('2026-12-10', 1), envio: { situacao: 'estranha' }, fim: { codigo: '' } }) }));
  assert.equal(semEnvio?.envio, null);
  assert.equal(semEnvio?.fim, null);
});

test('armazenamento que lança erro nunca quebra', () => {
  const quebrado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => {} };
  assert.equal(lerPartida('zz', '2026-12-10', 1, quebrado), null);
  assert.doesNotThrow(() => gravarPartida('zz', partidaNova('2026-12-10', 1), quebrado));
});

// ---------- Pendente de ontem ----------
import { lerPendenteAnterior, reenviarPendenteAnterior, rotacionarPartida } from './partida-local.js';
import { ErroApiJogo } from './api.js';

const terminada = (dia, envio = { situacao: 'pendente' }) => ({ ...partidaNova(dia, 1), jogadas: [{ n: 5 }], fim: { codigo: '1', valor: 1 }, envio });

test('pendente de ontem é guardado à parte, reenviado com o dia de ontem e apagado', async () => {
  const arm = armazenamentoFalso();
  gravarPartida('zz', terminada('2026-12-09'), arm);
  rotacionarPartida('zz', '2026-12-10', arm);
  assert.equal(lerPartida('zz', '2026-12-10', 1, arm), null, 'a partida de ontem saiu da chave de hoje');
  assert.deepEqual(lerPendenteAnterior('zz', '2026-12-10', arm), { dia: '2026-12-09', jogadas: [{ n: 5 }] });
  const enviados = [];
  const r = await reenviarPendenteAnterior('zz', '2026-12-10', async (c) => { enviados.push(c); return {}; }, arm);
  assert.equal(r, 'enviado');
  assert.deepEqual(enviados, [{ dia: '2026-12-09', jogadas: [{ n: 5 }] }]);
  assert.equal(arm.dados.has('hdl-jogos:zz:pendente'), false);
  assert.equal(await reenviarPendenteAnterior('zz', '2026-12-10', async () => assert.fail('não reenvia'), arm), 'nenhum');
});

test('falha de rede mantém o pendente; recusa do servidor o descarta', async () => {
  const arm = armazenamentoFalso();
  gravarPartida('zz', terminada('2026-12-09'), arm);
  rotacionarPartida('zz', '2026-12-10', arm);
  assert.equal(await reenviarPendenteAnterior('zz', '2026-12-10', async () => { throw new ErroApiJogo(0, 'rede', 'x'); }, arm), 'pendente');
  assert.ok(arm.dados.has('hdl-jogos:zz:pendente'));
  assert.equal(await reenviarPendenteAnterior('zz', '2026-12-10', async () => { throw new ErroApiJogo(400, 'resultado_invalido', 'x'); }, arm), 'descartado');
  assert.equal(arm.dados.has('hdl-jogos:zz:pendente'), false);
});

test('pendente de anteontem é descartado sem envio', async () => {
  const arm = armazenamentoFalso();
  gravarPartida('zz', terminada('2026-12-08'), arm);
  rotacionarPartida('zz', '2026-12-10', arm);
  assert.equal(arm.dados.has('hdl-jogos:zz:partida'), false);
  assert.equal(arm.dados.has('hdl-jogos:zz:pendente'), false);
  // Pendente que já estava guardado e envelheceu um dia.
  gravarPartida('zz', terminada('2026-12-09'), arm);
  rotacionarPartida('zz', '2026-12-10', arm);
  assert.equal(await reenviarPendenteAnterior('zz', '2026-12-11', async () => assert.fail('não envia'), arm), 'nenhum');
  assert.equal(arm.dados.has('hdl-jogos:zz:pendente'), false);
});

test('a partida de hoje não é afetada; ontem já enviada ou sem fim não vira pendente', async () => {
  const arm = armazenamentoFalso();
  gravarPartida('zz', terminada('2026-12-10'), arm);
  rotacionarPartida('zz', '2026-12-10', arm);
  assert.equal(lerPartida('zz', '2026-12-10', 1, arm)?.envio?.situacao, 'pendente');
  assert.equal(arm.dados.has('hdl-jogos:zz:pendente'), false);
  for (const p of [terminada('2026-12-09', { situacao: 'enviado', enviadoEm: 1, registrado: true }), partidaNova('2026-12-09', 1)]) {
    gravarPartida('zz', p, arm);
    rotacionarPartida('zz', '2026-12-10', arm);
    assert.equal(arm.dados.has('hdl-jogos:zz:pendente'), false);
    assert.equal(arm.dados.has('hdl-jogos:zz:partida'), false);
  }
});
