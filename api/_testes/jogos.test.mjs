// API dos jogos (api/jogos/[rota].js) — contrato C2 e dados C3 de docs/jogos/PLANO.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerJogos, nomeDaRota } from '../_lib/jogos/rotas.js';
import { SCRIPT_CAMPEA, SCRIPT_RETIRAR, SCRIPT_VOTAR } from '../_lib/jogos/disco-de-ouro.js';
import { lerSid, novaSessao } from '../_lib/jogos/sessao.js';

// ---- Redis falso, com os dois scripts Lua reproduzidos em JS ----
function redisFalso() {
  const kv = new Map();
  const mapa = (k) => (kv.get(k) instanceof Map ? kv.get(k) : kv.set(k, new Map()).get(k));
  const r = {
    kv,
    async incr(k) { const v = Number(kv.get(k) || 0) + 1; kv.set(k, v); return v; },
    async expire() { return 1; },
    async get(k) { const v = kv.get(k); return v instanceof Map ? null : v ?? null; },
    async set(k, v, o = {}) { if (o.nx && kv.has(k)) return null; kv.set(k, v); return 'OK'; },
    async hget(k, f) { const h = kv.get(k); return h instanceof Map ? h.get(f) ?? null : null; },
    async hset(k, obj) { const h = mapa(k); for (const [f, v] of Object.entries(obj)) h.set(f, String(v)); return 1; },
    async hgetall(k) { const h = kv.get(k); return h instanceof Map && h.size ? Object.fromEntries(h) : null; },
    async zincrby(k, n, m) { const z = mapa(k); z.set(m, Number(z.get(m) || 0) + n); return z.get(m); },
    async zrange(k, a, b, o = {}) {
      const itens = [...mapa(k)].sort((x, y) => (o.rev ? y[1] - x[1] : x[1] - y[1])).slice(a, b + 1);
      return o.withScores ? itens.flat() : itens.map(([m]) => m);
    },
    async eval(script, keys, args) {
      if (script === SCRIPT_CAMPEA) {
        const [chaveCampea, vitorias, total, escolhasSessao] = keys;
        const [campeao, anoCampea, , participantes] = args;
        const e = kv.get(escolhasSessao);
        if (Number(participantes) > (e instanceof Map ? e.size : 0)) return -2;
        if (!(e instanceof Map) || e.get(anoCampea) !== campeao) return -1;
        const anterior = kv.get(chaveCampea);
        if (anterior === campeao) return 0;
        const z = mapa(vitorias);
        if (anterior) z.set(anterior, Number(z.get(anterior)) - 1);
        else kv.set(total, Number(kv.get(total) || 0) + 1);
        z.set(campeao, Number(z.get(campeao) || 0) + 1);
        kv.set(chaveCampea, campeao);
        return 1;
      }
      const [escolhas, votos, sessao] = keys;
      const [ano, ...resto] = args;
      const e = mapa(escolhas);
      const v = mapa(votos);
      const mais = (campo, d) => v.set(campo, Number(v.get(campo) || 0) + d);
      if (script === SCRIPT_VOTAR) {
        const [musica, , marcar, criadaEm, ...ids] = resto;
        if (marcar === '1') mapa(sessao).set('verificado', '1').set('criadaEm', criadaEm);
        const anterior = e.get(ano);
        if (anterior !== musica) {
          if (anterior) mais(`${ano}:${anterior}`, -1);
          e.set(ano, musica);
          mais(`${ano}:${musica}`, 1);
        }
        return ids.map((id) => (v.has(`${ano}:${id}`) ? String(v.get(`${ano}:${id}`)) : null));
      }
      if (script === SCRIPT_RETIRAR) {
        const anterior = e.get(ano);
        if (!anterior) return 0;
        e.delete(ano);
        mais(`${ano}:${anterior}`, -1);
        return 1;
      }
      throw new Error('script desconhecido');
    },
  };
  return r;
}

