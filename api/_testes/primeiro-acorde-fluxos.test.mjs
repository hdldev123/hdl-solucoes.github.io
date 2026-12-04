// E1 do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 6.3 e seção 7): fluxos completos passando pelo
// handler comum (criarHandlerJogos), com Redis, Deezer e Turnstile falsos e fila sintética injetada.
// Nunca lê a fila real (scripts/jogos/primeiro-acorde/dados/fila.csv) nem fila.gerada.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { SCRIPT_JOGADA } from '../_lib/jogos/primeiro-acorde/rotas.js';
import { _limparCachePrevias } from '../_lib/jogos/primeiro-acorde/previa.js';

console.error = () => {};
console.warn = () => {};

// ---- Redis falso (SCRIPT_JOGADA reproduzido em JS, como nos outros testes do jogo) ----
function redisFalso() {
  const kv = new Map();
  const ex = new Map();
  const mapa = (k) => (kv.get(k) instanceof Map ? kv.get(k) : kv.set(k, new Map()).get(k));
  return {
    kv,
    ex,
    async incr(k) { const v = Number(kv.get(k) || 0) + 1; kv.set(k, v); return v; },
    async expire() { return 1; },
    async get(k) { const v = kv.get(k); return v instanceof Map ? null : v ?? null; },
    async set(k, v, o = {}) { kv.set(k, v); if (o.ex) ex.set(k, o.ex); return 'OK'; },
    async hget(k, f) { const h = kv.get(k); return h instanceof Map ? h.get(f) ?? null : null; },
    async hgetall(k) {
      const h = kv.get(k);
      if (!(h instanceof Map) || !h.size) return null;
      return Object.fromEntries([...h].map(([f, v]) => [f, /^\d+$/.test(v) ? Number(v) : v]));
    },
    async hmget(k, ...campos) {
      const h = kv.get(k);
      if (!(h instanceof Map)) return null;
      const r = Object.fromEntries(campos.map((c) => [c, h.has(c) ? Number(h.get(c)) : null]));
      return Object.values(r).every((v) => v === null) ? null : r;
    },
    async eval(script, keys, args) {
      if (script !== SCRIPT_JOGADA) throw new Error('script desconhecido');
      const [kPartida, kContagem] = keys;
      const [histLido, histNovo, elimNovo, res, validade, criadaEm] = args;
      const p = mapa(kPartida);
      if (p.has('res')) return 0;
      if ((p.get('hist') ?? '') !== histLido) return 0;
      p.set('hist', histNovo).set('elim', elimNovo);
      if (!p.has('criadaEm')) p.set('criadaEm', criadaEm);
      const c = mapa(kContagem);
      if (res !== '') { p.set('res', res); c.set(res, String(Number(c.get(res) || 0) + 1)); }
      ex.set(kPartida, Number(validade));
      if (res === '') return 1;
      return ['1', '2', '4', '8', 'x'].map((r) => (c.has(r) ? c.get(r) : null));
    },
  };
}

// ---- Fila sintética (4 dias; certa em posições diferentes) ----
const CORRETAS = [1, 2, 0, 3];
const ID_FAIXA = (n) => 6660000 + n;
const ANO_FAIXA = (n) => 2013 + n - 1; // dia 1 = 2013
const capa = (n) => `https://cdn-images.dzcdn.net/images/cover/${String(n).repeat(32)}/250x250-000000-80-0-0.jpg`;
function diaFila(n) {
  const opcoes = ['A', 'B', 'C', 'D'].map((l) => ({ titulo: `Faixa ${n}${l}`, artista: `Banda ${n}${l}` }));
  const certa = opcoes[CORRETAS[n - 1]];
  return {
    dia: n,
    opcoes,
    correta: CORRETAS[n - 1],
    resposta: { titulo: certa.titulo, artista: certa.artista, ano: ANO_FAIXA(n), deezerId: ID_FAIXA(n), capa: capa(n), inicio: 7 },
  };
}
const modulo = (inicio = '2026-12-03') => ({
  versao: 1,
  formato: 'aberto',
  inicio,
  fila: { versao: 1, jogo: 'primeiro-acorde', geradoEm: '2026-12-01T00:00:00.000Z', rascunho: false, dias: [1, 2, 3, 4].map(diaFila) },
});

