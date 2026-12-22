import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  lerArgs, textoAlternativo, selecionarCandidatos, selecionarStoriesPendentes, montarLegenda, montarHashtags, executarInstagram, deployPronto,
  escolherPedido, pontuarNoticia, selecionarMelhor, carregarPesos, storyFeito,
} from './instagram.mjs';
import { PADRAO } from '../../api/_lib/caderno/agenda.js';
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

// Config do CMS sem horários fixos: ativa o fluxo antigo (um carrossel por coleta).
const CONFIG_LEGADA = JSON.stringify({ instagram: { ...PADRAO.instagram, horarios: [] } });

function redisFalso(inicial = {}, { legado = true } = {}) {
  const m = new Map(Object.entries(legado ? { 'caderno:agenda:config': CONFIG_LEGADA, ...inicial } : inicial));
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

const renderizar = {
  contarSlides: () => 3,
  renderizarSlide: async (p, n) => Buffer.from(`jpg${n}`),
  renderizarStory: async (p) => Buffer.from(`story:${p.slug}`),
};

function igFalso({ falhaPublicar, falhaStory, tokenAceito, renovar } = {}) {
  const chamadas = [];
  const fabrica = (token) => ({
    async renovarToken() {
      chamadas.push(['renovar', token]);
      if (renovar === 'falha') throw new ErroInstagram({ status: 400, codigo: 100, mensagem: 'falhou' });
      return { access_token: 'NOVO-TOKEN', expires_in: 5184000 };
    },
    async criarItemCarrossel(url, alt) {
      chamadas.push(['item', url, token, alt]);
      if (tokenAceito && token !== tokenAceito) throw new ErroInstagram({ status: 400, codigo: 190, mensagem: 'token inválido' });
      return `item${chamadas.length}`;
    },
    async aguardarContainer(id) { chamadas.push(['aguardar', id]); },
    async criarCarrossel(filhos, legenda) { chamadas.push(['carrossel', filhos, legenda]); return 'car1'; },
    async criarReel(opcoes) {
      chamadas.push(['reel', opcoes]);
      return { id: 'cont-reel', uri: 'https://rupload.facebook.com/ig-api-upload/v27.0/cont-reel' };
    },
    async enviarVideo(id, buffer, uri) { chamadas.push(['video', id, buffer, uri]); },
    async criarStory(url) {
      chamadas.push(['story', url, token]);
      if (tokenAceito && token !== tokenAceito) throw new ErroInstagram({ status: 400, codigo: 190, mensagem: 'token inválido' });
      return 'cont-story';
    },
    async publicar(id) {
      chamadas.push(['publicar', id]);
      if (id === 'cont-reel') return 'reelMedia1';
      if (id === 'cont-story') {
        if (falhaStory) throw falhaStory;
        return 'storyMedia1';
      }
      if (falhaPublicar) throw falhaPublicar;
      return 'media1';
    },
  });
  return { fabrica, chamadas };
}

const base = (extra) => ({
  agora: AGORA, esperar: async () => {}, renderizar, fetchFn: fetchOk(), ...extra, args: { formato: 'coleta', ...extra?.args },
});

test('lerArgs', () => {
  assert.deepEqual(lerArgs(['--dry-run', '--saida=x', '--slug=y']), { dryRun: true, saida: 'x', slug: 'y', formato: 'carrossel' });
  assert.equal(lerArgs(['--formato=reel']).formato, 'reel');
  assert.equal(lerArgs(['--formato=coleta']).formato, 'coleta');
  assert.equal(lerArgs(['--formato=outro']).formato, 'carrossel');
  assert.equal(lerArgs([]).formato, 'carrossel');
});

test('seleção: janela de 12h, ordem e marca', () => {
  const posts = [post('novo', 1), post('velho', 5), post('fora', 13), post('futuro', -2), post('marcado', 3)];
  const r = selecionarCandidatos(posts, AGORA, new Set(['marcado']));
  assert.deepEqual(r.map((p) => p.slug), ['velho', 'novo']);
});

test('legenda: estrutura, fontes únicas, aviso de IA e hashtags sanitizadas', () => {
  const l = montarLegenda(post('a', 1, { tags: ['IA Generativa!', 'ia generativa', 'Café', 'a', 'b', 'c', 'd'] }), 'https://x');
  assert.match(l, /^Título a\n\nResumo da notícia\.\n\n[^\n]+\n\n📖 Matéria completa no Caderno HDL \(link na bio\)\n📬 Newsletter grátis toda manhã\n\nFontes: /);
  assert.match(l, /Fontes: G1, Folha\. Texto produzido com IA a partir das fontes citadas\./);
  const tags = montarHashtags(post('a', 1, { tags: ['IA Generativa!', 'ia generativa', 'Café', 'a', 'b', 'c', 'd'] }));
  assert.deepEqual(tags, ['#CadernoHDL', '#inteligenciaartificial', '#iagenerativa', '#cafe', '#TecnologiaBrasil']);
});

test('hashtags: editoria conhecida, tags genéricas ignoradas e nicho da lista da editoria', () => {
  const p = post('a', 1, { categoria: 'ia', tags: ['inteligencia artificial', 'IA', 'openai', 'agentes autonomos', 'seguranca', 'google'] });
  const tags = montarHashtags(p);
  assert.equal(tags.length, 5);
  assert.deepEqual(tags.slice(0, 4), ['#CadernoHDL', '#InteligenciaArtificial', '#OpenAI', '#agentesautonomos']);
  assert.ok(['#TecnologiaBrasil', '#FuturoDoTrabalho', '#IA'].includes(tags[4]));
});

test('hashtags: nunca passa de 5, mesmo com 20 tags', () => {
  const tags20 = Array.from({ length: 20 }, (_, i) => `assunto numero ${i}`);
  for (const categoria of ['ia', 'seguranca', 'ciencia', 'Inteligência Artificial', '', undefined]) {
    const tags = montarHashtags(post('x', 1, { categoria, tags: tags20 }));
    assert.ok(tags.length <= 5);
    assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length);
  }
});

