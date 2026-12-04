import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rotuloIntervalo, opcoesIntervalo, tempoRelativo, rotuloDia, montarCronograma, agruparPorDia,
  estadoExecucao, estadoInstagram, horaBrasilia,
} from './agendaLogica.js';

const AGORA = '2026-12-04T15:00:00Z'; // 12:00 em Brasília

test('rotuloIntervalo: 1h, 1h30, 3h30', () => {
  assert.equal(rotuloIntervalo(1), '1h');
  assert.equal(rotuloIntervalo(1.5), '1h30');
  assert.equal(rotuloIntervalo(3.5), '3h30');
  assert.equal(rotuloIntervalo(24), '24h');
});

test('opcoesIntervalo vai de min a max em passos', () => {
  const o = opcoesIntervalo({ min: 1, max: 24, passo: 0.5 });
  assert.equal(o[0], 1);
  assert.equal(o[1], 1.5);
  assert.equal(o.at(-1), 24);
  assert.equal(o.length, 47);
});

test('tempoRelativo', () => {
  assert.equal(tempoRelativo('2026-12-04T17:15:00Z', AGORA), 'em 2 h 15 min');
  assert.equal(tempoRelativo('2026-12-04T15:45:00Z', AGORA), 'em 45 min');
  assert.equal(tempoRelativo('2026-12-04T17:00:00Z', AGORA), 'em 2 h');
  assert.equal(tempoRelativo('2026-12-04T14:40:00Z', AGORA), 'há 20 min');
  assert.equal(tempoRelativo('2026-12-04T15:00:10Z', AGORA), 'agora');
});

test('horaBrasilia e rotuloDia usam America/Sao_Paulo', () => {
  assert.equal(horaBrasilia('2026-12-04T15:05:00Z'), '12:05');
  assert.equal(rotuloDia('2026-12-04T15:05:00Z', AGORA), 'Hoje');
  // 02:30Z do dia 5 ainda é 23:30 do dia 4 em Brasília.
  assert.equal(rotuloDia('2026-12-05T02:30:00Z', AGORA), 'Hoje');
  assert.equal(rotuloDia('2026-12-05T12:00:00Z', AGORA), 'Amanhã');
  assert.match(rotuloDia('2026-12-08T12:00:00Z', AGORA), /08\/12/);
});

test('montarCronograma mistura e ordena; agruparPorDia separa por dia', () => {
  const itens = montarCronograma({
    coletas: ['2026-12-04T16:05:00Z', '2026-12-05T12:05:00Z'],
    instagram: ['2026-12-04T16:10:00Z'],
    newsletter: ['2026-12-05T10:00:00Z'],
  });
  assert.deepEqual(itens.map((i) => i.tipo), ['coleta', 'instagram', 'newsletter', 'coleta']);
  const grupos = agruparPorDia(itens, AGORA);
  assert.deepEqual(grupos.map((g) => [g.rotulo, g.itens.length]), [['Hoje', 2], ['Amanhã', 2]]);
});

test('estadoExecucao', () => {
  assert.deepEqual(estadoExecucao('completed', 'success'), { texto: 'Sucesso', tipo: 'ok' });
  assert.equal(estadoExecucao('completed', 'failure').tipo, 'erro');
  assert.equal(estadoExecucao('completed', 'skipped').texto, 'Pulada');
  assert.equal(estadoExecucao('in_progress', null).texto, 'Em andamento');
  assert.equal(estadoExecucao('queued', null).texto, 'Na fila');
});

test('estadoInstagram: postado, pendente e não postado', () => {
  assert.equal(estadoInstagram({ publicadoEm: AGORA, instagram: { publicado: true, publicadoEm: '2026-12-04T15:10:00Z' } }, AGORA).texto, 'Postado às 12:10');
  assert.equal(estadoInstagram({ publicadoEm: '2026-12-04T10:00:00Z', instagram: { publicado: false } }, AGORA).texto, 'Pendente');
  assert.equal(estadoInstagram({ publicadoEm: '2026-12-02T10:00:00Z', instagram: { publicado: false } }, AGORA).texto, 'Não postado');
});