// ---- Cenário ----
const ENV = { JOGOS_SEGREDO_SESSAO: 'segredo-teste', CADERNO_SALT: 'sal' };
const AGORA = Date.parse('2026-12-03T12:00:00Z'); // dia 2026-12-03 em Brasília
const HOJE = '2026-12-03';
const AMANHA = '2026-12-04';
const CERTA = String(CORRETAS[0] + 1); // '2'
const URL_PREVIA = (agora) => `https://cdnt-preview.dzcdn.net/api/1/1/abc/def.mp3?hdnea=exp=${Math.floor(agora / 1000) + 900}~acl=/api/*`;

function fetchFalso({ agora = () => AGORA, preview } = {}) {
  const f = async (url) => {
    const u = String(url);
    if (u.includes('api.deezer.com')) {
      f.deezer += 1;
      f.urls.push(u);
      if (preview === 'falha') throw new Error('rede');
      const p = preview === undefined ? URL_PREVIA(agora()) : preview;
      return { json: async () => (p === 'erro' ? { error: { type: 'DataException' } } : { id: 1, readable: true, preview: p }) };
    }
    if (u.includes('challenges.cloudflare.com')) return { json: async () => ({ success: true }) };
    throw new Error(`fetch inesperado: ${u}`);
  };
  f.deezer = 0;
  f.urls = [];
  return f;
}

function reqFalso({ method = 'GET', rota, body, cookie, ip }) {
  const h = { host: 'site.test', 'x-forwarded-for': ip, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) };
  if (cookie) h.cookie = cookie;
  return { method, url: `/api/jogos/${rota}?jogo=primeiro-acorde`, body, headers: h };
}
function resFalso() {
  const r = { headers: {}, statusCode: 200, corpo: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (s) => { r.corpo = s ? JSON.parse(s) : null; };
  return r;
}

/** Um handler com Redis falso; cada pessoa() tem seu cookie. Toda resposta fica em `respostas`. */
function jogo({ deps = {}, fetchFn, redis = redisFalso() } = {}) {
  _limparCachePrevias();
  const relogio = { agora: AGORA };
  const f = fetchFn || fetchFalso({ agora: () => relogio.agora });
  const handler = criarHandlerJogos({
    redis, env: ENV, filaPrimeiroAcorde: modulo(), fetchFn: f, agora: () => relogio.agora, ...deps,
  });
  const respostas = [];
  const pessoa = (ip = '1.2.3.4') => {
    let cookie = null;
    const chamar = async (opcoes) => {
      const res = resFalso();
      await handler(reqFalso({ cookie, ip, ...opcoes }), res);
      const set = res.headers['set-cookie'];
      if (set) cookie = set.split(';')[0];
      respostas.push(res);
      return res;
    };
    return {
      chamar,
      get sid() { return cookie ? cookie.split('=')[1].split('.')[0] : null; },
      desafio: () => chamar({ rota: 'desafio' }),
      palpite: (corpo) => chamar({ method: 'POST', rota: 'palpite', body: corpo }),
    };
  };
  return { redis, fetchFn: f, relogio, respostas, pessoa };
}

const TOK = { turnstile: 'tok' };
const errar = (etapa, opcao, extra = {}) => ({ dia: HOJE, etapa, acao: 'palpite', opcao, ...extra });
const pular = (etapa, extra = {}) => ({ dia: HOJE, etapa, acao: 'pular', ...extra });

// ---- Lista proibida antes do fim ----
const PROIBIDOS = [
  [new RegExp(String(ID_FAIXA(1))), 'deezerId (número)'],
  [/deezerId/i, 'deezerId (campo)'],
  [/dzcdn\.net\/images\/cover/, 'URL de capa'],
  [/deezer\.com\/track/, 'link do Deezer'],
  [/opcaoCorreta/, 'opcaoCorreta'],
  [/correta/i, 'a palavra correta'],
  [new RegExp(`\\b${ANO_FAIXA(1)}\\b`), 'ano'],
  [/"ano"|"capa"|"linkDeezer"/, 'campo de revelação'],
];
function semVazamento(res) {
  const texto = JSON.stringify(res.corpo);
  for (const [re, nome] of PROIBIDOS) assert.doesNotMatch(texto, re, `${nome} vazou em ${res.statusCode}: ${texto}`);
}
/** Varre tudo o que o cenário respondeu e não é fim de partida (status 'fim' ou revelação presente). */
function varrerAntesDoFim(respostas) {
  const alvo = respostas.filter((r) => r.corpo && r.corpo.status !== 'fim' && !r.corpo.revelacao && !r.corpo.estado?.revelacao);
  for (const r of alvo) semVazamento(r);
  return alvo;
}

// ---- Caminhos completos ----
test('acertar de primeira (1 s): fim, revelação e comunidade só depois do acerto', async () => {
  const j = jogo();
  const p = j.pessoa();
  const antes = await p.desafio();
  assert.equal(antes.corpo.status, 'jogando');
  assert.equal(antes.corpo.revelacao, null);
  const r = await p.palpite(errar(0, CERTA, TOK));
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.partida.resultado, '1');
  assert.equal(r.corpo.revelacao.titulo, 'Faixa 1B');
  assert.equal(r.corpo.comunidade.total, 1);
  const depois = await p.desafio();
  assert.equal(depois.corpo.status, 'fim');
  assert.equal(depois.corpo.partida.resultado, '1');
});

