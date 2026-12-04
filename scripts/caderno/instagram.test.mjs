import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  lerArgs, selecionarCandidatos, montarLegenda, montarHashtags, executarInstagram, deployPronto,
} from './instagram.mjs';
import { criarInstagram, ErroInstagram } from './instagram-api.mjs';

const AGORA = new Date('2026-12-02T12:00:00Z');
const hAtras = (h) => new Date(AGORA.getTime() - h * 3600 * 1000).toISOString();
const TOKEN_SECRET = 'SEGREDO-SECRET-123';
const TOKEN_REDIS = 'SEGREDO-REDIS-456';

function post(slug, h, extra = {}) {
  return {
    slug, titulo: `Título ${slug}`, subtitulo: 's', resumo: 'Resumo da notícia.', categoria: 'Inteligência Artificial',
    tags: ['IA Generativa', 'Google'], publicadoEm: hAtras(h), fontes: [{ nome: 'G1', url: 'u' }, { nome: 'G1', url: 'v' }, { nome: 'Folha', url: 'w' }],
    ...extra,
  };
}

async function criarRaiz(posts) {
  const raiz = await mkdtemp(path.join(os.tmpdir(), 'ig-'));
  await mkdir(path.join(raiz, 'posts'));
  await writeFile(path.join(raiz, 'index.json'), JSON.stringify({ posts }));
  for (const p of posts) await writeFile(path.join(raiz, 'posts', `${p.slug}.json`), JSON.stringify({ ...p, pontosChave: ['a'] }));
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

function fetchOk() {
  return async (url) => ({ status: 200, headers: { get: () => (String(url).endsWith('.jpg') ? 'image/jpeg' : 'application/json') } });
}

const renderizar = { contarSlides: () => 3, renderizarSlide: async (p, n) => Buffer.from(`jpg${n}`) };

function igFalso({ falhaPublicar, tokenAceito, renovar } = {}) {
  const chamadas = [];
  const fabrica = (token) => ({
    async renovarToken() {
      chamadas.push(['renovar', token]);
      if (renovar === 'falha') throw new ErroInstagram({ status: 400, codigo: 100, mensagem: 'falhou' });
      return { access_token: 'NOVO-TOKEN', expires_in: 5184000 };
    },
    async criarItemCarrossel(url) {
      chamadas.push(['item', url, token]);
      if (tokenAceito && token !== tokenAceito) throw new ErroInstagram({ status: 400, codigo: 190, mensagem: 'token inválido' });
      return `item${chamadas.length}`;
    },
    async aguardarContainer(id) { chamadas.push(['aguardar', id]); },
    async criarCarrossel(filhos, legenda) { chamadas.push(['carrossel', filhos, legenda]); return 'car1'; },
    async publicar(id) {
      chamadas.push(['publicar', id]);
      if (falhaPublicar) throw falhaPublicar;
      return 'media1';
    },
  });
  return { fabrica, chamadas };
}

const base = (extra) => ({ agora: AGORA, esperar: async () => {}, renderizar, fetchFn: fetchOk(), ...extra });

test('lerArgs', () => {
  assert.deepEqual(lerArgs(['--dry-run', '--saida=x', '--slug=y']), { dryRun: true, saida: 'x', slug: 'y' });
});

test('seleção: janela de 12h, ordem e marca', () => {
  const posts = [post('novo', 1), post('velho', 5), post('fora', 13), post('futuro', -2), post('marcado', 3)];
  const r = selecionarCandidatos(posts, AGORA, new Set(['marcado']));
  assert.deepEqual(r.map((p) => p.slug), ['velho', 'novo']);
});

test('legenda: estrutura, fontes únicas, aviso de IA e hashtags sanitizadas', () => {
  const l = montarLegenda(post('a', 1, { tags: ['IA Generativa!', 'ia generativa', 'Café', 'a', 'b', 'c', 'd'] }), 'https://x');
  assert.match(l, /^Título a\n\nResumo da notícia\.\n\n📖 Notícia completa no Caderno HDL: link na bio\./);
  assert.match(l, /Fontes: G1, Folha\. Texto produzido com IA a partir das fontes citadas\./);
  const tags = montarHashtags(post('a', 1, { tags: ['IA Generativa!', 'ia generativa', 'Café', 'a', 'b', 'c', 'd'] }));
  assert.deepEqual(tags, ['#CadernoHDL', '#HDLSolucoes', '#tecnologia', '#inteligenciaartificial', '#iagenerativa', '#cafe', '#a', '#b', '#c']);
});

test('legenda: limita a 2200 caracteres encurtando o resumo', () => {
  const l = montarLegenda(post('a', 1, { resumo: 'x'.repeat(5000) }), 'https://x');
  assert.ok(l.length <= 2200);
  assert.ok(l.includes('…'));
  assert.ok(l.includes('#CadernoHDL'));
});

test('interruptor desligado não chama a API', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const r = await executarInstagram(base({ raiz, redis: redisFalso(), instagram: ig.fabrica, env: {} }));
  assert.equal(r, 0);
  assert.equal(ig.chamadas.length, 0);
});

