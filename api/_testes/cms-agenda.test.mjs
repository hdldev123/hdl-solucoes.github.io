import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerCms } from '../_lib/cms/rotas.js';
import { criarUsuario } from '../_lib/cms/usuarios.js';
import { criarSessao } from '../_lib/cms/sessao.js';
import { PAPEIS, pode } from '../../src/cms/permissoes.js';
import { CHAVE_CONFIG, chaveInstagramPublicado } from '../_lib/caderno/agenda.js';
import { CHAVE_AUTORAIS, chaveMetricas } from '../_lib/caderno/metricas.js';

const AGORA = Date.parse('2026-12-04T15:00:00Z'); // 12:00 em Brasília

function criarRedis({ mget = false } = {}) {
  const kv = new Map();
  const listas = new Map();
  const r = {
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
    listas,
  };
  if (mget) r.mget = async (...ks) => ks.map((k) => kv.get(k) ?? null);
  return r;
}

const reqFalso = ({ method = 'GET', body, cookie } = {}) => ({
  method,
  url: '/api/cms/agenda',
  query: {},
  body,
  headers: {
    host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...(cookie ? { cookie } : {}),
    ...(method === 'POST' ? { 'content-type': 'application/json' } : {}),
  },
});
const resFalso = () => {
  const r = { headers: {}, statusCode: 200, corpo: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (s) => { r.corpo = s ? JSON.parse(s) : null; };
  return r;
};

const hora = (h) => new Date(AGORA - h * 3600000).toISOString();
const indice = {
  posts: [
    { slug: 'b', titulo: 'Segunda', categoria: 'Direito', publicadoEm: hora(5) },
    { slug: 'a', titulo: 'Mais recente', categoria: 'Tecnologia', publicadoEm: hora(1) },
    { slug: 'c', titulo: 'Antiga', categoria: 'Direito', publicadoEm: hora(30) },
  ],
};

function fetchFalso({ indiceOk = true, github = 'ok' } = {}) {
  const chamadas = [];
  const f = async (url, op = {}) => {
    chamadas.push({ url: String(url), op });
    if (String(url).endsWith('/caderno/index.json')) {
      if (!indiceOk) return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => indice };
    }
    if (String(url).startsWith('https://api.github.com/')) {
      if (github === 'erro') return { ok: false, status: 403, json: async () => ({}) };
      const arq = /workflows\/([^/]+)\/runs/.exec(url)[1];
      return {
        ok: true,
        status: 200,
        json: async () => ({
          workflow_runs: [{
            status: 'completed', conclusion: arq === 'caderno-hdl.yml' ? 'success' : 'failure', event: 'schedule', created_at: hora(1), html_url: `https://github.com/x/runs/${arq}`,
          }],
        }),
      };
    }
    throw new Error('url inesperada');
  };
  f.chamadas = chamadas;
  return f;
}

async function ambiente({ papel = 'editor', fetchFn = fetchFalso(), redis = criarRedis({ mget: true }), env = {} } = {}) {
  const e = { CADERNO_SALT: 's', SITE_URL: 'https://site.test/', GITHUB_DISPATCH_TOKEN: 'tok', ...env };
  const u = await criarUsuario(redis, { email: 'ana@hdl.test', nome: 'Ana', papel, senha: 'senha-bem-grande-1' }, AGORA);
  const token = await criarSessao(redis, u.email, AGORA);
  const cookie = `hdl_cms=${token}`;
  const handler = criarHandlerCms({ redis, env: { ...e, CMS_EMAILS_PERMITIDOS: '@hdl.test' }, agora: () => AGORA, fetch: fetchFn });
  const chamar = async (req) => { const res = resFalso(); await handler({ ...req, headers: { ...req.headers, cookie } }, res); return res; };
  return { redis, chamar, fetchFn };
}

