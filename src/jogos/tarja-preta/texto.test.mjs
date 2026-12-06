// Texto e palavras comuns da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LETRAS, RE_NORMALIZADA, dividir, normalizar, palavrasDe, tamanhoDaPalavra } from './texto.js';
import { COMUNS, LISTA_COMUNS } from './comuns.js';

test('normalizar tira acento, cedilha e maiúscula', () => {
  assert.equal(normalizar('Ação'), 'acao');
  assert.equal(normalizar('CORAÇÃO'), 'coracao');
  assert.equal(normalizar('Pôr'), 'por');
  assert.equal(normalizar('ÜBER'), 'uber');
  assert.equal(normalizar('país'), 'pais');
});

test('normalizar: º, ª e ² viram letra ou dígito (NFKD)', () => {
  assert.equal(normalizar('1º'), '1o');
  assert.equal(normalizar('2ª'), '2a');
  assert.equal(normalizar('m²'), 'm2');
});

test('normalizar não junta plural nem flexão', () => {
  assert.notEqual(normalizar('rio'), normalizar('rios'));
  assert.notEqual(normalizar('cantar'), normalizar('cantou'));
});

test('dividir alterna separador e palavra, começa e termina com separador', () => {
  assert.deepEqual(dividir('Olá, mundo!'), ['', 'Olá', ', ', 'mundo', '!']);
  assert.deepEqual(dividir('  um'), ['  ', 'um', '']);
  assert.deepEqual(dividir(''), ['']);
  assert.deepEqual(dividir('...'), ['...']);
});

test('dividir: texto que começa com palavra tem separador vazio na frente', () => {
  const partes = dividir('Rio de Janeiro');
  assert.equal(partes[0], '');
  assert.deepEqual(palavrasDe(partes), ['Rio', 'de', 'Janeiro']);
});

test('dividir: hífen e apóstrofo separam; número com ponto vira duas palavras', () => {
  assert.deepEqual(palavrasDe(dividir('guarda-chuva')), ['guarda', 'chuva']);
  assert.deepEqual(palavrasDe(dividir("d'água")), ['d', 'água']);
  assert.deepEqual(palavrasDe(dividir('1.500 km')), ['1', '500', 'km']);
});

test('dividir: parágrafos ficam no separador como \\n e a junção devolve o texto', () => {
  const texto = 'Primeiro parágrafo.\nSegundo (com nota).\n\nTerceiro';
  const partes = dividir(texto);
  assert.ok(partes.some((p, i) => i % 2 === 0 && p.includes('\n')));
  assert.equal(partes.join(''), texto);
  assert.equal(partes.length % 2, 1);
});

test('dividir: letras com marcas combinantes continuam na mesma palavra', () => {
  const decomposto = 'água'; // á decomposto
  assert.deepEqual(palavrasDe(dividir(decomposto)), [decomposto]);
  assert.equal(normalizar(decomposto), 'agua');
});

test('tamanho da palavra conta caracteres, não unidades UTF-16', () => {
  assert.equal(tamanhoDaPalavra('água'), 4);
  assert.equal(MAX_LETRAS, 24);
});

test('RE_NORMALIZADA aceita de 1 a 24 letras e dígitos, e só', () => {
  assert.ok(RE_NORMALIZADA.test('a'));
  assert.ok(RE_NORMALIZADA.test('x'.repeat(24)));
  assert.ok(!RE_NORMALIZADA.test('x'.repeat(25)));
  for (const ruim of ['', 'A', 'á', 'a b', 'a-b', 'ß', 'я']) assert.ok(!RE_NORMALIZADA.test(ruim), ruim);
});

test('comuns: sem forma repetida, tudo normalizado e na faixa do alfabeto', () => {
  assert.equal(new Set(LISTA_COMUNS).size, LISTA_COMUNS.length, 'forma repetida');
  assert.equal(COMUNS.size, LISTA_COMUNS.length);
  for (const p of LISTA_COMUNS) {
    assert.match(p, /^[a-z0-9]+$/, p);
    assert.equal(normalizar(p), p, `${p} não está normalizada`);
  }
  assert.ok(LISTA_COMUNS.length >= 140 && LISTA_COMUNS.length <= 180, 'cerca de 150 palavras');
  for (const p of ['de', 'o', 'que', 'nao', 'ate', 'e', 'a']) assert.ok(COMUNS.has(p), p);
});