test('fluxo feliz publica N itens + carrossel e grava a marca', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso();
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET, SITE_URL: 'https://site.com/' };
  const r = await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env }));
  assert.equal(r, 0);
  const itens = ig.chamadas.filter((c) => c[0] === 'item');
  assert.equal(itens.length, 3);
  assert.equal(itens[0][1], 'https://site.com/api/caderno/ig/a.1.jpg');
  assert.equal(ig.chamadas.filter((c) => c[0] === 'carrossel').length, 1);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'publicar').length, 1);
  assert.equal(JSON.parse(redis.m.get('caderno:instagram:publicado:a')).mediaId, 'media1');
});

test('publica no máximo 1 por rodada e ignora já publicadas', async () => {
  const raiz = await criarRaiz([post('a', 5), post('b', 1)]);
  const ig = igFalso();
  const redis = redisFalso({ 'caderno:instagram:publicado:a': JSON.stringify({ mediaId: 'x' }) });
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env }));
  assert.ok(redis.m.has('caderno:instagram:publicado:b'));
  assert.equal(ig.chamadas.filter((c) => c[0] === 'publicar').length, 1);
});

test('--slug força notícia fora da janela, mas respeita a marca', async () => {
  const raiz = await criarRaiz([post('velha', 30)]);
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  const ig = igFalso();
  const redis = redisFalso();
  await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env, args: { slug: 'velha' } }));
  assert.ok(redis.m.has('caderno:instagram:publicado:velha'));
  const ig2 = igFalso();
  await executarInstagram(base({ raiz, redis, instagram: ig2.fabrica, env, args: { slug: 'velha' } }));
  assert.equal(ig2.chamadas.length, 0);
});

test('trava existente pula sem chamar a API', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso({ 'caderno:instagram:trava:a': '1' });
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 0);
  assert.equal(ig.chamadas.length, 0);
});

test('falha libera a trava e retorna 1 (erro 4xx)', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso({ falhaPublicar: new ErroInstagram({ status: 400, codigo: 100, mensagem: 'inválido' }) });
  const redis = redisFalso();
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 1);
  assert.equal(redis.m.has('caderno:instagram:trava:a'), false);
  assert.equal(redis.m.has('caderno:instagram:publicado:a'), false);
});

test('limite da Meta (código 4) vira aviso e sai 0', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso({ falhaPublicar: new ErroInstagram({ status: 400, codigo: 4, mensagem: 'limite' }) });
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  assert.equal(await executarInstagram(base({ raiz, redis: redisFalso(), instagram: ig.fabrica, env })), 0);
});

test('renovação: token do secret sem registro é renovado e gravado', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso();
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET, INSTAGRAM_MODO: 'instagram' };
  await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env }));
  assert.equal(ig.chamadas.filter((c) => c[0] === 'renovar').length, 1);
  const reg = JSON.parse(redis.m.get('caderno:instagram:token'));
  assert.equal(reg.token, 'NOVO-TOKEN');
  assert.equal(ig.chamadas.find((c) => c[0] === 'item')[2], 'NOVO-TOKEN');
});

test('renovação: token do Redis recente não renova; antigo renova', async () => {
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET, INSTAGRAM_MODO: 'instagram' };
  const registro = (diasAtras) => JSON.stringify({
    token: TOKEN_REDIS, renovadoEm: new Date(AGORA.getTime() - diasAtras * 86400000).toISOString(), expiraEm: new Date(AGORA.getTime() + 30 * 86400000).toISOString(),
  });
  const raiz = await criarRaiz([post('a', 1)]);

  const ig1 = igFalso();
  await executarInstagram(base({ raiz, redis: redisFalso({ 'caderno:instagram:token': registro(1) }), instagram: ig1.fabrica, env }));
  assert.equal(ig1.chamadas.filter((c) => c[0] === 'renovar').length, 0);
  assert.equal(ig1.chamadas.find((c) => c[0] === 'item')[2], TOKEN_REDIS);

  const ig2 = igFalso();
  await executarInstagram(base({ raiz, redis: redisFalso({ 'caderno:instagram:token': registro(4) }), instagram: ig2.fabrica, env }));
  assert.equal(ig2.chamadas.filter((c) => c[0] === 'renovar').length, 1);
});

