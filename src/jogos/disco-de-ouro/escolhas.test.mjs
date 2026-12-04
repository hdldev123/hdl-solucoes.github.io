import test from 'node:test';
import assert from 'node:assert/strict';
import { enviarPendentes, juntarEscolhas } from './escolhas.js';
import { ErroApi } from './api/cliente.js';

const catalogo = {
  versao: 1, jogo: 'disco-de-ouro', edicao: 'todos-os-generos', geradoEm: '2026-12-03T12:00:00Z',
  anos: Object.fromEntries([1970, 1971, 1972].map((a) => [String(a), Array.from({ length: 10 }, (_, i) => ({
    id: `song-${a}-m${i}`, titulo: `M ${a} ${i}`, artista: `A ${i}`, genero: 'mpb', audio: null, capa: null,
  }))])),
};

test('servidor ganha do aparelho, exceto nos anos pendentes; ids fora do catálogo saem', () => {
  const local = { 1970: 'song-1970-m1', 1971: 'song-1971-m1', 1972: 'song-1972-x' };
  const servidor = { 1970: 'song-1970-m2', 1971: 'song-1971-m2' };
  assert.deepEqual(juntarEscolhas(catalogo, local, servidor, ['1971']), { 1970: 'song-1970-m2', 1971: 'song-1971-m1' });
  assert.deepEqual(juntarEscolhas(catalogo, local, null), { 1970: 'song-1970-m1', 1971: 'song-1971-m1' });
});

test('enviarPendentes envia em ordem, para na falha de rede e descarta o que saiu do catálogo', async () => {
  const enviados = [];
  const api = {
    votar: async (ano, id) => {
      if (ano === 1971) throw new ErroApi(400, 'opcao_invalida', '');
      if (ano === 1972) throw new ErroApi(0, 'rede', '');
      enviados.push([ano, id]);
      return {};
    },
  };
  const escolhas = { 1970: 'song-1970-m1', 1971: 'song-1971-m1', 1972: 'song-1972-m1' };
  const faltam = await enviarPendentes(escolhas, ['1970', '1971', '1972'], api);
  assert.deepEqual(enviados, [[1970, 'song-1970-m1']]);
  assert.deepEqual(faltam, ['1972']);
});
