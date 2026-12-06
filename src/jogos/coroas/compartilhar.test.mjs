import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasDoCompartilhar } from './compartilhar.js';
import { LIMITES_S } from './regras.js';
import { NOMES_DAS_CORES, TEXTOS, rotuloDaFatia, textoDoConflito, tituloDoTabuleiro } from './textos.js';
import { montarTextoCompartilhar } from '../diario/compartilhar.js';
import { CONTEUDO_TESTE as C } from './conteudo-teste.mjs';

test('o compartilhar é uma linha, "👑 9×9 em 2:14", sem tabuleiro', () => {
  const nove = { n: 9 };
  assert.deepEqual(linhasDoCompartilhar(nove, { codigo: '6', valor: 134 }), ['👑 9×9 em 2:14']);
  assert.deepEqual(linhasDoCompartilhar(C, { codigo: '0', valor: 15 }), ['👑 7×7 em 0:15']);
  assert.deepEqual(linhasDoCompartilhar(C, null), []);
  const texto = montarTextoCompartilhar({ titulo: 'Coroas', numero: 3, slug: 'coroas', linhas: linhasDoCompartilhar(C, { codigo: '6', valor: 134 }) });
  assert.match(texto, /^Coroas #3\n👑 7×7 em 2:14\n/);
  assert.match(texto, /\/jogos\/coroas\/$/);
  assert.ok(!texto.includes(C.regioes));
  assert.ok(!/[A-J]{5}/.test(texto.replace(/Coroas/, '')));
});

test('rótulos das 17 faixas da comunidade', () => {
  const rotulos = Array.from({ length: LIMITES_S.length + 1 }, (_, i) => rotuloDaFatia(String(i)));
  assert.equal(rotulos.length, 17);
  assert.deepEqual(rotulos.slice(0, 5), ['até 15 s', 'de 15 a 30 s', 'de 30 a 45 s', 'de 45 s a 1 min', 'de 1 a 1,5 min']);
  assert.equal(rotulos[5], 'de 1,5 a 2 min');
  assert.equal(rotulos[13], 'de 20 a 30 min');
  assert.equal(rotulos[14], 'de 30 a 45 min');
  assert.equal(rotulos[15], 'de 45 min a 1 h');
  assert.equal(rotulos[16], 'mais de 1 h');
  assert.equal(new Set(rotulos).size, 17);
  assert.equal(rotuloDaFatia('x'), '');
  assert.equal(rotuloDaFatia('17'), '');
  assert.equal(TEXTOS.fatia('0'), 'até 15 s');
});

test('o título do tabuleiro cita o tamanho e o dia da semana', () => {
  assert.equal(tituloDoTabuleiro(9, '2026-12-11'), 'Tabuleiro 9×9 de sexta-feira');
  assert.equal(tituloDoTabuleiro(10, '2026-12-06'), 'Tabuleiro 10×10 de domingo');
  assert.equal(tituloDoTabuleiro(7, '2026-12-07'), 'Tabuleiro 7×7 de segunda-feira');
});

test('nome falado de cada casa e do conflito', () => {
  assert.equal(TEXTOS.casa(2, 4, 2, TEXTOS.estadoDaCasa.c), 'Linha 3, coluna 5, região C, amarela: coroa');
  assert.equal(TEXTOS.casa(0, 0, 0, TEXTOS.estadoDaCasa['.']), 'Linha 1, coluna 1, região A, salmão: vazia');
  assert.equal(new Set(NOMES_DAS_CORES).size, 10);
  assert.equal(textoDoConflito([]), '');
  assert.equal(textoDoConflito([{ tipo: 'linha', indice: 2, casas: [] }]), 'Mais de uma coroa na linha 3.');
  assert.equal(textoDoConflito([{ tipo: 'coluna', indice: 4, casas: [] }]), 'Mais de uma coroa na coluna 5.');
  assert.equal(textoDoConflito([{ tipo: 'regiao', indice: 2, casas: [] }]), 'Mais de uma coroa na região C.');
  assert.equal(textoDoConflito([{ tipo: 'encostadas', indice: 3, casas: [] }]), 'Coroas encostadas nas linhas 4 e 5.');
  assert.equal(
    textoDoConflito([{ tipo: 'linha', indice: 0, casas: [] }, { tipo: 'coluna', indice: 1, casas: [] }]),
    'Mais de uma coroa na linha 1. Mais 1 conflito.',
  );
});

test('textos aprovados: como jogar com 4 itens e fim', () => {
  assert.equal(TEXTOS.comoJogar.length, 4);
  assert.equal(TEXTOS.fim.resolvido(134000), 'Resolvido em 2:14!');
  assert.equal(TEXTOS.compartilhar(9, 134000), '👑 9×9 em 2:14');
});
