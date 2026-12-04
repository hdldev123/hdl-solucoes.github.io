// Função única do Caderno (api/caderno/[rota].js): despacho por caminho, sem mudar as URLs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerCaderno, nomeDaRota, ROTAS_CADERNO } from '../_lib/caderno/rotas.js';

function redisFalso() {
  const kv = new Map();
  const conj = (k) => (kv.has(k) ? kv.get(k) : kv.set(k, new Set()).get(k));
  return {
    async incr(k) { const n = (kv.get(k) || 0) + 1; kv.set(k, n); return n; },
    async expire() { return 1; },
    async get(k) { return kv.get(k) ?? null; },
    async set(k, v) { kv.set(k, v); return 'OK'; },
    async sadd(k, ...m) { const s = conj(k); let n = 0; for (const x of m) if (!s.has(x)) { s.add(x); n++; } return n; },
    async srem(k, ...m) { const s = conj(k); let n = 0; for (const x of m) if (s.delete(x)) n++; return n; },
    async sismember(k, m) { return conj(k).has(m) ? 1 : 0; },
    async scard(k) { return conj(k).size; },
    async smembers(k) { return [...conj(k)]; },
    async lrange() { return []; },
  };
}
function reqFalso({ method = 'GET', url, body, headers = {} }) {
  const json = method === 'POST' ? { 'content-type': 'application/json' } : {};
  // Como na Vercel: req.query traz a query string e o segmento dinâmico (rota).
  const u = new URL(url, 'http://x');
  const query = { ...Object.fromEntries(u.searchParams), rota: u.pathname.split('/').pop() };
  return { method, url, query, body, headers: { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...json, ...headers } };
}
function resFalso() {
  const r = { headers: {}, statusCode: 200, corpo: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (s) => { r.corpo = s ? JSON.parse(s) : null; };
  return r;
}
const fetchOk = async () => ({ ok: true, headers: { get: () => 'application/json' } });
const SLUG = 'noticia-de-teste-20261125';
const V1 = '11111111-1111-4111-8111-111111111111';

async function chamar(req, deps) {
  const res = resFalso();
  await criarHandlerCaderno(deps)(req, res);
  return res;
}

test('a função única atende exatamente curtir, denunciar e interacoes', () => {
  assert.deepEqual(Object.keys(ROTAS_CADERNO).sort(), ['curtir', 'denunciar', 'interacoes']);
});

test('nomeDaRota lê só o caminho, nunca ?rota=', () => {
  assert.equal(nomeDaRota({ url: '/api/caderno/curtir' }), 'curtir');
  assert.equal(nomeDaRota({ url: '/api/caderno/interacoes?slug=x' }), 'interacoes');
  assert.equal(nomeDaRota({ url: '/api/caderno/x?rota=curtir' }), 'x');
  assert.equal(nomeDaRota({ url: '/api/caderno/../cms/conteudo' }), '');
  assert.equal(nomeDaRota({ url: '/api/caderno/a/b' }), '');
});

test('rota desconhecida responde 404 sem tocar no Redis', async () => {
  const r = await chamar(reqFalso({ url: '/api/caderno/nao-existe' }), { redis: null, fetchFn: fetchOk });
  assert.equal(r.statusCode, 404);
  assert.equal(r.headers['cache-control'], 'no-store');
});

test('curtir e interacoes continuam funcionando pela mesma URL', async () => {
  const deps = { redis: redisFalso(), fetchFn: fetchOk };
  const curtiu = await chamar(reqFalso({
    method: 'POST', url: '/api/caderno/curtir', body: { slug: SLUG }, headers: { 'x-visitante': V1 },
  }), deps);
  assert.equal(curtiu.statusCode, 200);
  assert.deepEqual(curtiu.corpo, { curtidas: 1, curtiu: true });

  const lido = await chamar(reqFalso({ url: `/api/caderno/interacoes?slug=${SLUG}`, headers: { 'x-visitante': V1 } }), deps);
  assert.equal(lido.statusCode, 200);
  assert.equal(lido.corpo.curtidas, 1);
  assert.equal(lido.corpo.curtiu, true);
});

test('o método continua sendo conferido por rota', async () => {
  const r = await chamar(reqFalso({ url: '/api/caderno/curtir' }), { redis: redisFalso(), fetchFn: fetchOk });
  assert.equal(r.statusCode, 405);
});