test('hashtags: categoria desconhecida cai no normalizador e no nicho padrão', () => {
  assert.deepEqual(montarHashtags(post('z', 1, { categoria: 'Ótica Quântica', tags: [] })), ['#CadernoHDL', '#oticaquantica', '#TecnologiaBrasil']);
  assert.deepEqual(montarHashtags(post('z', 1, { categoria: '', tags: [] })), ['#CadernoHDL', '#TecnologiaBrasil']);
});

test('hashtags: o nicho varia conforme o slug, sem repetir o que já existe', () => {
  const nichos = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((s) => montarHashtags(post(s, 1, { categoria: 'mobile', tags: [] }))[2]));
  assert.ok(nichos.size > 1);
  const tags = montarHashtags(post('b', 1, { categoria: 'ciencia', tags: ['astronomia', 'espaco'] }));
  assert.equal(new Set(tags.map((t) => t.toLowerCase())).size, tags.length);
});

test('games: hashtags de editoria e de nicho e pedido específico', () => {
  const tags = montarHashtags(post('zelda', 1, { categoria: 'games', tags: [] }));
  assert.ok(tags.includes('#Games'));
  assert.ok(['#Gamer', '#NoticiasGames', '#IndustriaDeGames'].some((h) => tags.includes(h)));
  const pedidos = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((slug) => escolherPedido({ slug, categoria: 'games' })));
  assert.ok(pedidos.has('Manda para aquele amigo gamer.'));
  assert.ok(![...pedidos].some((p) => p.includes('ciência')));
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

test('fluxo feliz publica N itens + carrossel + story e grava a marca', async () => {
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
  assert.equal(ig.chamadas.filter((c) => c[0] === 'publicar').length, 2); // carrossel + story
  const marca = JSON.parse(redis.m.get('caderno:instagram:publicado:a'));
  assert.equal(marca.mediaId, 'media1');
  assert.equal(marca.story, 'storyMedia1');
});

test('publica no máximo 1 por rodada e ignora já publicadas', async () => {
  const raiz = await criarRaiz([post('a', 5), post('b', 1)]);
  const ig = igFalso();
  const redis = redisFalso({ 'caderno:instagram:publicado:a': JSON.stringify({ mediaId: 'x' }) });
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env }));
  assert.ok(redis.m.has('caderno:instagram:publicado:b'));
  assert.equal(ig.chamadas.filter((c) => c[0] === 'carrossel').length, 1);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'publicar').length, 2); // 1 carrossel + o story dele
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
  assert.deepEqual([...redis.m.keys()], ['caderno:agenda:config']);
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
  assert.deepEqual(arqs, ['antiga-1.jpg', 'antiga-2.jpg', 'antiga-3.jpg', 'antiga-legenda.txt', 'antiga-story.jpg']);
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
  const cfg = (instagram) => JSON.stringify({ coleta: { ativa: true, horaInicio: 6, horaFim: 22, intervaloHoras: 3.5, maxPorRodada: 1 }, instagram: { horarios: [], ...instagram } });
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
  const redis = redisFalso({ 'caderno:agenda:config': JSON.stringify({ instagram: { ativo: true, horaInicio: 8, horaFim: 10, horarios: [] } }) });
  const env = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'carrossel').length, 1);
});

// --- Stories

const envAtivo = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: TOKEN_SECRET, SITE_URL: 'https://site.com' };
const marcaDe = (redis, slug) => JSON.parse(redis.m.get(`caderno:instagram:publicado:${slug}`));

async function capturar(fn) {
  const saida = [];
  const original = console.log;
  console.log = (...a) => saida.push(a.join(' '));
  try {
    return { resultado: await fn(), saida: saida.join('\n') };
  } finally {
    console.log = original;
  }
}

test('selecionarStoriesPendentes: só story pendente na janela; marca antiga (sem story) é ignorada', () => {
  const posts = [post('pendente', 3), post('antiga', 4), post('feito', 5), post('fora', 13), post('semMarca', 1), post('velhoPendente', 2)];
  const marcas = new Map([
    ['pendente', { mediaId: 'm', story: 'pendente' }],
    ['antiga', { mediaId: 'm' }],
    ['feito', { mediaId: 'm', story: 'st1' }],
    ['fora', { mediaId: 'm', story: 'pendente' }],
    ['velhoPendente', { mediaId: 'm', story: 'pendente' }],
  ]);
  assert.deepEqual(selecionarStoriesPendentes(posts, AGORA, marcas).map((p) => p.slug), ['pendente', 'velhoPendente']);
  assert.deepEqual(selecionarStoriesPendentes(posts, AGORA, marcas, { ignorarJanela: true }).map((p) => p.slug), ['fora', 'pendente', 'velhoPendente']);
});

test('story: publicado logo após o carrossel e a marca recebe o mediaId do story', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })), 0);
  const story = ig.chamadas.find((c) => c[0] === 'story');
  assert.equal(story[1], 'https://site.com/api/caderno/ig/a.story.jpg');
  assert.deepEqual(ig.chamadas.filter((c) => c[0] === 'publicar').map((c) => c[1]), ['car1', 'cont-story']);
  const marca = marcaDe(redis, 'a');
  assert.equal(marca.mediaId, 'media1');
  assert.equal(marca.story, 'storyMedia1');
  assert.ok(marca.storyEm);
  assert.ok(marca.publicadoEm);
});

test('story: falha mantém o carrossel, marca fica pendente, avisa e retorna 0', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso({ falhaStory: new ErroInstagram({ status: 400, codigo: 100, mensagem: 'story recusado' }) });
  const redis = redisFalso();
  const { resultado, saida } = await capturar(() => executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })));
  assert.equal(resultado, 0);
  const marca = marcaDe(redis, 'a');
  assert.equal(marca.mediaId, 'media1');
  assert.equal(marca.story, 'pendente');
  assert.match(saida, /AVISO: falha ao publicar o story de "a"/);
  assert.equal(redis.m.has('caderno:instagram:trava-story:a'), false);
});

test('story: limite da API e erro 190 no story só avisam (retorna 0, carrossel preservado)', async () => {
  for (const [codigo, padrao] of [[4, /limite da API/], [190, /revogado ou é inválido/]]) {
    const raiz = await criarRaiz([post('a', 1)]);
    const ig = igFalso({ falhaStory: new ErroInstagram({ status: 400, codigo, mensagem: 'x' }) });
    const redis = redisFalso();
    const { resultado, saida } = await capturar(() => executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })));
    assert.equal(resultado, 0);
    assert.match(saida, padrao);
    assert.equal(marcaDe(redis, 'a').story, 'pendente');
  }
});