const ANOS = [1970, 1971, 1972];
const CATALOGO = {
  versao: 1, jogo: 'disco-de-ouro', edicao: 'todos-os-generos', geradoEm: '2026-12-03T12:00:00Z',
  anos: Object.fromEntries(ANOS.map((a) => [String(a), Array.from({ length: 10 }, (_, i) => ({
    id: `song-${a}-m${i}`, titulo: `M ${a} ${i}`, artista: `A ${i}`, genero: 'mpb',
    audio: { fonte: 'deezer', deezerId: a * 100 + i, inicio: 0, duracao: 20 }, capa: null,
  }))])),
};
const ENV = { JOGOS_SEGREDO_SESSAO: 'segredo-teste', CADERNO_SALT: 'sal' };
const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const turnstileOk = async () => ({ json: async () => ({ success: true }) });
const turnstileNao = async () => ({ json: async () => ({ success: false }) });

function reqFalso({ method = 'GET', rota, query = {}, body, cookie, headers = {} }) {
  const qs = new URLSearchParams({ jogo: 'disco-de-ouro', ...query }).toString();
  const h = { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...(method === 'POST' ? { 'content-type': 'application/json' } : {}), ...headers };
  if (cookie) h.cookie = cookie;
  return { method, url: `/api/jogos/${rota}?${qs}`, body, headers: h };
}
function resFalso() {
  const r = { headers: {}, statusCode: 200, corpo: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (s) => { r.corpo = s ? JSON.parse(s) : null; };
  return r;
}
function cliente(depsExtra = {}) {
  const redis = depsExtra.redis || redisFalso();
  const deps = { redis, env: ENV, catalogo: CATALOGO, fetchFn: turnstileOk, agora: Date.parse('2026-12-03T12:00:00Z'), ...depsExtra };
  const handler = criarHandlerJogos(deps);
  let cookie = null;
  return {
    redis,
    get cookie() { return cookie; },
    set cookie(c) { cookie = c; },
    async chamar(opcoes) {
      const res = resFalso();
      await handler(reqFalso({ cookie, ...opcoes }), res);
      const set = res.headers['set-cookie'];
      if (set) cookie = set.split(';')[0];
      return res;
    },
  };
}
const P = 'jogos-local';
const semLimite = (k) => !k.includes(':rl:');
const votar = (c, ano, i, extra = {}) => c.chamar({ method: 'POST', rota: 'votos', body: { ano, musicaId: `song-${ano}-m${i}`, ...extra } });

test('na Vercel, o ?rota= que a plataforma acrescenta não vira parâmetro desconhecido', async () => {
  const handler = criarHandlerJogos({ redis: redisFalso(), env: ENV, catalogo: CATALOGO, fetchFn: turnstileOk });
  // Como a Vercel entrega a função dinâmica api/jogos/[rota].js: caminho original + ?rota=<segmento> e req.query.
  const req = { method: 'GET', url: '/api/jogos/sessao?jogo=disco-de-ouro&rota=sessao', query: { jogo: 'disco-de-ouro', rota: 'sessao' }, headers: { host: 'site.test', 'x-forwarded-for': '1.2.3.4' } };
  const res = resFalso();
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  const r2 = { ...req, url: '/api/jogos/rankings?jogo=disco-de-ouro&rota=rankings', query: { jogo: 'disco-de-ouro', rota: 'rankings' } };
  const res2 = resFalso();
  await handler(r2, res2);
  assert.equal(res2.statusCode, 200);
  // ?rota= com outro valor continua recusado.
  const r3 = { ...req, url: '/api/jogos/sessao?jogo=disco-de-ouro&rota=votos', query: { jogo: 'disco-de-ouro', rota: 'sessao' } };
  const res3 = resFalso();
  await handler(r3, res3);
  assert.equal(res3.corpo.codigo, 'parametro_invalido');
});

test('nomeDaRota lê só o caminho', () => {
  assert.equal(nomeDaRota({ url: '/api/jogos/votos?jogo=x' }), 'votos');
  assert.equal(nomeDaRota({ url: '/api/jogos/x?rota=votos' }), 'x');
  assert.equal(nomeDaRota({ url: '/api/jogos/a/b' }), '');
});

test('GET sessao sem cookie não cria sessão nem cookie', async () => {
  const c = cliente();
  const r = await c.chamar({ rota: 'sessao' });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.corpo, { escolhas: {}, anoParaContinuar: 1970, verificado: false });
  assert.equal(r.headers['set-cookie'], undefined);
  assert.deepEqual([...c.redis.kv.keys()].filter(semLimite), []);
});

