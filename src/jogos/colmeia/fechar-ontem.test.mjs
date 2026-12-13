// Encerrar a partida de ontem (docs/jogos/colmeia/PLANO.md, seção 9, CM-Q2 (a)), com o armazenamento falso da base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { armazenamentoFalso } from '../diario/armazenamento-falso.mjs';
import { gravarPartida, lerPartida, lerPendenteAnterior, partidaNova, rotacionarPartida } from '../diario/partida-local.js';
import { refazerPartida } from '../diario/refazer.js';
import { calcularSequencia, gravarHistorico, lerHistorico } from '../diario/sequencia.js';
import { REGRAS } from './regras.js';
import { comFechamentoDeOntem, fecharOntem, guardarDia, lerDiaGuardado } from './fechar-ontem.js';

// Conteúdo inventado; pontos: 1 + 14 (pangrama) + 5 + 1 = 21.
const C = Object.freeze({ letras: 'abcdefg', centro: 'a', palavras: ['abcd', 'cabdefg', 'dagge', 'fagd'] });
const ONTEM = '2026-12-09';
const HOJE = '2026-12-10';
const SIGLA = 'cm';

function cenario({ jogadas = [0, 1], fim = null, dia = ONTEM, guardado = ONTEM } = {}) {
  const arm = armazenamentoFalso();
  if (guardado) guardarDia({ dia: guardado, numero: 4, conteudo: C }, arm);
  gravarPartida(SIGLA, { ...partidaNova(dia, REGRAS.versao), jogadas, fim, envio: fim ? { situacao: 'enviado', enviadoEm: 1, registrado: true } : null }, arm);
  return arm;
}

test('o dia guardado volta como foi gravado e conteúdo corrompido é ignorado', () => {
  const arm = armazenamentoFalso();
  assert.equal(lerDiaGuardado(arm), null);
  guardarDia({ dia: ONTEM, numero: 4, conteudo: C }, arm);
  assert.deepEqual(lerDiaGuardado(arm), { dia: ONTEM, numero: 4, conteudo: C });
  assert.ok(arm.dados.get('hdl-jogos:cm:dia').length < 1024);
  for (const lixo of ['{', 'null', JSON.stringify({ dia: ONTEM, numero: 0, conteudo: C }), JSON.stringify({ dia: 'x', numero: 1, conteudo: C }), JSON.stringify({ dia: ONTEM, numero: 1, conteudo: { letras: 'abc' } })]) {
    assert.equal(lerDiaGuardado(armazenamentoFalso({ 'hdl-jogos:cm:dia': lixo })), null);
  }
});

test('encerra a partida de ontem sem fim e com palavra: fim pelas regras, envio pendente e sequência', () => {
  const arm = cenario();
  assert.equal(fecharOntem(HOJE, arm), 'encerrada');
  const p = lerPartida(SIGLA, ONTEM, REGRAS.versao, arm);
  assert.deepEqual(p?.jogadas, [0, 1, { encerrar: true }]);
  assert.deepEqual(p?.envio, { situacao: 'pendente' });
  const esperado = refazerPartida(REGRAS, C, [0, 1, { encerrar: true }]);
  assert.ok(esperado);
  assert.deepEqual(p?.fim, esperado);
  const h = lerHistorico(SIGLA, arm);
  assert.deepEqual(h.dias[ONTEM], { numero: 4, codigo: esperado.codigo, vitoria: true });
  assert.equal(calcularSequencia(h, HOJE).atual, 1);
});

test('a casca move a partida encerrada para os pendentes e a reenvia com o dia de ontem', () => {
  const arm = cenario();
  fecharOntem(HOJE, arm);
  rotacionarPartida(SIGLA, HOJE, arm);
  assert.deepEqual(lerPendenteAnterior(SIGLA, HOJE, arm), { dia: ONTEM, jogadas: [0, 1, { encerrar: true }] });
  assert.equal(arm.dados.has('hdl-jogos:cm:partida'), false);
});

