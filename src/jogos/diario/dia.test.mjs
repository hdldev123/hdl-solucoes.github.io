import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FUSO_BRASILIA_MIN, diaDeBrasilia, diaValido, diasEntre, numeroDoDesafio, proximaVirada, somarDias,
} from './dia.js';
import * as contratoPA from '../primeiro-acorde/contrato.js';

test('o dia vira às 03:00 UTC (meia-noite de Brasília)', () => {
  assert.equal(diaDeBrasilia(Date.parse('2026-12-15T02:59:59.999Z')), '2026-12-14');
  assert.equal(diaDeBrasilia(Date.parse('2026-12-15T03:00:00.000Z')), '2026-12-15');
  assert.equal(diaDeBrasilia(Date.parse('2027-01-01T02:59:59.999Z')), '2026-12-31');
  assert.equal(diaDeBrasilia(Date.parse('2027-01-01T03:00:00.000Z')), '2027-01-01');
});

test('proximaVirada devolve a próxima meia-noite de Brasília', () => {
  assert.equal(proximaVirada(Date.parse('2026-12-15T12:00:00Z')), Date.parse('2026-12-16T03:00:00Z'));
  assert.equal(proximaVirada(Date.parse('2026-12-15T02:59:59.999Z')), Date.parse('2026-12-15T03:00:00Z'));
  // Na própria virada, a próxima é a de 24 h depois.
  assert.equal(proximaVirada(Date.parse('2026-12-15T03:00:00Z')), Date.parse('2026-12-16T03:00:00Z'));
});

test('diaValido aceita só datas reais no formato AAAA-MM-DD', () => {
  assert.equal(diaValido('2026-12-04'), true);
  assert.equal(diaValido('2028-02-29'), true);
  assert.equal(diaValido('2027-02-29'), false);
  assert.equal(diaValido('2026-13-01'), false);
  assert.equal(diaValido('2026-1-1'), false);
  assert.equal(diaValido(20261204), false);
  assert.equal(diaValido(null), false);
});

test('diasEntre, somarDias e numeroDoDesafio contam dias de calendário', () => {
  assert.equal(diasEntre('2026-12-31', '2027-01-01'), 1);
  assert.equal(diasEntre('2026-12-15', '2026-12-14'), -1);
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(numeroDoDesafio('2026-12-15', '2026-12-15'), 1);
  assert.equal(numeroDoDesafio('2026-12-15', '2026-12-17'), 3);
});

test('o contrato do Primeiro Acorde reexporta as mesmas funções do dia', () => {
  assert.equal(contratoPA.diaDeBrasilia, diaDeBrasilia);
  assert.equal(contratoPA.proximaVirada, proximaVirada);
  assert.equal(contratoPA.FUSO_BRASILIA_MIN, FUSO_BRASILIA_MIN);
});