test('pular, pular e acertar dá 4 s', async () => {
  const p = jogo().pessoa();
  await p.palpite(pular(0, TOK));
  await p.palpite(pular(1));
  const r = await p.palpite(errar(2, CERTA));
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.partida.resultado, '4');
  assert.deepEqual(r.corpo.partida.historico, ['p', 'p', 'a']);
});

test('errar, pular, errar e acertar dá 8 s', async () => {
  const p = jogo().pessoa();
  await p.palpite(errar(0, '1', TOK));
  await p.palpite(pular(1));
  await p.palpite(errar(2, '3'));
  const r = await p.palpite(errar(3, CERTA));
  assert.equal(r.corpo.partida.resultado, '8');
  assert.deepEqual(r.corpo.partida.historico, ['e', 'p', 'e', 'a']);
});

test('errar três vezes seguidas (sobra uma opção) dá x', async () => {
  const p = jogo().pessoa();
  await p.palpite(errar(0, '1', TOK));
  await p.palpite(errar(1, '3'));
  const r = await p.palpite(errar(2, '4'));
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.partida.resultado, 'x');
  assert.equal(r.corpo.revelacao.titulo, 'Faixa 1B');
});

test('pular quatro vezes dá x (desistiu)', async () => {
  const p = jogo().pessoa();
  await p.palpite(pular(0, TOK));
  await p.palpite(pular(1));
  await p.palpite(pular(2));
  const r = await p.palpite(pular(3));
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.ultimaAcao, 'desistiu');
  assert.equal(r.corpo.partida.resultado, 'x');
});

test('depois do fim, qualquer jogada é recusada com 409 e a contagem do dia não anda', async () => {
  const j = jogo();
  const p = j.pessoa();
  await p.palpite(errar(0, CERTA, TOK));
  for (const corpo of [pular(1), errar(1, '1'), pular(0), errar(0, CERTA)]) {
    const r = await p.palpite(corpo);
    assert.equal(r.statusCode, 409, JSON.stringify(corpo));
  }
  assert.equal(j.redis.kv.get(`jogos-local:pa:c:${HOJE}`).get('1'), '1');
});

// ---- Sessões no mesmo IP ----
test('duas sessões no mesmo IP: cada uma com a sua partida, e a contagem do dia soma as duas', async () => {
  const j = jogo();
  const a = j.pessoa('7.7.7.7');
  const b = j.pessoa('7.7.7.7');
  await a.palpite(errar(0, CERTA, TOK));
  const rb0 = await b.palpite(pular(0, TOK));
  assert.equal(rb0.statusCode, 200);
  assert.notEqual(a.sid, b.sid, 'sessões diferentes');
  assert.equal(rb0.corpo.status, 'jogando', 'a partida de A não vaza para B');
  assert.deepEqual(rb0.corpo.partida.historico, ['p']);

  await b.palpite(pular(1));
  await b.palpite(pular(2));
  const fimB = await b.palpite(pular(3));
  assert.equal(fimB.corpo.comunidade.total, 2);
  assert.deepEqual(fimB.corpo.comunidade.resultados['1'], { pessoas: 1, percentual: 50 });
  assert.deepEqual(fimB.corpo.comunidade.resultados.x, { pessoas: 1, percentual: 50 });

  const getA = await a.desafio();
  assert.equal(getA.corpo.partida.resultado, '1', 'a partida de A segue intacta');
  assert.equal(getA.corpo.comunidade.total, 2);
  const chaves = [...j.redis.kv.keys()].filter((k) => k.startsWith(`jogos-local:pa:p:${HOJE}:`));
  assert.equal(chaves.length, 2, 'uma partida por sessão');
});

