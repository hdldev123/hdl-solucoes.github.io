import test from 'node:test';
import assert from 'node:assert/strict';
import { lerHistorico, gravarHistorico, registrarResultado, calcularSequencia } from './sequencia.js';
import { CHAVES_LOCAIS, somarDias } from './contrato.js';

function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
}
const reg = (numero, resultado = '2') => ({ numero, resultado, historico: 'ea' });
function montar(pares) {
  let h = lerHistorico(memoria());
  for (const [dia, r] of pares) h = registrarResultado(h, dia, reg(1, r));
  return h;
}

test('sequência atravessa meses e anos', () => {
  const h = montar([['2026-12-30', '1'], ['2026-12-31', '2'], ['2027-01-01', '4'], ['2027-01-02', '8']]);
  const r = calcularSequencia(h, '2027-01-02');
  assert.equal(r.atual, 4);
  assert.equal(r.melhor, 4);
  assert.equal(r.jogados, 4);
  assert.equal(r.acertos, 4);
});

test('hoje ainda não jogado mantém a sequência de ontem', () => {
  const h = montar([['2026-12-02', '1'], ['2026-12-03', '2']]);
  assert.equal(calcularSequencia(h, '2026-12-04').atual, 2);
});

test('x zera a sequência (hoje e ontem)', () => {
  const h = montar([['2026-12-02', '1'], ['2026-12-03', '2'], ['2026-12-04', 'x']]);
  const r = calcularSequencia(h, '2026-12-04');
  assert.equal(r.atual, 0);
  assert.equal(r.melhor, 2);
  assert.equal(r.distribuicao.x, 1);
  assert.equal(calcularSequencia(h, '2026-12-05').atual, 0);
});

test('dia pulado zera a sequência', () => {
  const h = montar([['2026-12-01', '1'], ['2026-12-03', '2']]);
  assert.equal(calcularSequencia(h, '2026-12-03').atual, 1);
  assert.equal(calcularSequencia(h, '2026-12-05').atual, 0);
});

test('registrar o mesmo dia duas vezes não muda nada', () => {
  const h1 = registrarResultado(lerHistorico(memoria()), '2026-12-04', reg(5, '2'));
  const h2 = registrarResultado(h1, '2026-12-04', reg(5, 'x'));
  assert.deepEqual(h2, h1);
  assert.equal(h2.dias['2026-12-04'].resultado, '2');
});

test('histórico corrompido vira vazio', () => {
  for (const bruto of ['{nao e json', '"texto"', '{"versao":2,"dias":{},"melhor":3}', '{"versao":1,"dias":[1],"melhor":1}', 'null']) {
    const h = lerHistorico(memoria({ [CHAVES_LOCAIS.historico]: bruto }));
    assert.deepEqual(h, { versao: 1, dias: {}, melhor: 0 });
  }
  const h = lerHistorico(memoria({ [CHAVES_LOCAIS.historico]: JSON.stringify({
    versao: 1, melhor: 1, dias: { '2026-12-04': { numero: 1, resultado: '2', historico: 'ea' }, '2026-13-99': { numero: 1, resultado: '2', historico: '' }, '2026-12-05': { numero: 2, resultado: 'z', historico: '' } },
  }) }));
  assert.deepEqual(Object.keys(h.dias), ['2026-12-04']);
});

test('grava e lê de volta; sem armazenamento não quebra', () => {
  const m = memoria();
  const h = registrarResultado(lerHistorico(m), '2026-12-04', reg(1));
  gravarHistorico(h, m);
  assert.deepEqual(lerHistorico(m), h);
  assert.deepEqual(lerHistorico(null), { versao: 1, dias: {}, melhor: 0 });
  gravarHistorico(h, null);
});

test('poda em 400 dias mantém o melhor', () => {
  let h = lerHistorico(memoria());
  const inicio = '2025-01-01';
  // 5 dias seguidos no começo, depois um dia sim, um dia não (sequências curtas).
  for (let i = 0; i < 5; i++) h = registrarResultado(h, somarDias(inicio, i), reg(i + 1, '2'));
  for (let i = 6; i < 900; i += 2) h = registrarResultado(h, somarDias(inicio, i), reg(i + 1, '2'));
  assert.equal(Object.keys(h.dias).length, 400);
  assert.ok(!h.dias[inicio]);
  assert.equal(h.melhor, 5);
  assert.equal(calcularSequencia(h, somarDias(inicio, 898)).melhor, 5);
});
