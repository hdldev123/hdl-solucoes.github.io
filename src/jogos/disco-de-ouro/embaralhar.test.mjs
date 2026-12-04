import test from 'node:test';
import assert from 'node:assert/strict';
import { embaralhar, novaSemente } from './embaralhar.js';
import { lerProgresso, gravarProgresso, lerSemente, lerVolume, gravarVolume, lerModoRapido, gravarModoRapido } from './progresso.js';
import { CHAVES_LOCAIS } from './contrato.js';

const IDS = Array.from({ length: 10 }, (_, i) => `song-1970-m${i}`);

test('mesma semente e mesmo ano dão a mesma ordem, com as 10 cartas', () => {
  const a = embaralhar(IDS, 12345, 1974);
  assert.deepEqual(a, embaralhar(IDS, 12345, 1974));
  assert.deepEqual([...a].sort(), [...IDS].sort());
  assert.notDeepEqual(a, embaralhar(IDS, 12345, 1975));
  assert.notDeepEqual(a, embaralhar(IDS, 54321, 1974));
});

test('a primeira posição varia entre sementes (sem vantagem fixa)', () => {
  const primeiros = new Map();
  for (let s = 0; s < 2000; s++) {
    const p = embaralhar(IDS, s, 1980)[0];
    primeiros.set(p, (primeiros.get(p) || 0) + 1);
  }
  assert.equal(primeiros.size, 10);
  for (const n of primeiros.values()) assert.ok(n > 120 && n < 290, `distribuição desigual: ${n}`);
});

function armazenamento() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    m,
  };
}

test('semente é criada uma vez e reaproveitada', () => {
  const s = armazenamento();
  const a = lerSemente(s);
  assert.equal(lerSemente(s), a);
  assert.ok(Number.isInteger(novaSemente()));
});

test('progresso local ignora lixo e volta ao padrão', () => {
  const s = armazenamento();
  assert.deepEqual(lerProgresso(s), { versao: 1, escolhas: {}, somenteAparelho: false, pendentes: [] });
  gravarProgresso({ versao: 1, escolhas: { 1970: 'song-1970-a' }, somenteAparelho: true, pendentes: ['1970', '1971', '1970'] }, s);
  assert.deepEqual(lerProgresso(s), { versao: 1, escolhas: { 1970: 'song-1970-a' }, somenteAparelho: true, pendentes: ['1970'] });
  s.setItem(CHAVES_LOCAIS.progresso, '{quebrado');
  assert.deepEqual(lerProgresso(s).escolhas, {});
  s.setItem(CHAVES_LOCAIS.progresso, JSON.stringify({ versao: 1, escolhas: { abc: 'x', 1971: 5 } }));
  assert.deepEqual(lerProgresso(s).escolhas, {});
});

test('volume e modo rápido têm padrão e limites', () => {
  const s = armazenamento();
  assert.equal(lerVolume(s), 80);
  gravarVolume(140, s);
  assert.equal(lerVolume(s), 100);
  assert.equal(lerModoRapido(s), false);
  gravarModoRapido(true, s);
  assert.equal(lerModoRapido(s), true);
});

test('sem armazenamento, nada quebra', () => {
  const quebrado = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() {} };
  assert.equal(lerVolume(quebrado), 80);
  gravarVolume(10, quebrado);
  assert.ok(Number.isInteger(lerSemente(quebrado)));
});