test('falha na renovação não derruba a publicação', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso({ renovar: 'falha' });
  const redis = redisFalso();
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET, INSTAGRAM_MODO: 'instagram' };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 0);
  assert.ok(redis.m.has('caderno:instagram:publicado:a'));
  assert.equal(ig.chamadas.find((c) => c[0] === 'item')[2], TOKEN_SECRET);
});

test('erro 190 com token do Redis cai para o secret', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso({ tokenAceito: TOKEN_SECRET });
  const redis = redisFalso({
    'caderno:instagram:token': JSON.stringify({
      token: TOKEN_REDIS, renovadoEm: AGORA.toISOString(), expiraEm: new Date(AGORA.getTime() + 86400000).toISOString(),
    }),
  });
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET, INSTAGRAM_MODO: 'instagram' };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 0);
  assert.ok(redis.m.has('caderno:instagram:publicado:a'));
  assert.equal(redis.m.has('caderno:instagram:token'), false);
});

test('deploy não pronto sai 0 sem publicar', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso();
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  const fetchFn = async () => ({ status: 404, headers: { get: () => '' } });
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env, fetchFn })), 0);
  assert.equal(ig.chamadas.length, 0);
  assert.equal(redis.m.size, 0);
});

test('sem Redis com ativo=true sai 1', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  assert.equal(await executarInstagram(base({ raiz, redis: null, instagram: ig.fabrica, env })), 1);
  assert.equal(ig.chamadas.length, 0);
});

test('dry-run gera slides e legenda sem Redis nem API, usando a mais recente se preciso', async () => {
  const raiz = await criarRaiz([post('antiga', 40)]);
  const saida = await mkdtemp(path.join(os.tmpdir(), 'ig-out-'));
  const r = await executarInstagram(base({ raiz, args: { dryRun: true, saida }, env: {} }));
  assert.equal(r, 0);
  const arqs = (await readdir(saida)).sort();
  assert.deepEqual(arqs, ['antiga-1.jpg', 'antiga-2.jpg', 'antiga-3.jpg', 'antiga-legenda.txt']);
  assert.match(await readFile(path.join(saida, 'antiga-legenda.txt'), 'utf8'), /#CadernoHDL/);
});

test('cliente da API: o token nunca aparece em mensagens de erro', async () => {
  const fetchFn = async () => ({
    ok: false, status: 400, json: async () => ({ error: { code: 100, message: `Invalid token ${TOKEN_SECRET} here` } }),
  });
  const ig = criarInstagram({ token: TOKEN_SECRET, userId: '1', fetchFn });
  await assert.rejects(ig.criarItemCarrossel('https://x/1.jpg'), (e) => {
    assert.ok(e instanceof ErroInstagram);
    assert.equal(e.codigo, 100);
    assert.equal(e.status, 400);
    assert.ok(!e.message.includes(TOKEN_SECRET));
    return true;
  });
  const fetchRede = async () => { throw new Error(`falha em ?access_token=${TOKEN_SECRET}`); };
  await assert.rejects(criarInstagram({ token: TOKEN_SECRET, userId: '1', fetchFn: fetchRede }).publicar('c'), (e) => !e.message.includes(TOKEN_SECRET));
});

test('cliente da API: chamadas, header e espera até FINISHED', async () => {
  const urls = [];
  let estados = ['IN_PROGRESS', 'FINISHED'];
  const fetchFn = async (url, init) => {
    urls.push([String(url), init]);
    if (String(url).includes('fields=status_code')) return { ok: true, status: 200, json: async () => ({ status_code: estados.shift() }) };
    return { ok: true, status: 200, json: async () => ({ id: '99', user_id: '7', access_token: 'n', expires_in: 10 }) };
  };
  const ig = criarInstagram({ token: 'T', modo: 'instagram', fetchFn });
  assert.equal(await ig.criarItemCarrossel('https://x/1.jpg'), '99'); // resolve /me uma vez
  assert.ok(urls[0][0].includes('/v24.0/me?'));
  assert.ok(urls[1][0].endsWith('/v24.0/7/media'));
  assert.equal(urls[1][1].headers.Authorization, 'Bearer T');
  assert.match(urls[1][1].body, /is_carousel_item=true/);
  await ig.aguardarContainer('99', { esperar: async () => {}, intervaloMs: 0 });
  const r = await ig.renovarToken();
  assert.deepEqual(r, { access_token: 'n', expires_in: 10 });
  assert.ok(urls.at(-1)[0].includes('refresh_access_token'));
  estados = ['ERROR'];
  await assert.rejects(ig.aguardarContainer('99', { esperar: async () => {} }), /ERROR/);
});

test('deployPronto: fallback do SPA (200 com HTML) não conta como deploy pronto', async () => {
  const fetchFn = async (url) => ({
    status: 200,
    headers: { get: () => (String(url).endsWith('.jpg') ? 'image/jpeg' : 'text/html; charset=utf-8') },
  });
  assert.equal(await deployPronto('https://site.test', 'noticia-20261201', fetchFn), false);
});

test('cliente unificado: usa graph.facebook.com/v27.0 e descobre o ID por /me/assigned_instagram_accounts', async () => {
  const urls = [];
  const fetchFn = async (url, init) => {
    urls.push([String(url), init]);
    if (String(url).includes('assigned_instagram_accounts')) return { ok: true, status: 200, json: async () => ({ data: [{ id: '1784', username: 'hdlsolucoes' }] }) };
    return { ok: true, status: 200, json: async () => ({ id: '55' }) };
  };
  const ig = criarInstagram({ token: 'T', fetchFn });
  assert.equal(await ig.criarItemCarrossel('https://x/1.jpg'), '55');
  assert.ok(urls[0][0].startsWith('https://graph.facebook.com/v27.0/me/assigned_instagram_accounts?'));
  assert.ok(urls[0][0].includes('fields=id%2Cusername'));
  assert.equal(urls[1][0], 'https://graph.facebook.com/v27.0/1784/media');
  assert.equal(urls[1][1].headers.Authorization, 'Bearer T');
  assert.deepEqual(await ig.obterUsuario(), { id: '1784', username: 'hdlsolucoes' });
});

test('cliente unificado: lista vazia de contas gera erro claro', async () => {
  const fetchFn = async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) });
  const ig = criarInstagram({ token: 'T', fetchFn });
  await assert.rejects(ig.publicar('c'), (e) => e instanceof ErroInstagram && /Nenhuma conta do Instagram atribuída/.test(e.message));
});