// ---- Concorrência ----
test('duas jogadas simultâneas da mesma sessão e etapa: uma 200 e a outra 409 com estado', async () => {
  const j = jogo();
  const p = j.pessoa();
  await p.palpite(pular(0, TOK));
  const [x, y] = await Promise.all([p.palpite(pular(1)), p.palpite(pular(1))]);
  const status = [x.statusCode, y.statusCode].sort();
  assert.deepEqual(status, [200, 409]);
  const perdeu = x.statusCode === 409 ? x : y;
  assert.equal(perdeu.corpo.codigo, 'etapa_desatualizada');
  assert.ok(perdeu.corpo.estado, 'o 409 traz o estado atual');
  assert.deepEqual(perdeu.corpo.estado.partida.historico, ['p', 'p']);
  assert.equal(perdeu.corpo.estado.partida.etapa, 2);
  semVazamento(perdeu);
  const get = await p.desafio();
  assert.deepEqual(get.corpo.partida.historico, ['p', 'p'], 'a jogada só foi aplicada uma vez');
});

test('dois acertos simultâneos da mesma sessão contam uma vez só', async () => {
  const j = jogo();
  const p = j.pessoa();
  await p.palpite(pular(0, TOK));
  const rs = await Promise.all([p.palpite(errar(1, CERTA)), p.palpite(errar(1, CERTA))]);
  assert.deepEqual(rs.map((r) => r.statusCode).sort(), [200, 409]);
  assert.equal(j.redis.kv.get(`jogos-local:pa:c:${HOJE}`).get('2'), '1');
});

// ---- Virada do dia ----
test('virada da meia-noite (03:00 UTC): jogada com o dia de ontem dá 409; o GET mostra o desafio e a partida novos', async () => {
  const j = jogo();
  const p = j.pessoa();
  j.relogio.agora = Date.parse('2026-12-04T02:59:00Z');
  const r0 = await p.palpite(pular(0, TOK));
  assert.equal(r0.statusCode, 200);

  j.relogio.agora = Date.parse('2026-12-04T03:00:00Z');
  const velha = await p.palpite(pular(1));
  assert.equal(velha.statusCode, 409);
  assert.equal(velha.corpo.codigo, 'dia_encerrado');
  assert.equal(velha.corpo.dia, AMANHA);
  semVazamento(velha);

  const novo = await p.desafio();
  assert.equal(novo.statusCode, 200);
  assert.equal(novo.corpo.dia, AMANHA);
  assert.equal(novo.corpo.numero, 2);
  assert.equal(novo.corpo.status, 'jogando');
  assert.deepEqual(novo.corpo.partida, { etapa: 0, historico: [], eliminadas: [], resultado: null });
  assert.equal(novo.corpo.opcoes[0].titulo, 'Faixa 2A');
  assert.equal(novo.corpo.verificado, true, 'a sessão continua valendo no dia novo');

  const jogada = await p.palpite({ dia: AMANHA, etapa: 0, acao: 'pular' });
  assert.equal(jogada.statusCode, 200, 'sem novo Turnstile');
  assert.deepEqual(jogada.corpo.partida.historico, ['p']);
  assert.ok(j.redis.kv.has(`jogos-local:pa:p:${HOJE}:${p.sid}`));
  assert.ok(j.redis.kv.has(`jogos-local:pa:p:${AMANHA}:${p.sid}`));
});

test('a contagem do dia novo começa do zero', async () => {
  const j = jogo();
  const a = j.pessoa();
  await a.palpite(errar(0, CERTA, TOK));
  j.relogio.agora = Date.parse('2026-12-04T03:00:00Z');
  const b = j.pessoa();
  await b.palpite({ dia: AMANHA, etapa: 0, acao: 'palpite', opcao: String(CORRETAS[1] + 1), turnstile: 'tok' });
  const get = await b.desafio();
  assert.equal(get.corpo.comunidade.total, 1);
});

