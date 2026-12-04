import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INICIO_MAXIMO, diaDeBrasilia, diaValido, diasEntre, numeroDoDesafio, proximaVirada, segundosDaEtapa, somarDias,
} from './contrato.js';

test('o dia vira às 03:00 UTC (meia-noite de Brasília)', () => {
  assert.equal(diaDeBrasilia(Date.parse('2026-12-15T02:59:59.999Z')), '2026-12-14');
  assert.equal(diaDeBrasilia(Date.parse('2026-12-15T03:00:00.000Z')), '2026-12-15');
});

test('proximaVirada devolve a próxima meia-noite de Brasília', () => {
  assert.equal(proximaVirada(Date.parse('2026-12-15T12:00:00Z')), Date.parse('2026-12-16T03:00:00Z'));
});

test('diasEntre conta dias de calendário, inclusive virada de ano e bissexto', () => {
  assert.equal(diasEntre('2026-12-31', '2027-01-01'), 1);
  assert.equal(diasEntre('2028-02-28', '2028-03-01'), 2);
  assert.equal(diasEntre('2026-12-15', '2026-12-14'), -1);
});

test('somarDias soma e subtrai dias', () => {
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(somarDias('2026-12-15', -15), '2026-11-30');
});

test('diaValido recusa data impossível e formato errado', () => {
  assert.equal(diaValido('2026-12-15'), true);
  assert.equal(diaValido('2026-02-30'), false);
  assert.equal(diaValido('2026-1-01'), false);
  assert.equal(diaValido(20261215), false);
});

test('constantes derivadas e número do desafio', () => {
  assert.equal(INICIO_MAXIMO, 22);
  assert.equal(numeroDoDesafio('2026-12-15', '2026-12-15'), 1);
  assert.equal(numeroDoDesafio('2026-12-15', '2026-12-17'), 3);
  assert.equal(segundosDaEtapa(3), 8);
  assert.equal(segundosDaEtapa(99), 8);
  assert.equal(segundosDaEtapa(-1), 1);
});