test('o cookie nasce no primeiro voto e é renovado a cada voto', async () => {
  const c = cliente();
  const primeiro = await votar(c, 1970, 1, { turnstile: 't' });
  assert.match(primeiro.headers['set-cookie'], /^hdl_jogos=[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+; Path=\/api\/jogos; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax$/);
  const sid = primeiro.headers['set-cookie'].split('=')[1].split('.')[0];
  const segundo = await votar(c, 1971, 1);
  assert.equal(segundo.headers['set-cookie'].split('=')[1].split('.')[0], sid);
  assert.equal(c.redis.kv.get(`${P}:ddo:s:${sid}`).get('verificado'), '1');
  const semTurnstile = await votar(cliente({ redis: c.redis }), 1970, 1);
  assert.equal(semTurnstile.headers['set-cookie'], undefined);
});

test('primeiro voto exige Turnstile; depois a sessão fica verificada', async () => {
  const c = cliente();
  const sem = await votar(c, 1970, 1);
  assert.equal(sem.statusCode, 403);
  assert.equal(sem.corpo.codigo, 'verificacao_necessaria');
  const com = await votar(c, 1970, 1, { turnstile: 'tok' });
  assert.equal(com.statusCode, 200, JSON.stringify(com.corpo));
  assert.equal(com.corpo.total, 1);
  assert.equal(com.corpo.opcoes.length, 10);
  assert.deepEqual(com.corpo.opcoes[1], { id: 'song-1970-m1', votos: 1, percentual: 100 });
  const segundo = await votar(c, 1971, 2);
  assert.equal(segundo.statusCode, 200);
  const sessao = await c.chamar({ rota: 'sessao' });
  assert.deepEqual(sessao.corpo, { escolhas: { 1970: 'song-1970-m1', 1971: 'song-1971-m2' }, anoParaContinuar: 1972, verificado: true });
});

test('trocar o voto move a contagem; repetir não conta de novo', async () => {
  const a = cliente();
  const b = cliente({ redis: a.redis });
  await votar(a, 1970, 1, { turnstile: 't' });
  await votar(b, 1970, 2, { turnstile: 't' });
  let r = await votar(a, 1970, 2);
  assert.equal(r.corpo.total, 2);
  assert.equal(r.corpo.opcoes[1].votos, 0);
  assert.equal(r.corpo.opcoes[2].votos, 2);
  r = await votar(a, 1970, 2);
  assert.equal(r.corpo.total, 2);
  r = await votar(a, 1970, 3);
  assert.deepEqual([r.corpo.opcoes[2].percentual, r.corpo.opcoes[3].percentual], [50, 50]);
});

test('voto inválido: ano, opção e opção de outro ano', async () => {
  const c = cliente();
  assert.equal((await votar(c, 1969, 1, { turnstile: 't' })).corpo.codigo, 'ano_invalido');
  assert.equal((await votar(c, 1973, 1, { turnstile: 't' })).corpo.codigo, 'ano_invalido');
  const r = await c.chamar({ method: 'POST', rota: 'votos', body: { ano: 1970, musicaId: 'song-1971-m1', turnstile: 't' } });
  assert.equal(r.statusCode, 400);
  assert.equal(r.corpo.codigo, 'opcao_invalida');
});

test('Turnstile recusado e Turnstile sem chave em produção', async () => {
  const recusado = await votar(cliente({ fetchFn: turnstileNao }), 1970, 1, { turnstile: 't' });
  assert.equal(recusado.statusCode, 403);
  assert.equal(recusado.corpo.codigo, 'verificacao_falhou');
  const prod = await votar(cliente({ env: { ...ENV, VERCEL_ENV: 'production' } }), 1970, 1, { turnstile: 't' });
  assert.equal(prod.statusCode, 503);
  assert.equal(prod.corpo.codigo, 'indisponivel');
});

test('sem segredo de sessão em produção, a API recusa', async () => {
  const r = await cliente({ env: { VERCEL_ENV: 'production', TURNSTILE_SECRET_KEY: 'x' } }).chamar({ rota: 'sessao' });
  assert.equal(r.statusCode, 503);
});

test('cookie adulterado vale como sessão nova', async () => {
  const c = cliente();
  await votar(c, 1970, 1, { turnstile: 't' });
  const [nome, valor] = c.cookie.split('=');
  c.cookie = `${nome}=${valor.slice(0, -2)}xx`;
  const r = await c.chamar({ rota: 'sessao' });
  assert.deepEqual(r.corpo.escolhas, {});
  assert.equal(r.corpo.verificado, false);
  const s = novaSessao('k', () => 'a'.repeat(22));
  assert.equal(lerSid({ headers: { cookie: s.cookie.split(';')[0] } }, 'k'), 'a'.repeat(22));
  assert.equal(lerSid({ headers: { cookie: s.cookie.split(';')[0] } }, 'outro'), null);
});

test('DELETE votos retira o voto uma vez', async () => {
  const c = cliente();
  await votar(c, 1970, 4, { turnstile: 't' });
  const r = await c.chamar({ method: 'DELETE', rota: 'votos', query: { ano: '1970' } });
  assert.equal(r.statusCode, 204);
  assert.equal(r.corpo, null);
  assert.equal(c.redis.kv.get(`${P}:ddo:votos`).get('1970:song-1970-m4'), 0);
  const de_novo = await c.chamar({ method: 'DELETE', rota: 'votos', query: { ano: '1970' } });
  assert.equal(de_novo.statusCode, 404);
  assert.equal(de_novo.corpo.codigo, 'sem_voto');
  assert.equal((await c.chamar({ method: 'DELETE', rota: 'votos', query: { ano: 'x' } })).corpo.codigo, 'ano_invalido');
});

test('rankings: top 7 + resto 3 por ano, em ordem, com cache de CDN', async () => {
  const redis = redisFalso();
  for (let i = 0; i < 10; i++) for (let k = 0; k <= i; k++) await votar(cliente({ redis }), 1970, i, { turnstile: 't' });
  const r = await cliente({ redis }).chamar({ rota: 'rankings' });
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['cache-control'], 'public, s-maxage=30, stale-while-revalidate=30');
  assert.equal(r.headers['set-cookie'], undefined);
  const a1970 = r.corpo.anos.find((a) => a.ano === 1970);
  assert.equal(a1970.total, 55);
  assert.equal(a1970.top.length, 7);
  assert.equal(a1970.resto.length, 3);
  assert.equal(a1970.top[0].id, 'song-1970-m9');
  assert.equal(a1970.top[0].percentual, 18.2);
  assert.deepEqual(r.corpo.anos.map((a) => a.ano), ANOS);
});

