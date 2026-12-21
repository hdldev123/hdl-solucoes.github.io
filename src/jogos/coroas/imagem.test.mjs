// Imagem 9:16 de Coroas: frases, texto alternativo, dados e regiões decorativas. Tabuleiro inventado; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, regioesDecorativas, textoAlternativo } from './imagem.js';

const REGIOES = 'AAAABBBBCCCCDDDDEEEEFFFFG';
const CONTEUDO = { n: 5, regioes: REGIOES };
const COMUNIDADE = { tipo: 'faixas', total: 50, limites: [60, 120, 300], melhorMenor: true, pessoas: [10, 20, 15, 5] };
const EXTRAS = { sequencia: { atual: 2, melhor: 3 }, comunidade: COMUNIDADE, percentil: 71.4 };
const ctx = (valor) => ({ numero: 9, conteudo: CONTEUDO, jogadas: [{ coroas: [0, 2, 4, 1, 3], ms: (valor ?? 0) * 1000 }], fim: { codigo: '1', valor } });

test('frasesDaImagem mostra o tamanho do tabuleiro e o tempo', () => {
  const f = frasesDaImagem({ n: 7, ms: 125000 });
  assert.equal(f.eyebrow, 'Resolvi o 7×7 em');
  assert.equal(f.tempo, '2:05');
  assert.equal(f.pergunta, 'Você resolve mais rápido?');
  assert.equal(frasesDaImagem({ n: 5, ms: 3725000 }).tempo, '1:02:05');
});

test('textoAlternativo traz número, tabuleiro e tempo', () => {
  assert.equal(textoAlternativo({ numero: 9, n: 5, ms: 65000 }), 'Imagem de Coroas #9: resolvi o tabuleiro 5×5 em 1:05.');
});

test('dadosDaImagem: tempo em ms a partir do valor em segundos, tamanho e percentil da comunidade', () => {
  const d = dadosDaImagem(ctx(125), EXTRAS);
  assert.equal(d.numero, 9);
  assert.equal(d.n, 5);
  assert.equal(d.ms, 125000);
  assert.deepEqual(d.sequencia, { atual: 2, melhor: 3 });
  assert.deepEqual(d.comunidade, { valor: '71%', rotulo: 'foram mais lentos' });
});

test('dadosDaImagem sem percentil ou com poucas jogadas não leva o número da comunidade', () => {
  assert.equal(dadosDaImagem(ctx(125), { ...EXTRAS, percentil: null }).comunidade, null);
  assert.equal(dadosDaImagem(ctx(125), { ...EXTRAS, percentil: 0 }).comunidade, null);
  assert.equal(dadosDaImagem(ctx(125), { ...EXTRAS, comunidade: { ...COMUNIDADE, total: 9 } }).comunidade, null);
});

test('dadosDaImagem devolve null sem tempo numérico no fim', () => {
  assert.equal(dadosDaImagem(ctx(null), EXTRAS), null);
  assert.equal(dadosDaImagem(ctx(undefined), EXTRAS), null);
  assert.equal(dadosDaImagem(ctx('125'), EXTRAS), null);
  assert.equal(dadosDaImagem(ctx(NaN), EXTRAS), null);
  assert.equal(dadosDaImagem(ctx(Infinity), EXTRAS), null);
});

test('imagemDoResultado devolve null sem tempo e { gerar, alt } com tempo', () => {
  assert.equal(imagemDoResultado(ctx(null), EXTRAS), null);
  const r = imagemDoResultado(ctx(65), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.equal(r.alt, 'Imagem de Coroas #9: resolvi o tabuleiro 5×5 em 1:05.');
});

test('regioesDecorativas é determinística: mesma semente, mesma imagem', () => {
  assert.deepEqual(regioesDecorativas(6, 42), regioesDecorativas(6, 42));
  assert.notDeepEqual(regioesDecorativas(8, 1), regioesDecorativas(8, 2));
});

test('regioesDecorativas devolve n×n com índices de 0 a n-1', () => {
  for (const n of [5, 7, 10]) {
    const g = regioesDecorativas(n, 13);
    assert.equal(g.length, n);
    for (const linha of g) {
      assert.equal(linha.length, n);
      for (const v of linha) assert.ok(Number.isInteger(v) && v >= 0 && v <= n - 1, `${v} fora de 0..${n - 1}`);
    }
  }
});

test('sem spoiler: nem os dados nem os textos trazem o tabuleiro do dia nem as posições das coroas', () => {
  const d = dadosDaImagem(ctx(125), EXTRAS);
  const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
  assert.ok(!tudo.includes(REGIOES));
  assert.ok(!tudo.includes('[0,2,4,1,3]'));
  assert.deepEqual(Object.keys(d).sort(), ['comunidade', 'ms', 'n', 'numero', 'sequencia']);
});
