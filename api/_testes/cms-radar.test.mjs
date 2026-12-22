import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerCms } from '../_lib/cms/rotas.js';
import { criarUsuario } from '../_lib/cms/usuarios.js';
import { criarSessao } from '../_lib/cms/sessao.js';

const AGORA = Date.parse('2026-12-04T15:00:00Z');

function criarRedis() {
  const kv = new Map();
  const listas = new Map();
  return {
    kv,
    async get(k) { return kv.get(k) ?? null; },
    async set(k, v) { kv.set(k, v); return 'OK'; },
    async del(k) { return kv.delete(k) ? 1 : 0; },
    async incr(k) { const n = (kv.get(k) || 0) + 1; kv.set(k, n); return n; },
    async expire() { return 1; },
    async sadd(k, ...m) { const s = kv.get(k) || new Set(); m.forEach((x) => s.add(x)); kv.set(k, s); return m.length; },
    async srem() { return 0; },
    async smembers(k) { return [...(kv.get(k) || [])]; },
    async lpush(k, ...v) { const l = listas.get(k) || []; l.unshift(...v); listas.set(k, l); return l.length; },
    async ltrim(k, a, b) { listas.set(k, (listas.get(k) || []).slice(a, b + 1)); return 'OK'; },
    async lrange(k, a, b) { return (listas.get(k) || []).slice(a, b === -1 ? undefined : b + 1); },
    async exists(k) { return kv.has(k) ? 1 : 0; },
    async hset(k, obj) { const h = kv.get(k) || new Map(); for (const [c, v] of Object.entries(obj)) h.set(c, v); kv.set(k, h); return 1; },
    async hget(k, c) { return kv.get(k)?.get(c) ?? null; },
    async hgetall(k) { const h = kv.get(k); return h?.size ? Object.fromEntries(h) : null; },
    async hdel(k, ...cs) { cs.forEach((c) => kv.get(k)?.delete(c)); return 1; },
    async hlen(k) { return kv.get(k)?.size || 0; },
  };
}

const reqFalso = ({ method = 'GET', url = '/api/cms/radar', body } = {}) => ({
  method,
  url,
  query: {},
  body,
  headers: { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) },
});
const resFalso = () => {
  const r = { headers: {}, statusCode: 200, corpo: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (s) => { r.corpo = s ? JSON.parse(s) : null; };
  return r;
};

const assuntos = [
  { chave: 'a', titulo: 'Assunto A', placar: 15, nivel: 'quente', slug: 'post-a' },
  { chave: 'b', titulo: 'Assunto B', placar: 5, nivel: 'frio', slug: null },
];

function criarCaderno({ kits = {}, traducoes = {}, falhaRadar = false, erroKit = null } = {}) {
  const c = {
    gerados: [],
    salvos: [],
    async lerRadar() { if (falhaRadar) throw new Error('redis fora'); return { atualizadoEm: '2026-12-04T14:00:00Z', assuntos }; },
    async lerKit(_r, chave) { return kits[chave] ?? null; },
    async salvarKit(_r, kit) { c.salvos.push(kit); },
    async lerTraducao(_r, chave) { return traducoes[chave] ?? null; },
    async gerarKit(assunto, opcoes) {
      c.gerados.push({ assunto, opcoes });
      if (erroKit) throw erroKit;
      return { chave: assunto.chave, formato: 'testei' };
    },
  };
  return c;
}

async function ambiente({ papel = 'editor', caderno = criarCaderno(), fetchFn } = {}) {
  const redis = criarRedis();
  const u = await criarUsuario(redis, { email: 'ana@hdl.test', nome: 'Ana', papel, senha: 'senha-bem-grande-1' }, AGORA);
  const cookie = `hdl_cms=${await criarSessao(redis, u.email, AGORA)}`;
  const fetch = fetchFn || (async () => ({ ok: true, json: async () => ({ slug: 'post-a', titulo: 'Post A' }) }));
  const handler = criarHandlerCms({
    redis, env: { CADERNO_SALT: 's', SITE_URL: 'https://site.test/', CMS_EMAILS_PERMITIDOS: '@hdl.test' }, agora: () => AGORA, fetch, caderno,
  });
  const chamar = async (req) => { const res = resFalso(); await handler({ ...req, headers: { ...req.headers, cookie } }, res); return res; };
  return { chamar, caderno };
}

const postKit = (body) => reqFalso({ method: 'POST', url: '/api/cms/radar-kit', body });

test('GET radar: devolve assuntos com kitDisponivel', async () => {
  const amb = await ambiente({ papel: 'redator', caderno: criarCaderno({ kits: { a: { chave: 'a' } } }) });
  const r = await amb.chamar(reqFalso());
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.radar.atualizadoEm, '2026-12-04T14:00:00Z');
  assert.deepEqual(r.corpo.radar.assuntos.map((a) => [a.chave, a.kitDisponivel]), [['a', true], ['b', false]]);
  assert.deepEqual(r.corpo.avisos, []);
  assert.equal(r.corpo.agora, new Date(AGORA).toISOString());
});