// ---- Sem desafio ----
test('antes do início: GET 200 sem_desafio e POST 404', async () => {
  const j = jogo({ deps: { filaPrimeiroAcorde: modulo('2026-12-10') } });
  const p = j.pessoa();
  const g = await p.desafio();
  assert.equal(g.statusCode, 200);
  assert.equal(g.corpo.status, 'sem_desafio');
  assert.equal(g.corpo.motivo, 'antes_do_inicio');
  assert.equal(g.corpo.comecaEm, '2026-12-10');
  const r = await p.palpite(pular(0, TOK));
  assert.equal(r.statusCode, 404);
  assert.equal(r.corpo.codigo, 'sem_desafio');
  assert.equal(r.headers['set-cookie'], undefined, 'nenhuma sessão nasce');
  assert.equal(j.fetchFn.deezer, 0, 'sem desafio não chama o Deezer');
  semVazamento(g);
  semVazamento(r);
});

test('depois do último dia: GET 200 sem_desafio e POST 404', async () => {
  const j = jogo({ deps: { filaPrimeiroAcorde: modulo('2026-11-20') } }); // 4 dias: 20 a 23/11
  const p = j.pessoa();
  const g = await p.desafio();
  assert.equal(g.statusCode, 200);
  assert.equal(g.corpo.status, 'sem_desafio');
  assert.equal(g.corpo.motivo, 'fila_encerrada');
  const r = await p.palpite(pular(0, TOK));
  assert.equal(r.statusCode, 404);
  assert.equal(r.corpo.codigo, 'sem_desafio');
  semVazamento(g);
});

test('no último dia da fila ainda há desafio; no dia seguinte, não', async () => {
  const j = jogo({ deps: { filaPrimeiroAcorde: modulo('2026-11-30') } }); // dias 30/11, 01, 02 e 03/12
  const p = j.pessoa();
  const ultimo = await p.desafio();
  assert.equal(ultimo.corpo.status, 'jogando');
  assert.equal(ultimo.corpo.numero, 4);
  j.relogio.agora = Date.parse('2026-12-04T03:00:00Z');
  const fim = await p.desafio();
  assert.equal(fim.corpo.status, 'sem_desafio');
  assert.equal(fim.corpo.motivo, 'fila_encerrada');
});

// ---- Prévia ----
test('prévia indisponível: audio null e a rota responde 200; dá para jogar', async () => {
  for (const preview of ['erro', '', 'falha', 'https://exemplo.com/x.mp3']) {
    const j = jogo({ fetchFn: fetchFalso({ preview }) });
    const p = j.pessoa();
    const g = await p.desafio();
    assert.equal(g.statusCode, 200, preview);
    assert.equal(g.corpo.audio, null, preview);
    assert.equal(g.corpo.opcoes.length, 4);
    const r = await p.palpite(errar(0, CERTA, TOK));
    assert.equal(r.statusCode, 200, preview);
    assert.equal(r.corpo.partida.resultado, '1');
  }
});

test('prévia com cache: uma chamada ao Deezer para várias requisições e sessões', async () => {
  const j = jogo();
  const a = j.pessoa('1.1.1.1');
  const b = j.pessoa('2.2.2.2');
  await Promise.all([a.desafio(), b.desafio(), a.desafio()]);
  await a.palpite(pular(0, TOK));
  await b.desafio();
  await a.desafio();
  assert.equal(j.fetchFn.deezer, 1);
  assert.deepEqual(j.fetchFn.urls, [`https://api.deezer.com/track/${ID_FAIXA(1)}`]);
  const a1 = await a.desafio();
  const b1 = await b.desafio();
  assert.equal(a1.corpo.audio.url, b1.corpo.audio.url);
  // O jogo continua funcionando com o cache vindo só do Redis (memória vazia = outra instância).
  _limparCachePrevias();
  const c = await a.desafio();
  assert.equal(c.corpo.audio.url, a1.corpo.audio.url);
  assert.equal(j.fetchFn.deezer, 1, 'a outra instância leu do Redis');
});

