import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { executarMetricas } from './instagram-metricas.mjs';
import { ErroInstagram } from './instagram-api.mjs';

const AGORA = new Date('2026-12-20T12:00:00Z');
const hAtras = (h) => new Date(AGORA.getTime() - h * 3600 * 1000).toISOString();

async function criarRaiz(posts) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'met-'));
  await mkdir(path.join(raiz, 'posts'));
  await writeFile(path.join(raiz, 'index.json'), JSON.stringify({ posts }));
  return raiz;
}

function redisFalso(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    m,
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async set(k, v, op = {}) {
      if (op.nx && m.has(k)) return null;
      m.set(k, v);
      return 'OK';
    },
    async del(k) { m.delete(k); return 1; },
  };
}

const post = (slug, h) => ({ slug, categoria: 'Segurança', publicadoEm: hAtras(h) });
const marca = (mediaId, h) => JSON.stringify({ mediaId, publicadoEm: hAtras(h) });
const ENV = { INSTAGRAM_ACCESS_TOKEN: 'tok' };

function clienteFalso(fn) {
  const chamadas = [];
  return { chamadas, async insights(id, metricas) { chamadas.push({ id, metricas }); return fn(id, metricas, chamadas.length); } };
}

test('coleta só o que tem ≥48h, mapeia os campos e pula o já coletado', async () => {
  const raiz = await criarRaiz([post('a', 60), post('b', 10), post('c', 70)]);
  const redis = redisFalso({
    'caderno:instagram:publicado:a': marca('MA', 60),
    'caderno:instagram:publicado:b': marca('MB', 10),
    'caderno:instagram:publicado:c': marca('MC', 70),
    'caderno:instagram:metricas:carrossel:c': '{}',
    'caderno:instagram:reel:a': JSON.stringify({ mediaId: 'RA', publicadoEm: hAtras(55), trial: true }),
  });
  const ig = clienteFalso((id) => ({ reach: 100, likes: 5, comments: 1, saved: 2, shares: 3, views: id === 'RA' ? 900 : undefined }));
  assert.equal(await executarMetricas({ redis, env: ENV, agora: AGORA, raiz, instagram: ig }), 0);
  assert.deepEqual(ig.chamadas.map((c) => c.id).sort(), ['MA', 'RA']);
  assert.equal(redis.m.has('caderno:instagram:metricas:carrossel:b'), false);
  const car = JSON.parse(redis.m.get('caderno:instagram:metricas:carrossel:a'));
  assert.deepEqual(car, {
    slug: 'a', formato: 'carrossel', mediaId: 'MA', categoria: 'Segurança', publicadoEm: hAtras(60), coletadoEm: AGORA.toISOString(),
    alcance: 100, curtidas: 5, comentarios: 1, salvamentos: 2, compartilhamentos: 3, visualizacoes: null, interacoes: null,
  });
  const reel = JSON.parse(redis.m.get('caderno:instagram:metricas:reel:a'));
  assert.equal(reel.visualizacoes, 900);
  assert.equal(reel.formato, 'reel');
});

test('código 100: repete sem views e total_interactions', async () => {
  const raiz = await criarRaiz([post('a', 60)]);
  const redis = redisFalso({ 'caderno:instagram:publicado:a': marca('MA', 60) });
  const ig = clienteFalso((id, metricas, n) => {
    if (n === 1) throw new ErroInstagram({ status: 400, codigo: 100, mensagem: 'metric inválida' });
    return { reach: 7, likes: 1, comments: 0, saved: 0, shares: 0 };
  });
  await executarMetricas({ redis, env: ENV, agora: AGORA, raiz, instagram: ig });
  assert.equal(ig.chamadas.length, 2);
  assert.ok(!ig.chamadas[1].metricas.includes('views') && !ig.chamadas[1].metricas.includes('total_interactions'));
  assert.equal(JSON.parse(redis.m.get('caderno:instagram:metricas:carrossel:a')).alcance, 7);
});

test('erro de permissão: um único aviso e para', async () => {
  const raiz = await criarRaiz([post('a', 60), post('b', 61)]);
  const redis = redisFalso({ 'caderno:instagram:publicado:a': marca('MA', 60), 'caderno:instagram:publicado:b': marca('MB', 61) });
  const ig = clienteFalso(() => { throw new ErroInstagram({ status: 400, codigo: 10, mensagem: 'sem permissão' }); });
  const logs = [];
  const original = console.log;
  console.log = (t) => logs.push(String(t));
  try {
    assert.equal(await executarMetricas({ redis, env: ENV, agora: AGORA, raiz, instagram: ig }), 0);
  } finally {
    console.log = original;
  }
  assert.equal(ig.chamadas.length, 1);
  const avisos = logs.filter((l) => l.startsWith('AVISO'));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /instagram_manage_insights/);
  assert.match(avisos[0], /instagram_business_manage_insights/);
});

test('respeita o limite de chamadas e erro isolado não interrompe', async () => {
  const raiz = await criarRaiz([post('a', 60), post('b', 61), post('c', 62)]);
  const redis = redisFalso({
    'caderno:instagram:publicado:a': marca('MA', 60), 'caderno:instagram:publicado:b': marca('MB', 61), 'caderno:instagram:publicado:c': marca('MC', 62),
  });
  const ig = clienteFalso((id) => {
    if (id === 'MA') throw new ErroInstagram({ status: 400, codigo: 1, mensagem: 'falha qualquer' });
    return { reach: 1 };
  });
  const original = console.log;
  console.log = () => {};
  try {
    await executarMetricas({ redis, env: ENV, agora: AGORA, raiz, instagram: ig, limite: 2 });
  } finally {
    console.log = original;
  }
  assert.equal(ig.chamadas.length, 2);
  assert.equal(redis.m.has('caderno:instagram:metricas:carrossel:b'), true);
  assert.equal(redis.m.has('caderno:instagram:metricas:carrossel:c'), false);
});

test('sem Redis devolve 0', async () => {
  assert.equal(await executarMetricas({ redis: null, env: ENV }), 0);
});