test('story: rodada seguinte publica o story pendente (sem novo carrossel) e atualiza a marca', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const redis = redisFalso();
  const ig1 = igFalso({ falhaStory: new ErroInstagram({ status: 500, mensagem: 'instável' }) });
  await capturar(() => executarInstagram(base({ raiz, redis, instagram: ig1.fabrica, env: envAtivo })));
  assert.equal(marcaDe(redis, 'a').story, 'pendente');

  const ig2 = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig2.fabrica, env: envAtivo })), 0);
  assert.equal(ig2.chamadas.filter((c) => c[0] === 'item').length, 0);
  assert.equal(ig2.chamadas.filter((c) => c[0] === 'carrossel').length, 0);
  assert.equal(ig2.chamadas.filter((c) => c[0] === 'story').length, 1);
  const marca = marcaDe(redis, 'a');
  assert.equal(marca.story, 'storyMedia1');
  assert.equal(marca.mediaId, 'media1'); // preserva o carrossel

  const ig3 = igFalso(); // nada mais pendente
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig3.fabrica, env: envAtivo })), 0);
  assert.equal(ig3.chamadas.length, 0);
});

test('story pendente: no máximo 1 por rodada, o mais antigo primeiro', async () => {
  const raiz = await criarRaiz([post('a', 5), post('b', 2)]);
  const redis = redisFalso({
    'caderno:instagram:publicado:a': JSON.stringify({ mediaId: 'x', story: 'pendente' }),
    'caderno:instagram:publicado:b': JSON.stringify({ mediaId: 'y', story: 'pendente' }),
  });
  const ig = igFalso();
  await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo }));
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 1);
  assert.equal(marcaDe(redis, 'a').story, 'storyMedia1');
  assert.equal(marcaDe(redis, 'b').story, 'pendente');
});

test('story pendente: arte inacessível não publica, avisa e mantém pendente; trava de story pula', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const pendente = { 'caderno:instagram:publicado:a': JSON.stringify({ mediaId: 'x', story: 'pendente' }) };

  const redis = redisFalso(pendente);
  const ig = igFalso();
  const fetchFn = async () => ({ status: 404, headers: { get: () => 'text/html' } });
  const { resultado, saida } = await capturar(() => executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, fetchFn })));
  assert.equal(resultado, 0);
  assert.match(saida, /arte do story de "a"/);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 0);
  assert.equal(marcaDe(redis, 'a').story, 'pendente');

  const redis2 = redisFalso({ ...pendente, 'caderno:instagram:trava-story:a': '1' });
  const ig2 = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis: redis2, instagram: ig2.fabrica, env: envAtivo })), 0);
  assert.equal(ig2.chamadas.filter((c) => c[0] === 'story').length, 0);
});

test('story: marca antiga (sem campo story) não gera story retroativo', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const redis = redisFalso({ 'caderno:instagram:publicado:a': JSON.stringify({ mediaId: 'x', publicadoEm: hAtras(1) }) });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })), 0);
  assert.equal(ig.chamadas.length, 0);
  assert.equal(marcaDe(redis, 'a').story, undefined);
});

test('INSTAGRAM_STORIES=false: não publica story nem grava story pendente (nem retenta pendentes)', async () => {
  const env = { ...envAtivo, INSTAGRAM_STORIES: 'false' };
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env })), 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'publicar').length, 1);
  assert.deepEqual(Object.keys(marcaDe(redis, 'a')).sort(), ['mediaId', 'publicadoEm']);

  const raiz2 = await criarRaiz([post('b', 1)]);
  const redis2 = redisFalso({ 'caderno:instagram:publicado:b': JSON.stringify({ mediaId: 'x', story: 'pendente' }) });
  const ig2 = igFalso();
  assert.equal(await executarInstagram(base({ raiz: raiz2, redis: redis2, instagram: ig2.fabrica, env })), 0);
  assert.equal(ig2.chamadas.length, 0);
});

test('modo desativado: lista carrosséis, estado dos stories e stories pendentes', async () => {
  const raiz = await criarRaiz([post('nova', 1), post('presa', 3)]);
  const redis = redisFalso({ 'caderno:instagram:publicado:presa': JSON.stringify({ mediaId: 'x', story: 'pendente' }) });
  const ig = igFalso();
  const ligado = await capturar(() => executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: {} })));
  assert.equal(ligado.resultado, 0);
  assert.match(ligado.saida, /- nova/);
  assert.match(ligado.saida, /Stories: ligados/);
  assert.match(ligado.saida, /- presa/);
  const desligado = await capturar(() => executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: { INSTAGRAM_STORIES: 'false' } })));
  assert.match(desligado.saida, /Stories: desligados/);
  assert.equal(ig.chamadas.length, 0);
});

test('dry-run: também gera {slug}-story.jpg com o renderizador de story', async () => {
  const raiz = await criarRaiz([post('antiga', 40)]);
  const saida = await mkdtemp(path.join(os.tmpdir(), 'ig-out-'));
  const { resultado, saida: log } = await capturar(() => executarInstagram(base({ raiz, args: { dryRun: true, saida }, env: {} })));
  assert.equal(resultado, 0);
  assert.ok((await readdir(saida)).includes('antiga-story.jpg'));
  assert.equal((await readFile(path.join(saida, 'antiga-story.jpg'))).toString(), 'story:antiga');
  assert.match(log, /story/);
});

test('dry-run: sem renderizarStory no renderizador, só gera slides e legenda', async () => {
  const raiz = await criarRaiz([post('antiga', 40)]);
  const saida = await mkdtemp(path.join(os.tmpdir(), 'ig-out-'));
  const { renderizarStory, ...semStory } = renderizar;
  void renderizarStory;
  await executarInstagram(base({ raiz, renderizar: semStory, args: { dryRun: true, saida }, env: {} }));
  assert.equal((await readdir(saida)).some((a) => a.endsWith('-story.jpg')), false);
});

