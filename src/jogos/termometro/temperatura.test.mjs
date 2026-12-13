// Temperatura pela posição (docs/jogos/termometro/PLANO.md, TM-12 e seção 11.1): bordas, rótulos e barra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOJIS, ROTULOS, larguraDaBarra, rotuloDaPosicao, temperaturaDa } from './temperatura.js';
import { TEMPERATURAS } from './regras.js';

test('a temperatura muda exatamente nas bordas de cada faixa', () => {
  const casos = [
    [1, 'acertou'], [2, 'fervendo'], [10, 'fervendo'], [11, 'muito-quente'], [100, 'muito-quente'], [101, 'quente'], [500, 'quente'],
    [501, 'morno'], [2000, 'morno'], [2001, 'frio'], [5000, 'frio'], [5001, 'gelado'], [13678, 'gelado'], [65535, 'gelado'],
  ];
  for (const [posicao, esperado] of casos) assert.equal(temperaturaDa(posicao), esperado, `posição ${posicao}`);
});

test('todo rótulo tem texto e emoji, e cada faixa de TEMPERATURAS tem os dois (a cor nunca é o único sinal)', () => {
  for (const { id } of TEMPERATURAS) {
    assert.ok(ROTULOS[id], id);
    assert.ok(EMOJIS[id], id);
  }
  assert.equal(rotuloDaPosicao(1), 'Acertou');
  assert.equal(rotuloDaPosicao(7), 'Fervendo');
  assert.equal(rotuloDaPosicao(80), 'Muito quente');
  assert.equal(rotuloDaPosicao(300), 'Quente');
  assert.equal(rotuloDaPosicao(1500), 'Morno');
  assert.equal(rotuloDaPosicao(4000), 'Frio');
  assert.equal(rotuloDaPosicao(9000), 'Gelado');
  assert.equal(new Set(Object.values(EMOJIS)).size, 7, 'emojis diferentes');
});

test('a barra enche na posição 1, nunca some e diminui conforme a posição piora (escala logarítmica)', () => {
  const total = 13678;
  assert.equal(larguraDaBarra(1, total), 100);
  assert.equal(larguraDaBarra(total, total), 3, 'a última deixa só uma marca');
  assert.equal(larguraDaBarra(total * 5, total), 3, 'posição acima do total é limitada');
  let anterior = 100;
  for (const p of [2, 5, 10, 50, 100, 500, 1000, 5000, 13000]) {
    const l = larguraDaBarra(p, total);
    assert.ok(l >= 3 && l <= 100, `${p}: ${l}`);
    assert.ok(l <= anterior, `${p} não pode ser mais larga que a anterior`);
    anterior = l;
  }
  assert.ok(larguraDaBarra(2, total) > larguraDaBarra(100, total));
  assert.ok(larguraDaBarra(10, total) > 70, 'a posição 10 ainda é larga');
  assert.equal(larguraDaBarra(50, 1), 100, 'total inválido não quebra');
});
