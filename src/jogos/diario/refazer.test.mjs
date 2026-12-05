import test from 'node:test';
import assert from 'node:assert/strict';
import { refazerPartida, reproduzirPartida } from './refazer.js';
import { REGRAS_FALSAS as R } from './regras-falsas.mjs';

const conteudo = { alvo: 5 };
const j = (n) => ({ n });

test('aceita partida legal que termina', () => {
  assert.deepEqual(refazerPartida(R, conteudo, [j(5)]), { codigo: '1', valor: 1 });
  assert.deepEqual(refazerPartida(R, conteudo, [j(1), j(9), j(5)]), { codigo: '3', valor: 3 });
  assert.deepEqual(refazerPartida(R, conteudo, [j(1), j(2), j(3)]), { codigo: 'x' });
});

test('recusa jogada depois do fim', () => {
  assert.equal(refazerPartida(R, conteudo, [j(5), j(1)]), null);
});

test('recusa partida sem fim', () => {
  assert.equal(refazerPartida(R, conteudo, []), null);
  assert.equal(refazerPartida(R, conteudo, [j(1), j(2)]), null);
});

test('recusa jogadas demais, mesmo que as primeiras terminem a partida', () => {
  assert.equal(refazerPartida(R, conteudo, [j(1), j(2), j(3), j(4)]), null);
});

test('recusa jogada ilegível ou que não é lista', () => {
  assert.equal(refazerPartida(R, conteudo, [j(1), { n: 'x' }, j(5)]), null);
  assert.equal(refazerPartida(R, conteudo, [null]), null);
  assert.equal(refazerPartida(R, conteudo, 'abc'), null);
  assert.equal(refazerPartida(R, conteudo, undefined), null);
});

test('recusa jogada que as regras recusam e regra que lança exceção', () => {
  const recusa = { ...R, aplicar: () => ({ ok: false, codigo: 'ilegal' }) };
  assert.equal(refazerPartida(recusa, conteudo, [j(1)]), null);
  const quebra = { ...R, aplicar: () => { throw new Error('x'); } };
  assert.equal(refazerPartida(quebra, conteudo, [j(1)]), null);
});

test('reproduzirPartida aceita partida em andamento (para retomar no aparelho)', () => {
  const r = reproduzirPartida(R, conteudo, [j(1)]);
  assert.equal(r?.fim, null);
  assert.deepEqual(r?.estado, { tentativas: [1] });
});