test('cliente da API: criarStory envia media_type=STORIES e image_url, sem legenda', async () => {
  const urls = [];
  const fetchFn = async (url, init) => {
    urls.push([String(url), init]);
    return { ok: true, status: 200, json: async () => ({ id: '77' }) };
  };
  const ig = criarInstagram({ token: 'T', userId: '9', fetchFn });
  assert.equal(await ig.criarStory('https://x/a.story.jpg'), '77');
  assert.equal(urls[0][0], 'https://graph.facebook.com/v27.0/9/media');
  const corpo = new URLSearchParams(urls[0][1].body);
  assert.equal(corpo.get('media_type'), 'STORIES');
  assert.equal(corpo.get('image_url'), 'https://x/a.story.jpg');
  assert.equal(corpo.has('caption'), false);
});

test('cliente da API: criarItemCarrossel envia alt_text (até 1000 caracteres) e criarStory não', async () => {
  const corpos = [];
  const fetchFn = async (url, init) => {
    corpos.push(new URLSearchParams(init.body));
    return { ok: true, status: 200, json: async () => ({ id: '77' }) };
  };
  const ig = criarInstagram({ token: 'T', userId: '9', fetchFn });
  await ig.criarItemCarrossel('https://x/a.1.jpg', '  Uma descrição  ');
  await ig.criarItemCarrossel('https://x/a.2.jpg', 'y'.repeat(1500));
  await ig.criarItemCarrossel('https://x/a.3.jpg');
  await ig.criarItemCarrossel('https://x/a.4.jpg', '   ');
  await ig.criarStory('https://x/a.story.jpg', 'ignorado');
  assert.equal(corpos[0].get('alt_text'), 'Uma descrição');
  assert.equal(corpos[1].get('alt_text').length, 1000);
  assert.equal(corpos[2].has('alt_text'), false);
  assert.equal(corpos[3].has('alt_text'), false);
  assert.equal(corpos[4].has('alt_text'), false);
});

test('textoAlternativo: capa, pontos, cta e slide ausente', () => {
  const p = { titulo: 'Título do post', categoria: 'ia' };
  assert.equal(
    textoAlternativo({ tipo: 'capa', rotulo: 'Inteligência Artificial', titulo: 'Título  do\npost', subtitulo: 'Sub' }, p),
    'Notícia de tecnologia sobre inteligência artificial no Caderno HDL, Inteligência Artificial: Título do post. Sub',
  );
  assert.equal(textoAlternativo({ tipo: 'capa', rotulo: '', titulo: 'T', subtitulo: '' }, p), 'Notícia de tecnologia sobre inteligência artificial no Caderno HDL, T.');
  assert.match(textoAlternativo({ tipo: 'capa', titulo: 'T' }, { titulo: 'SpaceX testa Starship' }), /^Notícia de tecnologia sobre SpaceX no Caderno HDL/);
  assert.equal(textoAlternativo({ tipo: 'pontos', titulo: 'Pontos-chave', pontos: ['um', 'dois'] }, p), 'Pontos-chave: um; dois');
  assert.equal(textoAlternativo({ tipo: 'cta', titulo: 'A notícia está no', destaque: 'link da bio.', newsletter: 'Assine.' }, p), 'A notícia está no link da bio. Assine.');
  assert.equal(textoAlternativo(undefined, p), 'Título do post');
  assert.equal(textoAlternativo({ tipo: 'pontos', titulo: 'x', pontos: ['z'.repeat(2000)] }, p).length, 1000);
});

test('fluxo: itens do carrossel recebem texto alternativo dos slides', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const descreverSlides = () => [
    { tipo: 'capa', rotulo: 'IA', titulo: 'T', subtitulo: '' },
    { tipo: 'pontos', titulo: 'Em resumo', pontos: ['p'] },
    { tipo: 'cta', titulo: 'A', destaque: 'B', newsletter: 'C' },
  ];
  await executarInstagram(base({ raiz, redis: redisFalso(), instagram: ig.fabrica, env: envAtivo, renderizar: { ...renderizar, descreverSlides } }));
  const alts = ig.chamadas.filter((c) => c[0] === 'item').map((c) => c[3]);
  assert.deepEqual(alts, ['Notícia de tecnologia sobre Google no Caderno HDL, IA: T.', 'Em resumo: p', 'A B C']);
});

test('fluxo: sem descreverSlides no renderizador, o texto alternativo é o título', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  await executarInstagram(base({ raiz, redis: redisFalso(), instagram: ig.fabrica, env: envAtivo }));
  assert.deepEqual(ig.chamadas.filter((c) => c[0] === 'item').map((c) => c[3]), ['Título a', 'Título a', 'Título a']);
});

test('cliente da API: config_issue do media_publish vira aviso sem mudar o retorno', async () => {
  const resposta = (corpo) => async () => ({ ok: true, status: 200, json: async () => corpo });
  const avisos = [];
  const ig = criarInstagram({ token: 'T', userId: '9', fetchFn: resposta({ id: 'm1', config_issue: 'CAPTION_NOT_ATTACHED' }), aoAviso: async (t) => { avisos.push(t); } });
  assert.equal(await ig.publicar('c1'), 'm1');
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /CAPTION_NOT_ATTACHED/);
  assert.match(avisos[0], /sem legenda/);

  const quebrado = criarInstagram({ token: 'T', userId: '9', fetchFn: resposta({ id: 'm1', config_issue: 'USER_TAGGING_FAILURE' }), aoAviso: async () => { throw new Error('boom'); } });
  assert.equal(await quebrado.publicar('c1'), 'm1');

  const semAviso = [];
  const limpo = criarInstagram({ token: 'T', userId: '9', fetchFn: resposta({ id: 'm2' }), aoAviso: async (t) => { semAviso.push(t); } });
  assert.equal(await limpo.publicar('c1'), 'm2');
  assert.equal(semAviso.length, 0);
});

test('stories desligados no CMS (Agendamentos): publica o carrossel sem story e sem marca pendente', async () => {
  const agenda = JSON.stringify({
    coleta: { ativa: true, horaInicio: 0, horaFim: 23, intervaloHoras: 3.5, maxPorRodada: 1 },
    instagram: { ativo: true, horaInicio: 0, horaFim: 23, stories: false, horarios: [] },
  });
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = redisFalso({ 'caderno:agenda:config': agenda });
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })), 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'publicar').length, 1);
  assert.deepEqual(Object.keys(marcaDe(redis, 'a')).sort(), ['mediaId', 'publicadoEm']);
});

