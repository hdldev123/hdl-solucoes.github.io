// Testes de lerReais, formatarReais e distanciaDoMaisPerto (docs/jogos/quanto-custava/PLANO.md, QC-10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lerReais, formatarReais, distanciaDoMaisPerto } from './valor.js';
import { LIMITE_CENTAVOS } from './regras.js';

test('lerReais aceita as formas da QC-10', () => {
  const casos = {
    1234: 123400, '1234,5': 123450, '1.234,56': 123456, '1234.56': 123456, '1234,56': 123456, '0,5': 50, '0.75': 75, '1.5': 150,
    '1.234': 123400, '12.345': 1234500, '1.234.567': 123456700, 'R$ 12,50': 1250, ' 7 ': 700, '9.999.999,99': 999999999, '007': 700,
  };
  for (const [texto, esperado] of Object.entries(casos)) assert.equal(lerReais(texto), esperado, texto);
});

test('lerReais recusa vazio, letras, negativo, zero e mais de 2 casas', () => {
  for (const ruim of ['', '   ', 'abc', '-5', '12a', '1,234', '1234.567', '0', '0,00', '1.234.56', '1,2,3', ',5', '5,', null, undefined, 12]) {
    assert.equal(lerReais(ruim), null, String(ruim));
  }
});

test('lerReais sinaliza valor acima do teto', () => {
  assert.equal(lerReais('10.000.000,00'), LIMITE_CENTAVOS + 1);
  assert.equal(lerReais('99999999999999999999'), LIMITE_CENTAVOS + 1);
});

test('formatarReais', () => {
  const norm = (t) => t.replace(/[\s ]/g, ' ');
  assert.equal(norm(formatarReais(123456)), 'R$ 1.234,56');
  assert.equal(norm(formatarReais(29)), 'R$ 0,29');
  assert.equal(norm(formatarReais(999999999)), 'R$ 9.999.999,99');
});

test('distanciaDoMaisPerto', () => {
  assert.equal(distanciaDoMaisPerto([], 1000), null);
  assert.deepEqual(distanciaDoMaisPerto([500, 1000], 1000), { exato: true });
  assert.deepEqual(distanciaDoMaisPerto([500, 1300], 1000), { exato: false, pct: 30, sentido: 'acima' });
  assert.deepEqual(distanciaDoMaisPerto([700], 1000), { exato: false, pct: 30, sentido: 'abaixo' });
  assert.deepEqual(distanciaDoMaisPerto([9950000], 10000000), { exato: false, pct: 'menos', sentido: 'abaixo' });
});
