import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRelogio, decorrido, formatarTempo, iniciar, pausar } from './relogio.js';

test('o relógio anda só entre iniciar e pausar', () => {
  let r = criarRelogio();
  assert.equal(decorrido(r, 5000), 0, 'parado não anda');
  r = iniciar(r, 1000);
  assert.equal(decorrido(r, 4500), 3500);
  r = pausar(r, 4500);
  assert.equal(decorrido(r, 99999), 3500, 'pausado não anda (aba oculta)');
  r = iniciar(r, 100000);
  assert.equal(decorrido(r, 102000), 5500);
});

test('iniciar e pausar repetidos não mudam nada', () => {
  const r = iniciar(criarRelogio(), 10);
  assert.equal(iniciar(r, 500), r);
  const p = pausar(criarRelogio(2000), 10);
  assert.deepEqual(p, { acumuladoMs: 2000, desde: null });
});

test('volta salvo: o tempo guardado continua de onde parou', () => {
  const r = iniciar(criarRelogio(134000), 0);
  assert.equal(decorrido(r, 1000), 135000);
  assert.equal(criarRelogio(-5).acumuladoMs, 0);
  assert.equal(criarRelogio(NaN).acumuladoMs, 0);
  assert.equal(criarRelogio(1500.9).acumuladoMs, 1500);
});

test('relógio de parede que volta no tempo nunca dá valor negativo', () => {
  assert.equal(decorrido(iniciar(criarRelogio(), 5000), 1000), 0);
});

test('formatarTempo: m:ss e h:mm:ss', () => {
  assert.equal(formatarTempo(0), '0:00');
  assert.equal(formatarTempo(999), '0:00');
  assert.equal(formatarTempo(134000), '2:14');
  assert.equal(formatarTempo(600000), '10:00');
  assert.equal(formatarTempo(3600000), '1:00:00');
  assert.equal(formatarTempo(3723000), '1:02:03');
  assert.equal(formatarTempo(-5), '0:00');
});