// --- Pacote de alcance: legenda, curadoria, stories desacoplados, horários fixos e Reels

const novoRedis = (inicial = {}) => redisFalso(inicial, { legado: false });
const reelDe = (redis, slug) => JSON.parse(redis.m.get(`caderno:instagram:reel:${slug}`));

test('escolherPedido: determinístico por slug e usa frases da editoria', () => {
  const p = { slug: 'abc', categoria: 'ia' };
  assert.equal(escolherPedido(p), escolherPedido({ ...p }));
  const vistos = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((slug) => escolherPedido({ slug, categoria: 'ia' })));
  assert.ok(vistos.has('Manda para aquele amigo que vive falando de IA.'));
  assert.ok(vistos.size > 1);
  assert.equal(escolherPedido({ slug: 'x', categoria: 'desconhecida' }).length > 0, true);
  assert.ok(['Manda para o dev do seu time.', 'Manda para alguém que precisa saber disso.', 'Salva este post para consultar depois.', 'O que você acha? Conta nos comentários.']
    .includes(escolherPedido({ slug: 'nuvem1', categoria: 'nuvem' })));
});

test('legenda: abre com o gancho, inclui "Por que importa" e o rodapé em um só bloco', () => {
  const l = montarLegenda(post('a', 1, { categoria: 'ia', gancho: 'Você vai usar isso amanhã', porQueImporta: 'Muda o seu dia a dia.' }), 'https://x');
  const blocos = l.split('\n\n');
  assert.equal(blocos[0], 'Você vai usar isso amanhã');
  assert.equal(blocos[1], 'Resumo da notícia.');
  assert.equal(blocos[2], 'Por que importa: Muda o seu dia a dia.');
  assert.equal(blocos[3], escolherPedido({ slug: 'a', categoria: 'ia' }));
  assert.equal(blocos[4], '📖 Matéria completa no Caderno HDL (link na bio)\n📬 Newsletter grátis toda manhã');
  assert.match(blocos[5], /^Fontes: G1, Folha\. Texto produzido com IA/);
  assert.match(blocos[6], /^#CadernoHDL/);
  const semGancho = montarLegenda(post('a', 1), 'https://x');
  assert.ok(semGancho.startsWith('Título a\n\n'));
  assert.ok(!semGancho.includes('Por que importa'));
});

test('legenda: acima de 2200 encurta primeiro o "Por que importa", depois o resumo; hashtags ficam', () => {
  const longo = post('a', 1, { resumo: 'r'.repeat(900), porQueImporta: 'p'.repeat(2000) });
  const l1 = montarLegenda(longo, 'https://x');
  assert.ok(l1.length <= 2200);
  assert.ok(l1.includes('r'.repeat(900)));
  assert.match(l1, /Por que importa: p+…/);
  assert.match(l1, /#CadernoHDL/);

  const l2 = montarLegenda(post('a', 1, { resumo: 'r'.repeat(1900), porQueImporta: 'p'.repeat(100) }), 'https://x');
  assert.ok(l2.length <= 2200);
  assert.ok(!l2.includes('Por que importa'));
  assert.ok(l2.includes('r'.repeat(1900)));

  const l3 = montarLegenda(post('a', 1, { resumo: 'r'.repeat(5000), porQueImporta: 'p'.repeat(300) }), 'https://x');
  assert.ok(l3.length <= 2200);
  assert.ok(!l3.includes('Por que importa'));
  assert.match(l3, /r…/);
  assert.match(l3, /#CadernoHDL/);
});

test('pontuarNoticia: editoria, entidade, Brasil, destaque, imagem, frescor e pesos', () => {
  const p = (extra) => ({ slug: 's', titulo: 'Algo qualquer', resumo: 'Texto.', tags: [], categoria: 'ia', publicadoEm: AGORA.toISOString(), ...extra });
  assert.equal(pontuarNoticia(p(), AGORA), 3);
  assert.equal(pontuarNoticia(p({ categoria: 'desconhecida' }), AGORA), 1);
  assert.equal(pontuarNoticia(p({ titulo: 'OpenAI lança modelo' }), AGORA), 5);
  assert.equal(pontuarNoticia(p({ titulo: 'Tecnologia metade do ano', tags: ['metadados'] }), AGORA), 3); // "meta" só vale como palavra inteira
  assert.equal(pontuarNoticia(p({ tags: ['Google'] }), AGORA), 5);
  assert.equal(pontuarNoticia(p({ resumo: 'Chega ao Brasil em breve' }), AGORA), 5);
  assert.equal(pontuarNoticia(p({ resumo: 'Pagamento por Pix' }), AGORA), 5);
  assert.equal(pontuarNoticia(p({ resumo: 'Custa R$ 10' }), AGORA), 5);
  assert.equal(pontuarNoticia(p({ resumo: 'Compra pixel de tela' }), AGORA), 3);
  assert.equal(pontuarNoticia(p({ destaque: true, imagem: 'x.jpg' }), AGORA), 4.5);
  assert.equal(pontuarNoticia(p({ publicadoEm: hAtras(24) }), AGORA), 1.5);
  assert.ok(Math.abs(pontuarNoticia(p({ publicadoEm: hAtras(100) }), AGORA) - 0.9) < 1e-9);
  assert.equal(pontuarNoticia(p(), AGORA, { ia: 1.5 }), 4.5);
});

test('selecionarMelhor: janela, excluir, futuro e empate pela mais recente', () => {
  const ia = (slug, h, extra) => post(slug, h, { categoria: 'ia', titulo: 'Sem entidade', ...extra });
  const posts = [ia('velha', 20), ia('nova', 2, { categoria: 'nuvem' }), ia('fora', 30), ia('futura', -3), ia('marcada', 1)];
  assert.equal(selecionarMelhor(posts, AGORA)?.slug, 'marcada'); // ia fresca vence nuvem
  assert.equal(selecionarMelhor(posts, AGORA, { excluir: new Set(['marcada']) })?.slug, 'velha'); // ia de 20h (3 x 0,58) > nuvem
  assert.equal(selecionarMelhor(posts, AGORA, { excluir: new Set(['marcada', 'velha', 'nova']) }), null);
  assert.equal(selecionarMelhor(posts, AGORA, { janelaHoras: 48, excluir: new Set(['marcada', 'velha', 'nova']) })?.slug, 'fora');
  assert.equal(selecionarMelhor([], AGORA), null);
  const empate = [ia('a', 5, { publicadoEm: hAtras(5) }), ia('b', 5, { publicadoEm: hAtras(5) })];
  assert.equal(selecionarMelhor(empate, AGORA)?.slug, 'a'); // mesmo instante: fica o primeiro
  const pesos = selecionarMelhor([ia('x', 2, { categoria: 'seguranca' }), ia('y', 2, { categoria: 'ia' })], AGORA, { pesos: { ia: 1.5, seguranca: 0.6 } });
  assert.equal(pesos.slug, 'y');
});

test('carregarPesos: lê as métricas de carrossel e Reel dos últimos 30 dias e calcula pesos; erro vira {}', async () => {
  const posts = Array.from({ length: 12 }, (_, i) => post(`p${i}`, 1 + i, { categoria: i < 6 ? 'ia' : 'nuvem' }));
  const inicial = {};
  for (const p of posts) {
    const forte = p.categoria === 'ia';
    inicial[`caderno:instagram:metricas:carrossel:${p.slug}`] = JSON.stringify({ alcance: 1000, compartilhamentos: forte ? 100 : 10, salvamentos: 0 });
  }
  const lidas = [];
  const redis = redisFalso(inicial);
  const get = redis.get;
  redis.get = async (k) => { lidas.push(k); return get(k); };
  const pesos = await carregarPesos(redis, [...posts, post('antigo', 24 * 40)], AGORA);
  assert.equal(pesos.ia, 1.5);
  assert.ok(pesos.nuvem < 1);
  assert.ok(lidas.every((k) => k.startsWith('caderno:instagram:metricas:')));
  assert.ok(!lidas.some((k) => k.endsWith(':antigo')));
  assert.equal(lidas.length, 24);
  assert.deepEqual(await carregarPesos({ get: async () => { throw new Error('boom'); } }, posts, AGORA), {});
  assert.deepEqual(await carregarPesos(redisFalso(), posts, AGORA), {});
});

test('storyFeito: chave do story, story publicado na marca ou marca antiga sem o campo', () => {
  assert.equal(storyFeito('a', null, null), false);
  assert.equal(storyFeito('a', null, { mediaId: 's' }), true);
  assert.equal(storyFeito('a', { mediaId: 'm', story: 'st1' }, null), true);
  assert.equal(storyFeito('a', { mediaId: 'm', story: 'pendente' }, null), false);
  assert.equal(storyFeito('a', { mediaId: 'm' }, null), true);
});

test('coleta (modo novo): publica até 2 stories, grava as chaves e não publica carrossel', async () => {
  const raiz = await criarRaiz([post('a', 5), post('b', 3), post('c', 1)]);
  const ig = igFalso();
  const redis = novoRedis();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })), 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 2);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'carrossel' || c[0] === 'item').length, 0);
  assert.equal(JSON.parse(redis.m.get('caderno:instagram:story:a')).mediaId, 'storyMedia1');
  assert.ok(redis.m.has('caderno:instagram:story:b'));
  assert.equal(redis.m.has('caderno:instagram:story:c'), false); // limite de 2 por rodada
  assert.equal(redis.m.has('caderno:instagram:publicado:a'), false);
});