// ---- Limites ----
test('limite jogos-palpite: 429 com Retry-After por sessão, e outra sessão no mesmo IP continua', async () => {
  const j = jogo();
  const a = j.pessoa('3.3.3.3');
  const b = j.pessoa('3.3.3.3');
  await a.palpite(pular(0, TOK));
  for (let i = 0; i < 30; i += 1) assert.equal((await a.palpite({ dia: HOJE, etapa: 9, acao: 'pular' })).statusCode, 400);
  const barrada = await a.palpite(pular(1));
  assert.equal(barrada.statusCode, 429);
  assert.equal(barrada.corpo.codigo, 'limite');
  assert.ok(Number(barrada.headers['retry-after']) >= 1);
  semVazamento(barrada);
  assert.equal((await a.palpite(errar(1, CERTA))).statusCode, 429, 'continua barrada');

  const rb = await b.palpite(pular(0, TOK));
  assert.equal(rb.statusCode, 200, 'a outra sessão não é afetada');
  assert.equal((await b.palpite(pular(1))).statusCode, 200);
  // O GET (jogos-leitura) da sessão barrada em palpite não é bloqueado pelo limite de palpite.
  assert.equal((await a.desafio()).statusCode, 200);
});

// ---- Varredura geral de vazamento ----
test('nenhuma resposta antes do fim (GET, POST, 400, 403, 409, 429) tem dado que identifique a música', async () => {
  const j = jogo();
  const a = j.pessoa('4.4.4.4');
  const b = j.pessoa('4.4.4.4');
  const c = j.pessoa('4.4.4.4');

  await a.desafio(); // GET sem sessão
  const r403 = await a.palpite(pular(0)); // sem Turnstile
  assert.equal(r403.statusCode, 403);
  const r400 = await a.palpite({ dia: HOJE, etapa: 9, acao: 'pular' });
  assert.equal(r400.statusCode, 400);
  const rDia = await a.palpite({ dia: '2026-12-02', etapa: 0, acao: 'pular' });
  assert.equal(rDia.statusCode, 409);
  const r200 = await a.palpite(errar(0, '1', TOK)); // errou
  assert.equal(r200.statusCode, 200);
  assert.equal(r200.corpo.status, 'jogando');
  await a.desafio();
  const rDup = await a.palpite(errar(1, '1')); // opção já descartada
  assert.equal(rDup.statusCode, 400);
  const rEtapa = await a.palpite(pular(0)); // etapa velha
  assert.equal(rEtapa.statusCode, 409);
  assert.ok(rEtapa.corpo.estado);
  const rSkip = await a.palpite(pular(1));
  assert.equal(rSkip.statusCode, 200);

  // 429 da sessão B
  await b.palpite(pular(0, TOK));
  let barrada = null;
  for (let i = 0; i < 40 && !barrada; i += 1) {
    const r = await b.palpite({ dia: HOJE, etapa: 9, acao: 'pular' });
    if (r.statusCode === 429) barrada = r;
  }
  assert.ok(barrada, 'chegou ao 429');

  // Sessão C joga sem terminar; outras variações de erro.
  await c.palpite(pular(0, TOK));
  await c.chamar({ method: 'POST', rota: 'palpite', body: { dia: HOJE, etapa: 0, acao: 'palpite', opcao: '9' } });
  await c.chamar({ method: 'POST', rota: 'palpite', body: 'lixo' });
  await c.desafio();

  const varridas = varrerAntesDoFim(j.respostas);
  const codigos = new Set(varridas.map((r) => r.statusCode));
  for (const s of [200, 400, 403, 409, 429]) assert.ok(codigos.has(s), `a varredura inclui ${s}`);
  assert.ok(varridas.length >= 15);
  // As opções do GET só têm id, título e artista e vêm na mesma ordem para todos.
  const gets = j.respostas.filter((r) => r.corpo?.opcoes);
  for (const g of gets) for (const o of g.corpo.opcoes) assert.deepEqual(Object.keys(o).sort(), ['artista', 'id', 'titulo']);
  assert.equal(new Set(gets.map((g) => JSON.stringify(g.corpo.opcoes))).size, 1);
});

test('a revelação aparece só no fim: a mesma varredura acusa o vazamento depois do acerto', async () => {
  const p = jogo().pessoa();
  const fim = await p.palpite(errar(0, CERTA, TOK));
  assert.throws(() => semVazamento(fim), 'o detector de vazamento enxerga a revelação');
  assert.equal(fim.corpo.revelacao.linkDeezer, `https://www.deezer.com/track/${ID_FAIXA(1)}`);
});