test('mata-mata: uma campeã por sessão; trocar move o ponto', async () => {
  const c = cliente();
  const corpo = (campeaoId, participantes = 2) => ({ id: UUID, campeaoId, participantes });
  assert.equal((await c.chamar({ method: 'POST', rota: 'mata-mata', body: { ...corpo('song-1970-m1'), id: 'x' } })).corpo.codigo, 'id_invalido');
  assert.equal((await c.chamar({ method: 'POST', rota: 'mata-mata', body: corpo('song-1970-m1') })).statusCode, 422);
  await votar(c, 1970, 1, { turnstile: 't' });
  const demais = await c.chamar({ method: 'POST', rota: 'mata-mata', body: corpo('song-1970-m1', 2) });
  assert.equal(demais.corpo.codigo, 'participantes_invalido');
  await votar(c, 1971, 3);
  const ok = await c.chamar({ method: 'POST', rota: 'mata-mata', body: corpo('song-1970-m1') });
  assert.equal(ok.statusCode, 201);
  const repetido = await c.chamar({ method: 'POST', rota: 'mata-mata', body: { ...corpo('song-1970-m1'), id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427' } });
  assert.deepEqual(repetido.corpo, { registrado: false, motivo: 'ja_registrada' });
  const troca = await c.chamar({ method: 'POST', rota: 'mata-mata', body: corpo('song-1971-m3') });
  assert.equal(troca.statusCode, 201);
  const ranking = await c.chamar({ rota: 'mata-mata' });
  assert.deepEqual(ranking.corpo.itens, [{ id: 'song-1971-m3', vitorias: 1, percentual: 100 }]);
  assert.equal(ranking.corpo.total, 1);
  assert.match(ranking.headers['cache-control'], /s-maxage=30/);
});

test('ambientes: prévia sem chaves recusa; votos de cada ambiente ficam em chaves separadas', async () => {
  const semTurnstile = await votar(cliente({ env: { ...ENV, VERCEL_ENV: 'preview' } }), 1970, 1, { turnstile: 't' });
  assert.equal(semTurnstile.statusCode, 503);
  const semSegredo = await cliente({ env: { VERCEL_ENV: 'preview', TURNSTILE_SECRET_KEY: 'x' } }).chamar({ rota: 'sessao' });
  assert.equal(semSegredo.statusCode, 503);
  const redis = redisFalso();
  const comChaves = { ...ENV, TURNSTILE_SECRET_KEY: 'real' };
  await votar(cliente({ redis, env: { ...comChaves, VERCEL_ENV: 'preview' } }), 1970, 1, { turnstile: 't' });
  await votar(cliente({ redis, env: { ...comChaves, VERCEL_ENV: 'production' } }), 1970, 2, { turnstile: 't' });
  assert.equal(redis.kv.get('jogos-preview:ddo:votos').get('1970:song-1970-m1'), 1);
  assert.equal(redis.kv.get('jogos:ddo:votos').get('1970:song-1970-m2'), 1);
  assert.equal(redis.kv.get('jogos:ddo:votos').has('1970:song-1970-m1'), false);
});

test('limite por IP devolve 429 com Retry-After', async () => {
  const c = cliente();
  let r;
  for (let i = 0; i < 11; i++) r = await c.chamar({ method: 'POST', rota: 'mata-mata', body: { id: UUID, campeaoId: 'song-1970-m1', participantes: 2 } });
  assert.equal(r.statusCode, 429);
  assert.equal(r.corpo.codigo, 'limite');
  assert.ok(Number(r.headers['retry-after']) > 0);
});

test('com sessão, o limite é por pessoa: outra sessão no mesmo IP continua jogando (CGNAT)', async () => {
  const redis = redisFalso();
  const a = cliente({ redis });
  const b = cliente({ redis });
  // A e B no mesmo IP (1.2.3.4); cada um cria a sua sessão com o Turnstile.
  assert.equal((await votar(a, 1970, 1, { turnstile: 't' })).statusCode, 200);
  assert.equal((await votar(b, 1970, 2, { turnstile: 't' })).statusCode, 200);
  // O 1º voto (sem cookie) contou no IP; com a sessão, a A pode 120 votos em 10 min e o 121º é recusado.
  let r;
  for (let i = 0; i < 121; i++) r = await votar(a, 1971, i % 10);
  assert.equal(r.statusCode, 429, 'a sessão A passou do limite por pessoa');
  assert.equal(r.corpo.codigo, 'limite');
  assert.equal((await votar(b, 1971, 3)).statusCode, 200, 'a sessão B, no mesmo IP, não é bloqueada');
  // Mata-mata também conta por sessão: A passa de 10/h e recebe 429; B, no mesmo IP, registra a campeã.
  const campea = (c, id) => c.chamar({ method: 'POST', rota: 'mata-mata', body: { id: UUID, campeaoId: id, participantes: 2 } });
  for (let i = 0; i < 10; i++) await campea(a, 'song-1970-m1');
  assert.equal((await campea(a, 'song-1970-m1')).statusCode, 429);
  assert.equal((await campea(b, 'song-1970-m2')).statusCode, 201);
  // Leitura também: A passa de 120/min e recebe 429; B lê os rankings.
  for (let i = 0; i < 120; i++) await a.chamar({ rota: 'rankings' });
  assert.equal((await a.chamar({ rota: 'rankings' })).statusCode, 429);
  assert.equal((await b.chamar({ rota: 'rankings' })).statusCode, 200);
});

test('sem sessão, várias pessoas novas no mesmo IP começam a jogar; o IP ainda tem limite', async () => {
  const redis = redisFalso();
  // 100 pessoas novas no mesmo IP fazem o primeiro voto (com Turnstile) e seguem votando pela sessão: todas passam.
  for (let i = 0; i < 100; i++) {
    const c = cliente({ redis });
    assert.equal((await votar(c, 1970, i % 10, { turnstile: 't' })).statusCode, 200);
    assert.equal((await votar(c, 1971, i % 10)).statusCode, 200);
  }
  // O primeiro voto sem sessão continua no limite por pessoa (120 em 10 min): com o contador no máximo, a próxima
  // pessoa nova recebe 429.
  const chave = [...redis.kv.keys()].find((k) => /:rl:jogos-votar:[0-9a-f]{64}:600:/.test(k));
  redis.kv.set(chave, 120);
  assert.equal((await votar(cliente({ redis }), 1970, 1, { turnstile: 't' })).statusCode, 429);
});

test('com sessão, o IP ainda tem um teto contra abuso', async () => {
  const redis = redisFalso();
  const a = cliente({ redis });
  assert.equal((await votar(a, 1970, 1, { turnstile: 't' })).statusCode, 200);
  assert.equal((await votar(a, 1971, 1)).statusCode, 200); // 1º voto com sessão: cria o contador do teto do IP
  const tetos = [...redis.kv.keys()].filter((k) => /:rl:jogos-votar:ip-[^:]+:600:/.test(k));
  assert.equal(tetos.length, 1);
  // Teto do IP no máximo (2400 votos em 10 min): o próximo voto recebe 429, mesmo com a sessão longe do limite dela.
  redis.kv.set(tetos[0], 2400);
  const r = await votar(a, 1972, 2);
  assert.equal(r.statusCode, 429);
  assert.equal(r.corpo.codigo, 'limite');
});

test('proteções: 415, origem, rota, método e jogo', async () => {
  const c = cliente();
  assert.equal((await c.chamar({ method: 'POST', rota: 'votos', body: {}, headers: { 'content-type': 'text/plain' } })).statusCode, 415);
  assert.equal((await c.chamar({ method: 'POST', rota: 'votos', body: {}, headers: { origin: 'https://malicioso.test' } })).statusCode, 403);
  assert.equal((await c.chamar({ rota: 'nada' })).statusCode, 404);
  const metodo = await c.chamar({ method: 'PUT', rota: 'votos' });
  assert.equal(metodo.statusCode, 405);
  assert.equal(metodo.headers.allow, 'POST, DELETE');
  const jogo = await c.chamar({ rota: 'sessao', query: { jogo: 'outro' } });
  assert.equal(jogo.statusCode, 400);
  assert.equal(jogo.corpo.codigo, 'jogo_invalido');
});

test('catálogo em rascunho não recebe votos em produção', async () => {
  const env = { ...ENV, VERCEL_ENV: 'production', TURNSTILE_SECRET_KEY: 'x' };
  const r = await cliente({ env, catalogo: { ...CATALOGO, rascunho: true } }).chamar({ rota: 'sessao' });
  assert.equal(r.statusCode, 503);
  assert.equal(r.corpo.codigo, 'catalogo_indisponivel');
});

test('parâmetro fora da lista e limite fora de 10, 50 ou 100 dão 400 sem tocar no Redis', async () => {
  const c = cliente();
  const furo = await c.chamar({ rota: 'rankings', query: { x: String(Math.random()) } });
  assert.equal(furo.statusCode, 400);
  assert.equal(furo.corpo.codigo, 'parametro_invalido');
  assert.equal((await c.chamar({ rota: 'mata-mata', query: { limite: '7' } })).corpo.codigo, 'parametro_invalido');
  assert.equal((await c.chamar({ method: 'DELETE', rota: 'votos', query: { ano: '1970', y: '1' } })).statusCode, 400);
  assert.deepEqual([...c.redis.kv.keys()].filter(semLimite), []);
  assert.equal((await c.chamar({ rota: 'mata-mata', query: { limite: '10' } })).statusCode, 200);
});

test('Turnstile: com a chave real, o hostname precisa ser o do site e o IP não é enviado', async () => {
  const corpos = [];
  const cloudflare = (hostname) => async (_url, init) => {
    corpos.push(String(init.body));
    return { json: async () => ({ success: true, hostname }) };
  };
  const env = { ...ENV, TURNSTILE_SECRET_KEY: 'segredo-real' };
  const outro = await votar(cliente({ env, fetchFn: cloudflare('outro.site') }), 1970, 1, { turnstile: 't' });
  assert.equal(outro.corpo.codigo, 'verificacao_falhou');
  const mesmo = await votar(cliente({ env, fetchFn: cloudflare('site.test') }), 1970, 1, { turnstile: 't' });
  assert.equal(mesmo.statusCode, 200);
  assert.ok(corpos.every((b) => !b.includes('remoteip')));
});