test('coleta (modo novo): pula story feito (chave, marca com story, marca antiga) e reescreve a marca pendente', async () => {
  const raiz = await criarRaiz([post('a', 6), post('b', 5), post('c', 4), post('d', 3)]);
  const redis = novoRedis({
    'caderno:instagram:story:a': JSON.stringify({ mediaId: 's' }),
    'caderno:instagram:publicado:b': JSON.stringify({ mediaId: 'm', story: 'st9' }),
    'caderno:instagram:publicado:c': JSON.stringify({ mediaId: 'm' }),
    'caderno:instagram:publicado:d': JSON.stringify({ mediaId: 'm', story: 'pendente' }),
  });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })), 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 1);
  assert.equal(marcaDe(redis, 'd').story, 'storyMedia1');
  assert.equal(marcaDe(redis, 'd').mediaId, 'm');
  assert.ok(redis.m.has('caderno:instagram:story:d'));
});

test('coleta (modo novo): respeita a janela do Instagram e os stories desligados', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const foraDaJanela = novoRedis({ 'caderno:agenda:config': JSON.stringify({ instagram: { ...PADRAO.instagram, horaInicio: 14, horaFim: 20 } }) });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis: foraDaJanela, instagram: ig.fabrica, env: envAtivo })), 0);
  assert.equal(ig.chamadas.length, 0);

  const semStories = novoRedis();
  const { resultado, saida } = await capturar(() => executarInstagram(base({ raiz, redis: semStories, instagram: ig.fabrica, env: { ...envAtivo, INSTAGRAM_STORIES: 'false' } })));
  assert.equal(resultado, 0);
  assert.match(saida, /stories desligados/);
  assert.equal(ig.chamadas.length, 0);
});

test('coleta (modo novo): falha de story só avisa e libera a trava', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso({ falhaStory: new ErroInstagram({ status: 500, mensagem: 'instável' }) });
  const redis = novoRedis();
  const { resultado, saida } = await capturar(() => executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })));
  assert.equal(resultado, 0);
  assert.match(saida, /AVISO: falha ao publicar o story de "a"/);
  assert.equal(redis.m.has('caderno:instagram:story:a'), false);
  assert.equal(redis.m.has('caderno:instagram:trava-story:a'), false);
});

