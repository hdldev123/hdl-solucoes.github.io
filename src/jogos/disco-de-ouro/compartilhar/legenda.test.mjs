import test from 'node:test';
import assert from 'node:assert/strict';
import { legendaCompartilhar, textoAlternativo } from './legenda.js';

const musica = (n) => ({ id: `song-${n}`, titulo: `Música ${n}`, artista: `Artista ${n}`, genero: 'mpb', audio: null, capa: null });

test('legenda da campeã traz título, artista, ano e o link do jogo', () => {
  const l = legendaCompartilhar({ tipo: 'campea', itens: [{ ano: 1985, musica: musica(1) }] });
  assert.equal(l, 'Minha campeã no Disco de Ouro: Música 1, de Artista 1 (1985). Qual seria a sua?\nhttps://www.hdlsolucoes.dev.br/jogos/disco-de-ouro/');
});

test('legenda das escolhas concorda no singular e no plural', () => {
  const uma = legendaCompartilhar({ tipo: 'escolhas', itens: [{ ano: 1970, musica: musica(1) }] });
  assert.match(uma, /^Meu Disco de Ouro: 1 música, uma por ano\. Monte o seu:\n/);
  const duas = legendaCompartilhar({ tipo: 'escolhas', itens: [1, 2].map((n) => ({ ano: 1969 + n, musica: musica(n) })) });
  assert.match(duas, /2 músicas, uma por ano/);
  assert.ok(duas.endsWith('/jogos/disco-de-ouro/'));
});

test('texto alternativo descreve a imagem', () => {
  assert.match(textoAlternativo({ tipo: 'campea', itens: [{ ano: 1985, musica: musica(1) }] }), /Música 1.*Artista 1.*1985/);
  const muitas = textoAlternativo({ tipo: 'escolhas', itens: [1, 2, 3, 4, 5, 6].map((n) => ({ ano: 1969 + n, musica: musica(n) })) });
  assert.match(muitas, /6 músicas/);
  assert.match(muitas, /e outras\.$/);
});
