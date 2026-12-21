// Imagem 9:16 do Quanto Custava?: frases, texto alternativo e dados. Preço inventado; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, textoAlternativo } from './imagem.js';

const PRECO = 123457; // centavos
const COMUNIDADE = { tipo: 'categorias', total: 10, codigos: ['1', '2', 'x'], pessoas: [3, 2, 5] };
const EXTRAS = { sequencia: { atual: 2, melhor: 6 }, comunidade: COMUNIDADE, percentil: null };
const ctx = (chutes, codigo) => ({ numero: 21, conteudo: { preco: PRECO }, estado: { chutes }, fim: { codigo, valor: codigo === 'x' ? null : Number(codigo) } });

test('acerto de primeira: "na mosca" e etiqueta do 1º chute', () => {
  const f = frasesDaImagem({ sinais: ['acertou'], acertou: true });
  assert.equal(f.eyebrow, 'Acertei o preço no');
  assert.equal(f.etiqueta, '1º chute');
  assert.equal(f.apoio, 'Na mosca, de primeira.');
  assert.equal(f.pergunta, 'Você acerta o preço?');
});

test('acerto depois de dicas: conta o chute certo', () => {
  const f = frasesDaImagem({ sinais: ['mais_caro', 'mais_barato', 'acertou'], acertou: true });
  assert.equal(f.etiqueta, '3º chute');
  assert.equal(f.apoio, 'Mais caro, mais barato… e na mosca.');
});

test('derrota: o preço escapou, com chutes no plural', () => {
  const f = frasesDaImagem({ sinais: Array(6).fill('mais_caro'), acertou: false });
  assert.equal(f.eyebrow, 'O preço me escapou em');
  assert.equal(f.etiqueta, '6 chutes');
  assert.equal(f.pergunta, 'Você acertaria o preço?');
  assert.equal(frasesDaImagem({ sinais: ['mais_caro'], acertou: false }).etiqueta, '1 chute');
});

test('textoAlternativo para acerto e derrota', () => {
  assert.equal(textoAlternativo({ numero: 21, sinais: ['mais_caro', 'acertou'], acertou: true }), 'Imagem do Quanto Custava? #21: acertei o preço no 2º chute.');
  assert.equal(textoAlternativo({ numero: 21, sinais: Array(6).fill('mais_barato'), acertou: false }), 'Imagem do Quanto Custava? #21: não acertei o preço em 6 chutes.');
});

test('dadosDaImagem traduz cada chute em direção, nunca em valor', () => {
  const d = dadosDaImagem(ctx([50000, 900000, 123000], '3'), EXTRAS);
  assert.deepEqual(d.sinais, ['mais_caro', 'mais_barato', 'acertou']);
  assert.equal(d.acertou, true);
  assert.equal(d.numero, 21);
  assert.deepEqual(d.sequencia, { atual: 2, melhor: 6 });
  assert.deepEqual(d.comunidade, { valor: '50%', rotulo: 'acertaram o preço' });
});

test('dadosDaImagem de derrota: acertou falso e comunidade nula com poucas jogadas', () => {
  const d = dadosDaImagem(ctx([1, 2, 3, 4, 5, 6], 'x'), { ...EXTRAS, comunidade: { ...COMUNIDADE, total: 3, pessoas: [1, 1, 1] } });
  assert.equal(d.acertou, false);
  assert.equal(d.comunidade, null);
  assert.deepEqual(d.sinais, Array(6).fill('mais_caro'));
});

test('sem spoiler: nem os dados nem os textos trazem o preço ou os valores chutados', () => {
  const chutes = [50000, 900000, 123000];
  for (const codigo of ['3', 'x']) {
    const d = dadosDaImagem(ctx(chutes, codigo), EXTRAS);
    const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
    for (const v of [String(PRECO), '1234,57', '1.234,57', '1234.57', ...chutes.map(String)]) assert.ok(!tudo.includes(v), v);
  }
});

test('imagemDoResultado devolve gerar e alt, sem chamar o desenho', () => {
  const r = imagemDoResultado(ctx([123457], '1'), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.equal(r.alt, 'Imagem do Quanto Custava? #21: acertei o preço no 1º chute.');
});

test('a frase de quem acertou combina com as dicas recebidas antes', () => {
  const apoio = (sinais) => frasesDaImagem({ numero: 1, sinais, acertou: true }).apoio;
  assert.equal(apoio(['acertou']), 'Na mosca, de primeira.');
  assert.equal(apoio(['mais_caro', 'mais_barato', 'acertou']), 'Mais caro, mais barato… e na mosca.');
  assert.equal(apoio(['mais_caro', 'mais_caro', 'acertou']), 'Fui subindo o preço até acertar.');
  assert.equal(apoio(['mais_barato', 'acertou']), 'Fui baixando o preço até acertar.');
});