test('horário de carrossel: escolhe a melhor (não a mais antiga), ignora a janela e publica o story junto', async () => {
  const raiz = await criarRaiz([
    post('velha', 10, { categoria: 'nuvem' }),
    post('melhor', 2, { categoria: 'ia', titulo: 'OpenAI anuncia novidade', destaque: true }),
  ]);
  const cfg = JSON.stringify({ instagram: { ...PADRAO.instagram, horaInicio: 14, horaFim: 20 } }); // AGORA = 09h BRT: fora da janela
  const redis = novoRedis({ 'caderno:agenda:config': cfg });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, args: { formato: 'carrossel' } })), 0);
  assert.equal(ig.chamadas.find((c) => c[0] === 'item')[1], 'https://site.com/api/caderno/ig/melhor.1.jpg');
  assert.equal(marcaDe(redis, 'melhor').story, 'storyMedia1');
  assert.equal(marcaDe(redis, 'melhor').mediaId, 'media1');
  assert.ok(redis.m.has('caderno:instagram:story:melhor'));
  assert.equal(redis.m.has('caderno:instagram:publicado:velha'), false);

  const ig2 = igFalso(); // segunda rodada pega a que sobrou
  await executarInstagram(base({ raiz, redis, instagram: ig2.fabrica, env: envAtivo, args: { formato: 'carrossel' } }));
  assert.equal(ig2.chamadas.find((c) => c[0] === 'item')[1], 'https://site.com/api/caderno/ig/velha.1.jpg');
});

test('horário de carrossel: CMS desligado não publica; story já feito não é repetido', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const desligado = novoRedis({ 'caderno:agenda:config': JSON.stringify({ instagram: { ...PADRAO.instagram, ativo: false } }) });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis: desligado, instagram: ig.fabrica, env: envAtivo, args: { formato: 'carrossel' } })), 0);
  assert.equal(ig.chamadas.length, 0);

  const redis = novoRedis({ 'caderno:instagram:story:a': JSON.stringify({ mediaId: 's' }) });
  const ig2 = igFalso();
  await executarInstagram(base({ raiz, redis, instagram: ig2.fabrica, env: envAtivo, args: { formato: 'carrossel' } }));
  assert.equal(ig2.chamadas.filter((c) => c[0] === 'story').length, 0);
  assert.equal(marcaDe(redis, 'a').story, undefined);
});

test('horário de carrossel: --slug respeita a marca; desativado só lista', async () => {
  const raiz = await criarRaiz([post('velha', 30)]);
  const redis = novoRedis({ 'caderno:instagram:publicado:velha': JSON.stringify({ mediaId: 'x' }) });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, args: { formato: 'carrossel', slug: 'velha' } })), 0);
  assert.equal(ig.chamadas.length, 0);

  const raiz2 = await criarRaiz([post('nova', 1)]);
  const lista = await capturar(() => executarInstagram(base({ raiz: raiz2, redis: novoRedis(), instagram: ig.fabrica, env: {}, args: { formato: 'carrossel' } })));
  assert.match(lista.saida, /- nova/);
  assert.equal(ig.chamadas.length, 0);
});

function reelFalso({ falha } = {}) {
  const dirs = [];
  const gerar = async (post, opcoes) => {
    dirs.push(opcoes.dir);
    if (falha) throw new Error(falha);
    const arquivo = path.join(opcoes.dir, 'reel.mp4');
    assert.equal((await opcoes.renderizarSlide(post, 1)).toString(), 'jpg1');
    await writeFile(arquivo, 'VIDEO-BYTES');
    return { arquivo, duracao: 31.5, narrado: true };
  };
  return { gerar, dirs };
}

const argsReel = { formato: 'reel' };
const fala = async () => null;

test('reel: cria o container com trial do CMS, envia o vídeo, publica, grava a chave e limpa a pasta temporária', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = novoRedis();
  const reel = reelFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, args: argsReel, gerarReel: reel.gerar, gerarFala: fala })), 0);
  const criado = ig.chamadas.find((c) => c[0] === 'reel')[1];
  assert.equal(criado.trial, true);
  assert.match(criado.legenda, /#CadernoHDL/);
  assert.equal(ig.chamadas.find((c) => c[0] === 'video')[2].toString(), 'VIDEO-BYTES');
  assert.equal(ig.chamadas.find((c) => c[0] === 'video')[1], 'cont-reel');
  assert.equal(ig.chamadas.find((c) => c[0] === 'video')[3], 'https://rupload.facebook.com/ig-api-upload/v27.0/cont-reel');
  assert.ok(ig.chamadas.some((c) => c[0] === 'aguardar' && c[1] === 'cont-reel'));
  assert.deepEqual(ig.chamadas.filter((c) => c[0] === 'publicar').map((c) => c[1]), ['cont-reel']);
  const chave = reelDe(redis, 'a');
  assert.equal(chave.mediaId, 'reelMedia1');
  assert.equal(chave.trial, true);
  assert.equal(chave.narrado, true);
  assert.equal(chave.duracao, 31.5);
  await assert.rejects(readFile(path.join(reel.dirs[0], 'reel.mp4')));
});

test('reel: trial desligado no CMS e notícia que já tem Reel é pulada', async () => {
  const raiz = await criarRaiz([post('a', 1), post('b', 3)]);
  const cfg = JSON.stringify({ instagram: { ...PADRAO.instagram, trialReels: false } });
  const redis = novoRedis({ 'caderno:agenda:config': cfg, 'caderno:instagram:reel:a': JSON.stringify({ mediaId: 'x' }) });
  const ig = igFalso();
  await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, args: argsReel, gerarReel: reelFalso().gerar, gerarFala: fala }));
  assert.equal(ig.chamadas.find((c) => c[0] === 'reel')[1].trial, false);
  assert.equal(reelDe(redis, 'b').trial, false);
  assert.equal(JSON.parse(redis.m.get('caderno:instagram:reel:a')).mediaId, 'x');
});

test('reel: falha ao gerar o vídeo retorna 1, não chama a API e libera a trava', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  const redis = novoRedis();
  const reel = reelFalso({ falha: 'ffmpeg quebrou' });
  const erros = [];
  const original = console.error;
  console.error = (...a) => erros.push(a.join(' '));
  let r;
  try {
    r = await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, args: argsReel, gerarReel: reel.gerar, gerarFala: fala }));
  } finally {
    console.error = original;
  }
  assert.equal(r, 1);
  assert.match(erros.join('\n'), /ERRO ao gerar o Reel: ffmpeg quebrou/);
  assert.equal(ig.chamadas.length, 0);
  assert.equal(redis.m.has('caderno:instagram:trava-reel:a'), false);
  assert.equal(redis.m.has('caderno:instagram:reel:a'), false);
});

