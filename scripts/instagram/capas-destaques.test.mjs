import { test } from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
import { DESTAQUES, renderizarCapa } from './capas-destaques.mjs';

test('ids dos destaques são únicos', () => {
  const ids = DESTAQUES.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('cada capa é um JPEG válido de 1080x1920', async () => {
  for (const destaque of DESTAQUES) {
    const buf = await renderizarCapa(destaque);
    assert.deepEqual([buf[0], buf[1]], [0xFF, 0xD8], `${destaque.id}: SOI`);
    assert.deepEqual([buf[buf.length - 2], buf[buf.length - 1]], [0xFF, 0xD9], `${destaque.id}: EOI`);
    const { width, height } = jpeg.decode(buf, { useTArray: true });
    assert.deepEqual([width, height], [1080, 1920], destaque.id);
  }
});