test('cliente unificado: renovarToken lança erro', async () => {
  const ig = criarInstagram({ token: 'T', fetchFn: async () => { throw new Error('não deveria chamar'); } });
  await assert.rejects(ig.renovarToken(), (e) => e instanceof ErroInstagram && /não usa renovação/.test(e.message));
});

test('modo unificado: não lê/grava a chave de token, não renova e publica com o secret', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso({
    'caderno:instagram:token': JSON.stringify({ token: TOKEN_REDIS, renovadoEm: hAtras(100), expiraEm: new Date(AGORA.getTime() + 86400000).toISOString() }),
  });
  const lidas = [];
  const getOriginal = redis.get;
  redis.get = async (k) => { lidas.push(k); return getOriginal(k); };
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 0);
  assert.equal(lidas.includes('caderno:instagram:token'), false);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'renovar').length, 0);
  assert.equal(ig.chamadas.find((c) => c[0] === 'item')[2], TOKEN_SECRET);
  assert.equal(JSON.parse(redis.m.get('caderno:instagram:token')).token, TOKEN_REDIS);
  assert.ok(redis.m.has('caderno:instagram:publicado:a'));
});

test('modo unificado: erro 190 retorna 1 com orientação de gerar novo token, sem vazar o token', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso({ tokenAceito: 'OUTRO' });
  const redis = redisFalso();
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  const erros = [];
  const original = console.error;
  console.error = (...a) => erros.push(a.join(' '));
  let r;
  try {
    r = await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env }));
  } finally {
    console.error = original;
  }
  assert.equal(r, 1);
  const saida = erros.join(' | ');
  assert.match(saida, /revogado ou é inválido/);
  assert.match(saida, /Gerar token/);
  assert.ok(!saida.includes(TOKEN_SECRET));
  assert.equal(redis.m.has('caderno:instagram:publicado:a'), false);
  assert.equal(redis.m.has('caderno:instagram:trava:a'), false);
});

test('agenda do CMS: Instagram desligado ou fora da janela não publica (e não chama a API)', async () => {
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  const cfg = (instagram) => JSON.stringify({ coleta: { ativa: true, horaInicio: 6, horaFim: 22, intervaloHoras: 3.5, maxPorRodada: 1 }, instagram });
  for (const instagram of [
    { ativo: false, horaInicio: 6, horaFim: 22 },
    { ativo: true, horaInicio: 14, horaFim: 20 }, // AGORA = 09h BRT
  ]) {
    const raiz = await criarRaiz([post('a', 1)]);
    const ig = igFalso();
    const redis = redisFalso({ 'caderno:agenda:config': cfg(instagram) });
    const r = await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env }));
    assert.equal(r, 0);
    assert.equal(ig.chamadas.length, 0);
    assert.equal(redis.m.has('caderno:instagram:publicado:a'), false);
  }
});

test('agenda do CMS: dentro da janela publica normalmente', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso({ 'caderno:agenda:config': JSON.stringify({ instagram: { ativo: true, horaInicio: 8, horaFim: 10 } }) });
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'publicar').length, 1);
});
