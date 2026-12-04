import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenarParaAparelho, lerSementePA } from './embaralhar-opcoes.js';
import { CHAVES_LOCAIS } from './contrato.js';

const OPCOES = ['1', '2', '3', '4'];

test('mesma semente dá a mesma ordem; semente diferente muda', () => {
  const a = ordenarParaAparelho(OPCOES, 12345, 7);
  assert.deepEqual(a, ordenarParaAparelho(OPCOES, 12345, 7));
  assert.deepEqual([...a].sort(), OPCOES);
  const outras = new Set();
  for (let s = 0; s < 50; s++) outras.add(ordenarParaAparelho(OPCOES, s, 7).join());
  assert.ok(outras.size > 1);
});

test('lerSementePA cria, grava na chave própria e reaproveita', () => {
  const m = new Map();
  const arm = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  const s = lerSementePA(arm);
  assert.ok(Number.isInteger(s) && s >= 0 && s <= 0xffffffff);
  assert.equal(m.get(CHAVES_LOCAIS.semente), JSON.stringify(s));
  assert.equal(lerSementePA(arm), s);
  m.set(CHAVES_LOCAIS.semente, '"lixo"');
  assert.ok(Number.isInteger(lerSementePA(arm)));
  assert.ok(Number.isInteger(lerSementePA(null)));
});
