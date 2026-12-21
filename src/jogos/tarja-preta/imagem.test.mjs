// Imagem 9:16 da Tarja Preta: frases, texto alternativo e dados. Artigo inventado; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, textoAlternativo } from './imagem.js';
import { VALOR_NAO_REVELOU, resumoDaPartida } from './regras.js';
import { dividir } from './texto.js';

const TEXTO = 'O Zorbo-Mar é um peixe fictício. O zorbo vive no mar quente, e o mar dele é calmo.\nA ação do peixe: nadar. Peixes nadam; o peixe zorbo não nada em rios.';
const C = { titulo: dividir('Zorbo do Mar'), partes: dividir(TEXTO), pagina: 'Exemplo inventado 9', revid: 9, dataRevisao: '2026-01-01' };
const COMUNIDADE = { tipo: 'faixas', total: 30, limites: [10, 20, 30], melhorMenor: true, pessoas: [10, 10, 5, 5] };
const EXTRAS = { sequencia: { atual: 5, melhor: 9 }, comunidade: COMUNIDADE, percentil: 40 };
const DICA = { dica: true };
const ctx = (jogadas, valor) => ({ numero: 14, conteudo: C, jogadas, fim: { codigo: '3', valor } });

test('vitória sem dicas: carimbo REVELADO e porcentagem do texto', () => {
  const f = frasesDaImagem({ palpites: 3, dicas: 0, venceu: true, porcento: 45 });
  assert.deepEqual(f, { eyebrow: 'Revelei o título em', apoio: 'Sem dicas · 45% do texto à mostra', carimbo: 'REVELADO', pergunta: 'Você revela o título?' });
});

test('vitória com dicas: singular e plural', () => {
  assert.equal(frasesDaImagem({ palpites: 3, dicas: 1, venceu: true, porcento: 10 }).apoio, 'Com 1 dica · 10% do texto à mostra');
  assert.equal(frasesDaImagem({ palpites: 3, dicas: 2, venceu: true, porcento: 10 }).apoio, 'Com 2 dicas · 10% do texto à mostra');
});

test('derrota: carimbo SIGILOSO e quantos palpites tentou', () => {
  const f = frasesDaImagem({ palpites: 1, dicas: 0, venceu: false, porcento: 5 });
  assert.equal(f.eyebrow, 'Tentei 1 palpite');
  assert.equal(f.carimbo, 'SIGILOSO');
  assert.equal(f.pergunta, 'Você revelaria o título?');
  assert.equal(frasesDaImagem({ palpites: 400, dicas: 0, venceu: false, porcento: 5 }).eyebrow, 'Tentei 400 palpites');
});

test('textoAlternativo: vitória com e sem dica e derrota', () => {
  assert.equal(textoAlternativo({ numero: 14, palpites: 3, dicas: 0, venceu: true }), 'Imagem da Tarja Preta #14: revelei o título em 3 palpites.');
  assert.equal(textoAlternativo({ numero: 14, palpites: 1, dicas: 2, venceu: true }), 'Imagem da Tarja Preta #14: revelei o título em 1 palpite, com 2 dicas.');
  assert.equal(textoAlternativo({ numero: 14, palpites: 30, dicas: 1, venceu: false }), 'Imagem da Tarja Preta #14: não revelei o título, com 1 dica.');
});

test('dadosDaImagem de vitória: palpites do valor, dicas contadas à parte e porcentagem do texto', () => {
  const jogadas = ['peixe', DICA, 'mar', 'zorbo'];
  const d = dadosDaImagem(ctx(jogadas, 4), EXTRAS);
  assert.equal(d.venceu, true);
  assert.equal(d.palpites, 4);
  assert.equal(d.dicas, 1);
  assert.equal(d.numero, 14);
  assert.equal(d.porcento, resumoDaPartida(C, ['peixe', 'mar', 'zorbo']).textoPorcento);
  assert.deepEqual(d.sequencia, { atual: 5, melhor: 9 });
  assert.deepEqual(d.comunidade, { valor: '40%', rotulo: 'usaram mais palpites' });
});

test('dadosDaImagem de derrota: conta os palpites escritos, sem as dicas', () => {
  const d = dadosDaImagem(ctx(['peixe', DICA, DICA, 'mar'], VALOR_NAO_REVELOU), EXTRAS);
  assert.equal(d.venceu, false);
  assert.equal(d.palpites, 2);
  assert.equal(d.dicas, 2);
  const semValor = dadosDaImagem(ctx(['peixe'], null), EXTRAS);
  assert.equal(semValor.venceu, false);
});

test('dadosDaImagem sem percentil não leva o número da comunidade', () => {
  assert.equal(dadosDaImagem(ctx(['zorbo'], 1), { ...EXTRAS, percentil: null }).comunidade, null);
});

test('sem spoiler: nem os dados nem os textos trazem o título nem o artigo', () => {
  for (const [jogadas, valor] of [[['peixe', 'zorbo', 'mar'], 3], [['peixe', 'zorbo', 'mar'], VALOR_NAO_REVELOU]]) {
    const d = dadosDaImagem(ctx(jogadas, valor), EXTRAS);
    const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
    const minusculo = tudo.toLowerCase();
    for (const p of ['zorbo', 'peixe', 'exemplo inventado', 'mar quente']) assert.ok(!minusculo.includes(p), p);
  }
});

test('imagemDoResultado devolve gerar e alt, sem chamar o desenho', () => {
  const r = imagemDoResultado(ctx(['zorbo'], 1), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.equal(r.alt, 'Imagem da Tarja Preta #14: revelei o título em 1 palpite.');
});