test('não encerra partida sem palavra, nem a que já terminou, nem jogada que não confere', () => {
  const vazia = cenario({ jogadas: [] });
  assert.equal(fecharOntem(HOJE, vazia), 'sem_palavra');
  assert.equal(lerPartida(SIGLA, ONTEM, REGRAS.versao, vazia)?.fim, null);
  assert.deepEqual(lerHistorico(SIGLA, vazia).dias, {});

  const fim = { codigo: '5', valor: 30 };
  const terminada = cenario({ jogadas: [0, { encerrar: true }], fim });
  const antes = JSON.stringify(lerPartida(SIGLA, ONTEM, REGRAS.versao, terminada));
  assert.equal(fecharOntem(HOJE, terminada), 'ja_terminou');
  assert.equal(JSON.stringify(lerPartida(SIGLA, ONTEM, REGRAS.versao, terminada)), antes);
  assert.deepEqual(lerHistorico(SIGLA, terminada).dias, {});

  const ruim = cenario({ jogadas: [0, 9] });
  assert.equal(fecharOntem(HOJE, ruim), 'invalida');
  assert.deepEqual(lerPartida(SIGLA, ONTEM, REGRAS.versao, ruim)?.jogadas, [0, 9]);
});

test('não mexe na partida de hoje nem em dia que não é o de ontem', () => {
  const hoje = cenario({ jogadas: [0], dia: HOJE, guardado: ONTEM });
  const antes = hoje.dados.get('hdl-jogos:cm:partida');
  assert.equal(fecharOntem(HOJE, hoje), 'sem_partida');
  assert.equal(hoje.dados.get('hdl-jogos:cm:partida'), antes);
  assert.deepEqual(lerHistorico(SIGLA, hoje).dias, {});

  const mesmoDia = cenario({ jogadas: [0], dia: HOJE, guardado: HOJE });
  assert.equal(fecharOntem(HOJE, mesmoDia), 'sem_dia');
  assert.equal(mesmoDia.dados.get('hdl-jogos:cm:partida'), antes);

  const antiga = cenario({ jogadas: [0], dia: '2026-12-08', guardado: '2026-12-08' });
  assert.equal(fecharOntem(HOJE, antiga), 'sem_dia');
  assert.equal(lerPartida(SIGLA, '2026-12-08', REGRAS.versao, antiga)?.fim, null);

  assert.equal(fecharOntem(HOJE, armazenamentoFalso()), 'sem_dia');
  assert.equal(fecharOntem('hoje', cenario()), 'sem_dia');
});

test('a sequência anterior fica e o primeiro resultado do dia vale', () => {
  const arm = cenario();
  gravarHistorico(SIGLA, { versao: 1, dias: { '2026-12-08': { numero: 3, codigo: '2', vitoria: true } }, melhor: 1 }, arm);
  assert.equal(fecharOntem(HOJE, arm), 'encerrada');
  const h = lerHistorico(SIGLA, arm);
  assert.equal(calcularSequencia(h, HOJE).atual, 2);
  assert.equal(Object.keys(h.dias).length, 2);
  // Segunda chamada: a partida já tem fim, nada muda.
  assert.equal(fecharOntem(HOJE, arm), 'ja_terminou');
  assert.deepEqual(lerHistorico(SIGLA, arm), h);
});

test('o cliente encerra a de ontem com o dia do servidor, depois do desafio carregado', async () => {
  const chamadas = [];
  const cliente = {
    desafio: async (dia) => {
      if (dia === 'erro') throw new Error('409');
      return { dia: HOJE, status: 'ativo' };
    },
    comunidade: async () => 'ok',
  };
  const c = comFechamentoDeOntem(cliente, (hoje) => chamadas.push(hoje));
  assert.equal(await c.comunidade(), 'ok');
  assert.deepEqual(await c.desafio('2026-12-09'), { dia: HOJE, status: 'ativo' });
  assert.deepEqual(chamadas, [HOJE]);
  await assert.rejects(c.desafio('erro'));
  assert.deepEqual(chamadas, [HOJE]);
  const quebrado = comFechamentoDeOntem(cliente, () => {
    throw new Error('armazenamento');
  });
  assert.deepEqual(await quebrado.desafio('x'), { dia: HOJE, status: 'ativo' });
});