test('agenda: permissão agenda.editar é do administrador e do editor, não do redator', () => {
  assert.ok(PAPEIS.administrador.permissoes.includes('agenda.editar'));
  assert.ok(PAPEIS.editor.permissoes.includes('agenda.editar'));
  assert.ok(!PAPEIS.redator.permissoes.includes('agenda.editar'));
  assert.ok(pode({ papel: 'editor' }, 'agenda.editar'));
});

test('GET agenda: histórico, pendentes, previsão e execuções', async () => {
  const redis = criarRedis({ mget: true });
  redis.kv.set(chaveInstagramPublicado('b'), JSON.stringify({ mediaId: '1', publicadoEm: hora(4.5) }));
  redis.kv.set(chaveInstagramPublicado('c'), { mediaId: '2', publicadoEm: hora(29) }); // objeto já desserializado
  const amb = await ambiente({ redis, papel: 'redator' });
  const r = await amb.chamar(reqFalso());
  assert.equal(r.statusCode, 200);
  const c = r.corpo;
  assert.deepEqual(c.historico.map((h) => h.slug), ['a', 'b', 'c']);
  assert.deepEqual(c.historico[0].instagram, { publicado: false, reel: false, story: false });
  assert.equal(c.historico[1].instagram.publicado, true);
  assert.equal(c.historico[1].instagram.publicadoEm, hora(4.5));
  assert.equal(c.historico[2].instagram.publicado, true);
  assert.equal(c.pendentesInstagram, 1);
  assert.equal(c.previsao.coletas.length, 6);
  assert.equal(c.previsao.newsletter.length, 3);
  assert.ok(c.previsao.instagram.length > 0);
  assert.ok(c.limites.intervaloHoras && c.padrao.coleta);
  assert.equal(c.execucoes.length, 2);
  assert.deepEqual(c.execucoes.map((x) => [x.fluxo, x.conclusao]), [['coleta', 'success'], ['instagram', 'failure']]);
  assert.deepEqual(c.avisos, []);
  const gh = amb.fetchFn.chamadas.find((x) => x.url.includes('api.github.com'));
  assert.equal(gh.op.headers.Authorization, 'Bearer tok');
  assert.match(gh.url, /repos\/hdldev123\/hdl-solucoes\.github\.io\/actions\/workflows\/caderno-hdl\.yml\/runs\?per_page=5/);
  assert.equal(amb.fetchFn.chamadas[0].url, 'https://site.test/caderno/index.json');
});

test('GET agenda: funciona sem mget (gets em paralelo)', async () => {
  const redis = criarRedis();
  redis.kv.set(chaveInstagramPublicado('a'), JSON.stringify({ mediaId: '1', publicadoEm: hora(0.5) }));
  const amb = await ambiente({ redis });
  const r = await amb.chamar(reqFalso());
  assert.equal(r.corpo.historico[0].instagram.publicado, true);
  assert.equal(r.corpo.pendentesInstagram, 1);
});

test('GET agenda: falha do índice e do GitHub viram avisos, nunca 500', async () => {
  const amb = await ambiente({ fetchFn: fetchFalso({ indiceOk: false, github: 'erro' }) });
  const r = await amb.chamar(reqFalso());
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.corpo.historico, []);
  assert.deepEqual(r.corpo.execucoes, []);
  assert.ok(r.corpo.avisos.includes('Não foi possível ler o índice do Caderno.'));
  assert.equal(r.corpo.avisos.length, 2);
  assert.equal(r.corpo.previsao.coletas.length, 6);
});

test('GET agenda: sem token do GitHub, execuções vazias com aviso', async () => {
  const amb = await ambiente({ env: { GITHUB_DISPATCH_TOKEN: '' } });
  const r = await amb.chamar(reqFalso());
  assert.deepEqual(r.corpo.execucoes, []);
  assert.equal(r.corpo.avisos.length, 1);
  assert.equal(amb.fetchFn.chamadas.some((x) => x.url.includes('api.github.com')), false);
});

test('POST agenda: redator recebe 403', async () => {
  const amb = await ambiente({ papel: 'redator' });
  const r = await amb.chamar(reqFalso({ method: 'POST', body: { config: {} } }));
  assert.equal(r.statusCode, 403);
});

