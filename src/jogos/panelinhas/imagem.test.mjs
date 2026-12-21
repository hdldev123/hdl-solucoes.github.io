// Imagem 9:16 da Panelinhas: frases, texto alternativo e dados. Conteúdo inventado; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, textoAlternativo } from './imagem.js';
import { CONTEUDO_TESTE as C } from './conteudo-teste.mjs';

const [G1, G2, G3, G4] = C.grupos.map((g) => g.itens);
const j = (...palavras) => ({ palavras });
const COMUNIDADE = { tipo: 'categorias', total: 20, codigos: ['0', '1', 'x'], pessoas: [8, 4, 8] };
const EXTRAS = { sequencia: { atual: 3, melhor: 5 }, comunidade: COMUNIDADE, percentil: null };
const GANHOU = [j(...G1), j(...G2), j(...G3), j(...G4)];
const COM_ERRO = [j(G1[0], G1[1], G1[2], G2[0]), ...GANHOU];
const PERDEU = [j(...G2), j(G1[0], G3[0], G4[0], G1[1]), j(G1[0], G1[1], G1[2], G3[1]), j(G3[0], G3[1], G4[0], G4[1]), j(G1[0], G2[0], G3[0], G4[0])];

const ctx = (jogadas, fim) => ({ numero: 7, conteudo: C, jogadas, fim });

test('vitória sem erro: frases de "sem erro" e a pergunta do convite', () => {
  const f = frasesDaImagem({ numero: 7, tentativas: [], venceu: true, erros: 0, achados: 4 });
  assert.equal(f.eyebrow, 'Achei os 4 grupos');
  assert.equal(f.heroi, 'Sem erro.');
  assert.equal(f.pergunta, 'Você acha os 4 grupos?');
});

test('vitória com erros: singular, plural e quantas tentativas', () => {
  const t = [[1, 1, 1, 2], [1, 1, 1, 1], [2, 2, 2, 2], [3, 3, 3, 3], [4, 4, 4, 4]];
  assert.equal(frasesDaImagem({ numero: 1, tentativas: t, venceu: true, erros: 1, achados: 4 }).heroi, '1 erro.');
  const f = frasesDaImagem({ numero: 1, tentativas: t, venceu: true, erros: 3, achados: 4 });
  assert.equal(f.heroi, '3 erros.');
  assert.equal(f.apoio, '5 tentativas para fechar a grade.');
});

test('derrota: "Por pouco" com 2 ou mais grupos e "Não foi hoje" com menos', () => {
  const por = frasesDaImagem({ numero: 1, tentativas: [], venceu: false, erros: 4, achados: 2 });
  assert.equal(por.eyebrow, 'Achei 2 de 4 grupos');
  assert.equal(por.heroi, 'Por pouco.');
  assert.equal(por.pergunta, 'Você acharia os 4 grupos?');
  assert.equal(frasesDaImagem({ numero: 1, tentativas: [], venceu: false, erros: 4, achados: 1 }).heroi, 'Não foi hoje.');
});

test('textoAlternativo cobre vitória sem erro, com erros e derrota', () => {
  assert.equal(textoAlternativo({ numero: 7, venceu: true, erros: 0, achados: 4 }), 'Imagem da Panelinhas #7: achei os 4 grupos sem erro.');
  assert.equal(textoAlternativo({ numero: 7, venceu: true, erros: 1, achados: 4 }), 'Imagem da Panelinhas #7: achei os 4 grupos com 1 erro.');
  assert.equal(textoAlternativo({ numero: 7, venceu: true, erros: 2, achados: 4 }), 'Imagem da Panelinhas #7: achei os 4 grupos com 2 erros.');
  assert.equal(textoAlternativo({ numero: 7, venceu: false, erros: 4, achados: 1 }), 'Imagem da Panelinhas #7: achei 1 de 4 grupos.');
});

test('dadosDaImagem de uma vitória: níveis por toque, erros do valor e comunidade', () => {
  const d = dadosDaImagem(ctx(COM_ERRO, { codigo: '1', valor: 1 }), EXTRAS);
  assert.equal(d.numero, 7);
  assert.equal(d.venceu, true);
  assert.equal(d.erros, 1);
  assert.equal(d.achados, 4);
  assert.deepEqual(d.tentativas[0], [1, 1, 1, 2]);
  assert.equal(d.tentativas.length, 5);
  assert.deepEqual(d.sequencia, { atual: 3, melhor: 5 });
  assert.deepEqual(d.comunidade, { valor: '60%', rotulo: 'fecharam a grade hoje' });
});

test('dadosDaImagem de uma derrota: 4 erros, grupos achados e jogada inválida descartada', () => {
  const d = dadosDaImagem(ctx([...PERDEU, null, { palavras: 'x' }], { codigo: 'x' }), EXTRAS);
  assert.equal(d.venceu, false);
  assert.equal(d.erros, 4);
  assert.equal(d.achados, 1);
  assert.equal(d.tentativas.length, 5);
});

test('dadosDaImagem sem comunidade (poucas jogadas) não leva o número', () => {
  const pouca = { ...COMUNIDADE, total: 9, pessoas: [3, 3, 3] };
  assert.equal(dadosDaImagem(ctx(GANHOU, { codigo: '0', valor: 0 }), { ...EXTRAS, comunidade: pouca }).comunidade, null);
  assert.equal(dadosDaImagem(ctx(GANHOU, { codigo: '0', valor: 0 }), { ...EXTRAS, comunidade: null }).comunidade, null);
});

test('sem spoiler: nem os dados nem o texto alternativo trazem palavra ou tema do dia', () => {
  for (const [jogadas, fim] of [[GANHOU, { codigo: '0', valor: 0 }], [COM_ERRO, { codigo: '1', valor: 1 }], [PERDEU, { codigo: 'x' }]]) {
    const d = dadosDaImagem(ctx(jogadas, fim), EXTRAS);
    const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
    for (const p of C.palavras) assert.ok(!tudo.includes(p), p);
    for (const g of C.grupos) assert.ok(!tudo.includes(g.tema), g.tema);
  }
});

test('imagemDoResultado devolve gerar e alt, sem chamar o desenho', () => {
  const r = imagemDoResultado(ctx(GANHOU, { codigo: '0', valor: 0 }), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.equal(r.alt, 'Imagem da Panelinhas #7: achei os 4 grupos sem erro.');
});
