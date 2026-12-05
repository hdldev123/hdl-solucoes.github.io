import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularSequencia, gravarHistorico, lerHistorico, registrarResultado, MAX_DIAS_HISTORICO } from './sequencia.js';
import { somarDias } from './dia.js';
import { armazenamentoFalso } from './armazenamento-falso.mjs';

const reg = (vitoria = true, numero = 1) => ({ numero, codigo: vitoria ? '1' : 'x', vitoria });
const vazio = () => lerHistorico('zz', armazenamentoFalso());

test('o primeiro resultado do dia vale', () => {
  let h = registrarResultado(vazio(), '2026-12-10', reg(true));
  const igual = registrarResultado(h, '2026-12-10', reg(false));
  assert.equal(igual, h);
  assert.equal(h.dias['2026-12-10'].vitoria, true);
});

test('sequência conta dias seguidos com vitória; derrota e buraco cortam', () => {
  let h = vazio();
  for (const [d, v] of [['2026-12-08', true], ['2026-12-09', true], ['2026-12-10', true]]) h = registrarResultado(h, d, reg(v));
  assert.equal(calcularSequencia(h, '2026-12-10').atual, 3);
  // Hoje ainda não jogou: a sequência de ontem continua valendo.
  assert.equal(calcularSequencia(h, '2026-12-11').atual, 3);
  assert.equal(calcularSequencia(h, '2026-12-12').atual, 0);
  h = registrarResultado(h, '2026-12-11', reg(false));
  const s = calcularSequencia(h, '2026-12-11');
  assert.deepEqual([s.atual, s.melhor, s.jogados, s.vitorias], [0, 3, 4, 3]);
});

test('grava e lê no aparelho, usa a chave da sigla e descarta lixo', () => {
  const arm = armazenamentoFalso();
  gravarHistorico('zz', registrarResultado(vazio(), '2026-12-10', reg(true, 4)), arm);
  assert.ok(arm.dados.has('hdl-jogos:zz:historico'));
  assert.equal(lerHistorico('zz', arm).dias['2026-12-10'].numero, 4);
  const sujo = armazenamentoFalso({ 'hdl-jogos:zz:historico': JSON.stringify({ versao: 1, melhor: 2, dias: { 'lixo': reg(), '2026-12-10': { numero: 0 }, '2026-12-11': reg() } }) });
  const h = lerHistorico('zz', sujo);
  assert.deepEqual(Object.keys(h.dias), ['2026-12-11']);
  assert.deepEqual(lerHistorico('zz', armazenamentoFalso({ 'hdl-jogos:zz:historico': '{' })).dias, {});
});

test('poda o histórico em 400 dias', () => {
  let h = vazio();
  for (let i = 0; i < MAX_DIAS_HISTORICO + 5; i++) h = registrarResultado(h, somarDias('2025-01-01', i), reg());
  assert.equal(Object.keys(h.dias).length, MAX_DIAS_HISTORICO);
  assert.ok(!h.dias['2025-01-01']);
});