test('GET radar: anexa tituloPt e resumoPt quando há tradução', async () => {
  const amb = await ambiente({ caderno: criarCaderno({ traducoes: { a: { titulo: 'Título em português', resumo: 'Resumo.' } } }) });
  const r = await amb.chamar(reqFalso());
  const [a, b] = r.corpo.radar.assuntos;
  assert.equal(a.tituloPt, 'Título em português');
  assert.equal(a.resumoPt, 'Resumo.');
  assert.equal(a.titulo, 'Assunto A');
  assert.ok(!('tituloPt' in b));
});

test('GET radar: falha do Redis vira aviso e radar vazio, sem 500', async () => {
  const amb = await ambiente({ caderno: criarCaderno({ falhaRadar: true }) });
  const r = await amb.chamar(reqFalso());
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.corpo.radar, { atualizadoEm: null, assuntos: [] });
  assert.equal(r.corpo.avisos.length, 1);
});

test('POST radar-kit: devolve o kit existente sem gerar', async () => {
  const amb = await ambiente({ caderno: criarCaderno({ kits: { a: { chave: 'a', formato: 'explica-60s' } } }) });
  const r = await amb.chamar(postKit({ chave: 'a' }));
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.kit.formato, 'explica-60s');
  assert.equal(amb.caderno.gerados.length, 0);
});

test('POST radar-kit: gera, passa o post do Caderno quando há slug e salva', async () => {
  const chamadas = [];
  const fetchFn = async (url) => { chamadas.push(String(url)); return { ok: true, json: async () => ({ slug: 'post-a' }) }; };
  const amb = await ambiente({ fetchFn });
  const r = await amb.chamar(postKit({ chave: 'a' }));
  assert.equal(r.statusCode, 200);
  assert.deepEqual(chamadas, ['https://site.test/caderno/posts/post-a.json']);
  assert.deepEqual(amb.caderno.gerados[0].opcoes.post, { slug: 'post-a' });
  assert.equal(amb.caderno.salvos.length, 1);
});

test('POST radar-kit: regerar ignora o kit existente; sem slug não busca post', async () => {
  const chamadas = [];
  const fetchFn = async (url) => { chamadas.push(url); return { ok: false }; };
  const amb = await ambiente({ fetchFn, caderno: criarCaderno({ kits: { b: { chave: 'b' } } }) });
  const r = await amb.chamar(postKit({ chave: 'b', regerar: true }));
  assert.equal(r.statusCode, 200);
  assert.equal(amb.caderno.gerados.length, 1);
  assert.equal(amb.caderno.gerados[0].opcoes.post, null);
  assert.equal(chamadas.length, 0);
});

test('POST radar-kit: chave desconhecida devolve 404', async () => {
  const amb = await ambiente();
  const r = await amb.chamar(postKit({ chave: 'zzz' }));
  assert.equal(r.statusCode, 404);
  assert.match(r.corpo.erro, /radar/);
});

test('POST radar-kit: ErroKit vira 5xx com a mensagem em português', async () => {
  const erro = Object.assign(new Error('x'), { mensagem: 'A IA está indisponível agora.', status: 503 });
  const amb = await ambiente({ caderno: criarCaderno({ erroKit: erro }) });
  const r = await amb.chamar(postKit({ chave: 'a' }));
  assert.equal(r.statusCode, 503);
  assert.equal(r.corpo.erro, 'A IA está indisponível agora.');
  const outro = await ambiente({ caderno: criarCaderno({ erroKit: Object.assign(new Error('y'), { mensagem: 'Resposta inválida.' }) }) });
  assert.equal((await outro.chamar(postKit({ chave: 'a' }))).statusCode, 502);
});

test('POST radar-kit: redator recebe 403 e nada é gerado', async () => {
  const amb = await ambiente({ papel: 'redator' });
  const r = await amb.chamar(postKit({ chave: 'a' }));
  assert.equal(r.statusCode, 403);
  assert.equal(amb.caderno.gerados.length, 0);
});

test('POST radar-kit: limita a 10 gerações por hora por pessoa', async () => {
  const amb = await ambiente();
  for (let i = 0; i < 10; i += 1) assert.equal((await amb.chamar(postKit({ chave: 'a', regerar: true }))).statusCode, 200);
  assert.equal((await amb.chamar(postKit({ chave: 'a', regerar: true }))).statusCode, 429);
});

const getKit = (chave) => reqFalso({ method: 'GET', url: `/api/cms/radar-kit?chave=${chave}` });

test('GET radar-kit: redator lê o kit existente sem gerar', async () => {
  const amb = await ambiente({ papel: 'redator', caderno: criarCaderno({ kits: { a: { chave: 'a', formato: 'testei' } } }) });
  const r = await amb.chamar(getKit('a'));
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.kit.formato, 'testei');
  assert.equal(amb.caderno.gerados.length, 0);
});

test('GET radar-kit: sem kit devolve 404 em português e não gera', async () => {
  const amb = await ambiente({ papel: 'redator' });
  const r = await amb.chamar(getKit('b'));
  assert.equal(r.statusCode, 404);
  assert.match(r.corpo.erro, /kit/);
  assert.equal(amb.caderno.gerados.length, 0);
});

test('POST radar-kit passa orcamentoMs de 50 s ao gerar', async () => {
  const amb = await ambiente();
  await amb.chamar(postKit({ chave: 'a' }));
  assert.equal(amb.caderno.gerados[0].opcoes.orcamentoMs, 50_000);
});