test('POST agenda: configuração inválida devolve 422 com erros e não grava', async () => {
  const amb = await ambiente();
  const r = await amb.chamar(reqFalso({ method: 'POST', body: { config: { coleta: { horaInicio: 20, horaFim: 8 } } } }));
  assert.equal(r.statusCode, 422);
  assert.equal(r.corpo.erro, 'A configuração tem campos inválidos.');
  assert.ok(r.corpo.erros.some((e) => e.campo === 'coleta.horaFim'));
  assert.equal(amb.redis.kv.has(CHAVE_CONFIG), false);
});

test('POST agenda: válida grava, registra atividade e GET reflete', async () => {
  const amb = await ambiente();
  const config = {
    coleta: { ativa: true, horaInicio: 6, horaFim: 22, intervaloHoras: 3.5, maxPorRodada: 1 },
    instagram: { ativo: true, horaInicio: 8, horaFim: 21 },
  };
  const r = await amb.chamar(reqFalso({ method: 'POST', body: { config } }));
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.config.meta.atualizadoPor, 'ana@hdl.test');
  assert.ok(amb.redis.kv.has(CHAVE_CONFIG));
  const itens = [...amb.redis.listas.values()].flat().map((s) => (typeof s === 'string' ? JSON.parse(s) : s));
  const ato = itens.find((i) => i.acao === 'agenda-salvar');
  assert.ok(ato);
  assert.equal(ato.detalhe, 'Coleta 06h–22h a cada 3,5h, até 1/rodada; Instagram ligado 08h–21h, stories ligados');
  const g = await amb.chamar(reqFalso());
  assert.equal(g.corpo.config.instagram.horaInicio, 8);
});

test('GET agenda: reel, story, curadoria e previsão detalhada', async () => {
  const redis = criarRedis({ mget: true });
  redis.kv.set(chaveInstagramPublicado('b'), JSON.stringify({ mediaId: '1', publicadoEm: hora(4), story: 'ok' }));
  redis.kv.set(chaveInstagramPublicado('c'), JSON.stringify({ mediaId: '2', publicadoEm: hora(29), story: 'pendente' }));
  redis.kv.set('caderno:instagram:reel:a', JSON.stringify({ mediaId: '3' }));
  redis.kv.set('caderno:instagram:story:a', '1');
  const amb = await ambiente({ redis });
  const c = (await amb.chamar(reqFalso())).corpo;
  const por = Object.fromEntries(c.historico.map((h) => [h.slug, h.instagram]));
  assert.equal(por.a.reel, true);
  assert.equal(por.a.story, true);
  assert.equal(por.a.publicado, false);
  assert.equal(por.b.story, true);
  assert.equal(por.b.reel, false);
  assert.equal(por.c.story, false);
  assert.equal(c.curadoria, true);
  assert.equal(c.pendentesInstagram, 1);
  assert.ok(c.previsao.instagramDetalhada.every((p) => ['carrossel', 'reel'].includes(p.formato)));
  assert.deepEqual(c.previsao.instagramDetalhada.map((p) => p.iso), c.previsao.instagram);
});

test('GET agenda: modo antigo não usa curadoria', async () => {
  const redis = criarRedis({ mget: true });
  redis.kv.set(CHAVE_CONFIG, JSON.stringify({ instagram: { horarios: [] } }));
  const amb = await ambiente({ redis });
  const c = (await amb.chamar(reqFalso())).corpo;
  assert.equal(c.curadoria, false);
  assert.ok(c.previsao.instagramDetalhada.every((p) => p.formato === 'carrossel'));
});