test('reel: trava ativa pula; limite da API vira aviso (0); erro 4xx libera a trava e retorna 1', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis: novoRedis({ 'caderno:instagram:trava-reel:a': '1' }), instagram: ig.fabrica, env: envAtivo, args: argsReel, gerarReel: reelFalso().gerar, gerarFala: fala })), 0);
  assert.equal(ig.chamadas.length, 0);

  const limite = igFalso({ falhaPublicar: new ErroInstagram({ status: 400, codigo: 4, mensagem: 'limite' }) });
  limite.fabrica = ((orig) => (t) => ({ ...orig(t), publicar: async () => { throw new ErroInstagram({ status: 400, codigo: 4, mensagem: 'limite' }); } }))(limite.fabrica);
  assert.equal(await executarInstagram(base({ raiz, redis: novoRedis(), instagram: limite.fabrica, env: envAtivo, args: argsReel, gerarReel: reelFalso().gerar, gerarFala: fala })), 0);

  const ruim = igFalso();
  ruim.fabrica = ((orig) => (t) => ({ ...orig(t), publicar: async () => { throw new ErroInstagram({ status: 400, codigo: 100, mensagem: 'inválido' }); } }))(ruim.fabrica);
  const redis = novoRedis();
  const original = console.error;
  console.error = () => {};
  let r;
  try {
    r = await executarInstagram(base({ raiz, redis, instagram: ruim.fabrica, env: envAtivo, args: argsReel, gerarReel: reelFalso().gerar, gerarFala: fala }));
  } finally {
    console.error = original;
  }
  assert.equal(r, 1);
  assert.equal(redis.m.has('caderno:instagram:trava-reel:a'), false);
  assert.equal(redis.m.has('caderno:instagram:reel:a'), false);
});

test('reel: CMS desligado não publica', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const redis = novoRedis({ 'caderno:agenda:config': JSON.stringify({ instagram: { ...PADRAO.instagram, ativo: false } }) });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, args: argsReel, gerarReel: reelFalso().gerar, gerarFala: fala })), 0);
  assert.equal(ig.chamadas.length, 0);
});

test('reel: dry-run grava {slug}-reel.mp4 e a legenda, sem API nem Redis', async () => {
  const raiz = await criarRaiz([post('antiga', 40)]);
  const saida = await mkdtemp(path.join(os.tmpdir(), 'ig-out-'));
  const reel = reelFalso();
  const r = await executarInstagram(base({ raiz, env: {}, args: { dryRun: true, saida, formato: 'reel' }, gerarReel: reel.gerar, gerarFala: fala }));
  assert.equal(r, 0);
  assert.deepEqual((await readdir(saida)).sort(), ['antiga-legenda.txt', 'antiga-reel.mp4']);
  assert.equal((await readFile(path.join(saida, 'antiga-reel.mp4'))).toString(), 'VIDEO-BYTES');
  assert.match(await readFile(path.join(saida, 'antiga-legenda.txt'), 'utf8'), /#CadernoHDL/);
  await assert.rejects(readFile(path.join(reel.dirs[0], 'reel.mp4')));
});

test('textoAlternativo: slide de manchete usa título e subtítulo', () => {
  assert.equal(textoAlternativo({ tipo: 'manchete', titulo: 'A  manchete', subtitulo: 'O detalhe' }, { titulo: 'T' }), 'A manchete. O detalhe');
  assert.equal(textoAlternativo({ tipo: 'manchete', titulo: 'Só título', subtitulo: '' }, { titulo: 'T' }), 'Só título');
  assert.equal(textoAlternativo({ tipo: 'manchete', titulo: '', subtitulo: '' }, { titulo: 'T' }), 'T');
});

test('modo antigo: notícia com story já feito no modo novo recebe o carrossel, sem segundo story e sem marca pendente', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const redis = redisFalso({ 'caderno:instagram:story:a': JSON.stringify({ mediaId: 's' }) });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })), 0);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 0);
  assert.deepEqual(ig.chamadas.filter((c) => c[0] === 'publicar').map((c) => c[1]), ['car1']);
  assert.equal(marcaDe(redis, 'a').story, undefined);
});

test('modo antigo: story pendente na marca é ignorado quando a chave do story já existe', async () => {
  const raiz = await criarRaiz([post('a', 1)]);
  const redis = redisFalso({
    'caderno:instagram:publicado:a': JSON.stringify({ mediaId: 'x', story: 'pendente' }),
    'caderno:instagram:story:a': JSON.stringify({ mediaId: 's' }),
  });
  const ig = igFalso();
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo })), 0);
  assert.equal(ig.chamadas.length, 0);
});

test('coleta (modo novo): espera o deploy da arte do story mais novo antes de publicar', async () => {
  const raiz = await criarRaiz([post('a', 5), post('b', 1)]);
  const redis = novoRedis();
  const ig = igFalso();
  let artaB = 0;
  const fetchFn = async (url) => {
    const ehArteB = String(url).endsWith('/b.story.jpg');
    if (ehArteB && ++artaB <= 3) return { status: 404, headers: { get: () => 'text/html' } };
    return { status: 200, headers: { get: () => 'image/jpeg' } };
  };
  let esperas = 0;
  const esperar = async () => { esperas++; };
  assert.equal(await executarInstagram(base({ raiz, redis, instagram: ig.fabrica, env: envAtivo, fetchFn, esperar })), 0);
  assert.equal(esperas >= 3, true);
  assert.equal(ig.chamadas.filter((c) => c[0] === 'story').length, 2);
  assert.ok(redis.m.has('caderno:instagram:story:b'));
});

test('montarHashtags: entidades saem com a grafia canônica e vêm do título quando as tags não têm', () => {
  assert.deepEqual(
    montarHashtags({ slug: 'a', categoria: 'ia', titulo: 'x', tags: ['chatgpt', 'iphone'] }).slice(2, 4),
    ['#ChatGPT', '#iPhone'],
  );
  assert.ok(montarHashtags({ slug: 'a', categoria: 'ciencia', titulo: 'SpaceX testa Starship', tags: ['foguetes'] }).includes('#SpaceX'));
});

test('montarHashtags não trata "meta" comum como a empresa Meta', () => {
  const tags = montarHashtags({ categoria: 'negocios', titulo: 'Startups batem meta de receita?', tags: ['receita', 'mercado'] });
  assert.ok(!tags.includes('#Meta'));
});
