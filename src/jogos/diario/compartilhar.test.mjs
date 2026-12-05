import test from 'node:test';
import assert from 'node:assert/strict';
import { compartilharTexto, montarTextoCompartilhar } from './compartilhar.js';
import { compartilharTexto as doPA } from '../primeiro-acorde/compartilhar.js';

test('o texto termina com o link do jogo, sem barra extra nem quebra de linha', () => {
  const t = montarTextoCompartilhar({ titulo: 'Coroas', numero: 7, linhas: ['👑👑⬛', '⏱ 1:02'], slug: 'coroas' });
  assert.equal(t, 'Coroas #7\n👑👑⬛\n⏱ 1:02\nhttps://www.hdlsolucoes.dev.br/jogos/coroas/');
  assert.ok(t.endsWith('https://www.hdlsolucoes.dev.br/jogos/coroas/'));
  assert.equal(montarTextoCompartilhar({ titulo: 'Colmeia', numero: 1, linhas: 'só uma', slug: 'colmeia' }), 'Colmeia #1\nsó uma\nhttps://www.hdlsolucoes.dev.br/jogos/colmeia/');
  assert.ok(montarTextoCompartilhar({ titulo: 'T', numero: 1, linhas: [], slug: 'tarja-preta' }).endsWith('/jogos/tarja-preta/'));
});

test('o Primeiro Acorde reexporta a mesma função', () => {
  assert.equal(doPA, compartilharTexto);
});

test('compartilha, copia, cancela e falha como antes', async () => {
  assert.equal(await compartilharTexto('x', { share: async () => {} }), 'compartilhado');
  assert.equal(await compartilharTexto('x', { share: async () => { throw Object.assign(new Error(), { name: 'AbortError' }); } }), 'cancelado');
  assert.equal(await compartilharTexto('x', { share: async () => { throw new Error(); }, clipboard: { writeText: async () => {} } }), 'copiado');
  assert.equal(await compartilharTexto('x', {}), 'falhou');
});