test('GET agenda: desempenho inclui os Reels autorais da lista caderno:instagram:metricas:autorais', async () => {
  const redis = criarRedis({ mget: true });
  const autoral = (id, extra) => ({
    slug: id, formato: 'reel-autoral', mediaId: id, categoria: null, publicadoEm: hora(5), alcance: 5000, curtidas: 1, comentarios: 0, salvamentos: 5, compartilhamentos: 500, tempoMedioAssistidoSeg: 12, permalink: `https://www.instagram.com/reel/${id}/`, ...extra,
  });
  redis.kv.set(CHAVE_AUTORAIS, JSON.stringify(['m1', 'm2', 'm3']));
  redis.kv.set(chaveMetricas('reel-autoral', 'm1'), JSON.stringify(autoral('m1')));
  redis.kv.set(chaveMetricas('reel-autoral', 'm2'), autoral('m2', { tempoMedioAssistidoSeg: 8 }));
  const d = (await (await ambiente({ redis })).chamar(reqFalso())).corpo.desempenho;
  assert.equal(d.total, 2);
  const linha = d.porFormato.find((f) => f.formato === 'reel-autoral');
  assert.equal(linha.posts, 2);
  assert.equal(linha.tempoMedioAssistidoSeg, 10);
  assert.equal(d.melhores[0].permalink.startsWith('https://www.instagram.com/reel/m'), true);
  // lista ausente não quebra
  const semLista = (await (await ambiente()).chamar(reqFalso())).corpo.desempenho;
  assert.equal(semLista.total, 0);
});

test('GET agenda: desempenho resume métricas dos dois formatos; vazio e falha', async () => {
  const redis = criarRedis({ mget: true });
  const m = (formato, slug, extra) => ({
    slug, formato, categoria: 'Direito', publicadoEm: hora(3), alcance: 1000, curtidas: 10, comentarios: 1, salvamentos: 20, compartilhamentos: 50, ...extra,
  });
  redis.kv.set(chaveMetricas('carrossel', 'b'), JSON.stringify(m('carrossel', 'b')));
  redis.kv.set(chaveMetricas('reel', 'a'), m('reel', 'a', { compartilhamentos: 100 }));
  const amb = await ambiente({ redis });
  const d = (await amb.chamar(reqFalso())).corpo.desempenho;
  assert.equal(d.total, 2);
  assert.equal(d.porFormato.length, 2);
  assert.equal(d.melhores[0].slug, 'a');
  assert.equal(d.melhores[0].titulo, 'Mais recente');
  assert.equal(d.melhores[1].titulo, 'Segunda');
  assert.equal(d.porEditoria[0].taxaEnvios, 150 / 2000);

  const vazio = (await (await ambiente()).chamar(reqFalso())).corpo.desempenho;
  assert.equal(vazio.total, 0);

  const quebrado = criarRedis({ mget: true });
  const mgetOk = quebrado.mget;
  quebrado.mget = async (...ks) => {
    if (ks[0].startsWith('caderno:instagram:metricas:')) throw new Error('redis fora');
    return mgetOk(...ks);
  };
  const r = (await (await ambiente({ redis: quebrado })).chamar(reqFalso())).corpo;
  assert.equal(r.desempenho, null);
  assert.ok(r.avisos.some((a) => /métricas/.test(a)));
});

test('GET agenda: Reel autoral fora dos últimos 30 dias não entra no desempenho', async () => {
  const redis = criarRedis({ mget: true });
  const autoral = (id, h) => ({
    slug: id, formato: 'reel-autoral', mediaId: id, categoria: null, publicadoEm: hora(h), alcance: 100, curtidas: 1, comentarios: 0, salvamentos: 0, compartilhamentos: 0, permalink: `https://www.instagram.com/reel/${id}/`,
  });
  redis.kv.set(CHAVE_AUTORAIS, JSON.stringify(['novo', 'velho']));
  redis.kv.set(chaveMetricas('reel-autoral', 'novo'), JSON.stringify(autoral('novo', 24 * 5)));
  redis.kv.set(chaveMetricas('reel-autoral', 'velho'), JSON.stringify(autoral('velho', 24 * 40)));
  const d = (await (await ambiente({ redis })).chamar(reqFalso())).corpo.desempenho;
  assert.equal(d.total, 1);
  assert.equal(d.porFormato.find((f) => f.formato === 'reel-autoral').posts, 1);
});
