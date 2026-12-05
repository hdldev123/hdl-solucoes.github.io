import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutGrade, LARGURA, ALTURA } from './imagem.js';

const L = LARGURA - 160;
const A = 820;
const altura = ({ linhas, lado, gap }) => linhas * lado + (linhas - 1) * gap;

test('exporta as dimensões 9:16', () => {
  assert.equal(LARGURA, 1080);
  assert.equal(ALTURA, 1920);
});

test('uma capa só fica grande, no máximo 640', () => {
  assert.deepEqual(layoutGrade(1, L, A), { colunas: 1, lado: 640, gap: 0, linhas: 1 });
});

test('a grade cabe na área e usa o menor número de colunas possível', () => {
  for (const n of [2, 4, 9, 20, 57]) {
    const g = layoutGrade(n, L, A);
    assert.ok(altura(g) <= A, `n=${n} estoura a altura`);
    assert.ok(g.colunas * g.lado + (g.colunas - 1) * g.gap <= L, `n=${n} estoura a largura`);
    assert.equal(g.linhas, Math.ceil(n / g.colunas));
    if (g.colunas > 1) {
      // Com uma coluna a menos, não caberia.
      const c = g.colunas - 1;
      const gap = c <= 3 ? 24 : c <= 6 ? 16 : 12;
      const lado = Math.floor((L - gap * (c - 1)) / c);
      const linhas = Math.ceil(n / c);
      assert.ok(linhas * lado + (linhas - 1) * gap > A, `n=${n} cabia com ${c} colunas`);
    }
  }
});

test('os 57 anos ficam com capas legíveis', () => {
  assert.ok(layoutGrade(57, L, A).lado >= 70);
});
