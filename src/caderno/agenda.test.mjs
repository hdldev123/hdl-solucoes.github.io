import test from 'node:test';
import assert from 'node:assert/strict';
import { proximaRodada, rotuloProximaAtualizacao } from './agenda.js';

const iso = (s) => proximaRodada(new Date(s)).toISOString();

test('proximaRodada: próxima hora cheia + 5 min dentro de 06h-22h BRT', () => {
  assert.equal(iso('2026-11-25T10:00:00Z'), '2026-11-25T10:05:00.000Z');
  assert.equal(iso('2026-11-25T10:30:00Z'), '2026-11-25T11:05:00.000Z');
  // 09:00Z = 06h BRT
  assert.equal(iso('2026-11-25T08:30:00Z'), '2026-11-25T09:05:00.000Z');
});

test('estritamente após agora', () => {
  assert.equal(iso('2026-11-25T13:05:00Z'), '2026-11-25T14:05:00.000Z');
  assert.equal(iso('2026-11-25T13:04:59Z'), '2026-11-25T13:05:00.000Z');
});

test('virada de dia: depois das 22h BRT vai para 06h05 BRT', () => {
  // 01:05Z = 22h05 BRT ainda cabe; 02:05Z = 23h05 BRT não
  assert.equal(iso('2026-11-26T00:30:00Z'), '2026-11-26T01:05:00.000Z');
  assert.equal(iso('2026-11-26T01:30:00Z'), '2026-11-26T09:05:00.000Z');
  assert.equal(iso('2027-01-01T01:30:00Z'), '2027-01-01T09:05:00.000Z');
});

test('rótulo em Brasília, hoje e amanhã', () => {
  // 15:00 UTC = 12h BRT -> próxima 15:05Z = 12h05
  assert.equal(rotuloProximaAtualizacao(null, new Date('2026-11-25T15:00:00Z')), 'por volta das 12h05');
  // 22:30 BRT (01:30Z) -> próxima 09:05Z = 06h05 do dia seguinte
  assert.equal(rotuloProximaAtualizacao('2020-01-01T00:00:00Z', new Date('2026-11-26T01:30:00Z')), 'amanhã por volta das 06h05');
});

test('usa o índice só se futuro', () => {
  const agora = new Date('2026-11-25T15:00:00Z');
  assert.equal(rotuloProximaAtualizacao('2026-11-25T21:07:00Z', agora), 'por volta das 18h07');
});

test('textoRitmo: usa o resumo da agenda do índice, pausa e padrão', async () => {
  const { textoRitmo } = await import('./agenda.js');
  assert.equal(textoRitmo({ ativa: true, horaInicio: 7, horaFim: 21, intervaloHoras: 2 }), 'Atualizado a cada 2 horas, das 7h às 21h');
  assert.equal(textoRitmo({ ativa: true, horaInicio: 6, horaFim: 22, intervaloHoras: 3.5 }), 'Atualizado a cada 3h30, das 6h às 22h');
  assert.equal(textoRitmo({ ativa: true, horaInicio: 8, horaFim: 18, intervaloHoras: 1 }), 'Atualizado a cada 1 hora, das 8h às 18h');
  assert.equal(textoRitmo({ ativa: false }), 'Atualizações pausadas');
  assert.equal(textoRitmo(undefined), 'Atualizado a cada 3h30, das 6h às 22h');
});
