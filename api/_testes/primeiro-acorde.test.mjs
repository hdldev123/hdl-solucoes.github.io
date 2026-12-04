// API do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 7, itens 3 a 6): GET desafio e POST palpite
// pelo handler da função única dos jogos, com Redis falso e Deezer/Turnstile falsos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { SCRIPT_JOGADA } from '../_lib/jogos/primeiro-acorde/rotas.js';
import { _limparCachePrevias } from '../_lib/jogos/primeiro-acorde/previa.js';
import { _limparCacheFila, carregarFila, desafioDoDia, prepararFila } from '../_lib/jogos/primeiro-acorde/fila.js';
import { cifrar, gerarChave } from '../_lib/jogos/primeiro-acorde/cifra.js';
import exemplo from '../_lib/jogos/primeiro-acorde/fila.exemplo.js';

// Os testes provocam falhas de propósito; o servidor registra o motivo no log.
const logs = [];
console.error = (...a) => { logs.push(a.join(' ')); };
console.warn = () => {};

// ---- Redis falso, com SCRIPT_JOGADA reproduzido em JS (como jogos.test.mjs faz com SCRIPT_VOTAR) ----
function redisFalso() {
  const kv = new Map();
  const ex = new Map();
  const mapa = (k) => (kv.get(k) instanceof Map ? kv.get(k) : kv.set(k, new Map()).get(k));
  return {
    kv,
    ex,
    comandos: 0,
    async incr(k) { const v = Number(kv.get(k) || 0) + 1; kv.set(k, v); return v; },
    async expire() { return 1; },
    async get(k) { const v = kv.get(k); return v instanceof Map ? null : v ?? null; },
    async set(k, v, o = {}) { kv.set(k, v); if (o.ex) ex.set(k, o.ex); return 'OK'; },
    async hget(k, f) { const h = kv.get(k); return h instanceof Map ? h.get(f) ?? null : null; },
    async hgetall(k) {
      const h = kv.get(k);
      if (!(h instanceof Map) || !h.size) return null;
      // O Upstash converte textos numéricos em número.
      return Object.fromEntries([...h].map(([f, v]) => [f, /^\d+$/.test(v) ? Number(v) : v]));
    },
    // Como o Upstash: objeto por campo, ou null se nenhum existir.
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

// ---- Fila de teste (aberta; ano e deezerId fora do alcance de coincidências com outros números da resposta) ----
const capa = (n) => `https://cdn-images.dzcdn.net/images/cover/${String(n).repeat(32).slice(0, 32)}/250x250-000000-80-0-0.jpg`;
const CORRETAS = [1, 2, 0, 3]; // índice da certa em cada dia
const ID_FAIXA = (n) => 7770000 + n;
const ANO_FAIXA = (n) => 2012 + n;
function diaFila(n) {
  const letras = ['A', 'B', 'C', 'D'];
  const opcoes = letras.map((l) => ({ titulo: `Música ${n}${l}`, artista: `Artista ${n}${l}` }));
  const certa = opcoes[CORRETAS[n - 1]];
  return {
    dia: n,
    opcoes,
    correta: CORRETAS[n - 1],
    resposta: { titulo: certa.titulo, artista: certa.artista, ano: ANO_FAIXA(n), deezerId: ID_FAIXA(n), capa: capa(n), inicio: 12.5 },
  };
}
const filaDe = (rascunho = false) => ({
  versao: 1, jogo: 'primeiro-acorde', geradoEm: '2026-12-01T00:00:00.000Z', rascunho, dias: [1, 2, 3, 4].map(diaFila),
});
const moduloAberto = (inicio = '2026-12-03', rascunho = false) => ({ versao: 1, formato: 'aberto', inicio, fila: filaDe(rascunho) });
const moduloCifrado = (chave, inicio = '2026-12-03', rascunho = false) => ({
  versao: 1, formato: 'cifrado', inicio, geradoEm: '2026-12-01T00:00:00.000Z', totalDias: 4,
  cifra: cifrar(JSON.stringify(filaDe(rascunho)), chave),
});

// ---- Cenário ----
const ENV = { JOGOS_SEGREDO_SESSAO: 'segredo-teste', CADERNO_SALT: 'sal' };
const AGORA = Date.parse('2026-12-03T12:00:00Z'); // dia 2026-12-03 em Brasília; vira às 03:00 UTC
const HOJE = '2026-12-03';
const CORRETA_HOJE = String(CORRETAS[0] + 1); // dia 1: id '2'
const URL_PREVIA = (agora) => `https://cdnt-preview.dzcdn.net/api/1/1/abc/def.mp3?hdnea=exp=${Math.floor(agora / 1000) + 900}~acl=/api/*`;

function fetchFalso({ agora = () => AGORA, preview, turnstile = true } = {}) {
  const f = async (url) => {
    const u = String(url);
    if (u.includes('api.deezer.com')) {
      f.deezer += 1;
      f.urls.push(u);
      if (preview === 'falha') throw new Error('rede');
      const p = preview === undefined ? URL_PREVIA(agora()) : preview;
      return { json: async () => (p === 'erro' ? { error: { type: 'DataException' } } : { id: 1, readable: true, preview: p }) };
    }
    if (u.includes('challenges.cloudflare.com')) {
      f.turnstile += 1;
      return { json: async () => ({ success: turnstile }) };
    }
    throw new Error(`fetch inesperado: ${u}`);
  };
  f.deezer = 0;
  f.turnstile = 0;
  f.urls = [];
  return f;
}

function reqFalso({ method = 'GET', rota, query = {}, body, cookie, headers = {} }) {
  const qs = new URLSearchParams({ jogo: 'primeiro-acorde', ...query }).toString();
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

/** Uma pessoa (cookie próprio) no mesmo handler e Redis. */
function jogo(extra = {}) {
  _limparCachePrevias();
  const relogio = { agora: AGORA };
  const redis = extra.redis !== undefined ? extra.redis : redisFalso();
  const fetchFn = extra.fetchFn || fetchFalso({ agora: () => relogio.agora });
  const deps = {
    redis, env: ENV, filaPrimeiroAcorde: moduloAberto(), fetchFn, agora: () => relogio.agora, ...extra.deps,
  };
  const handler = criarHandlerJogos(deps);
  const respostas = [];
  const pessoa = (ip = '1.2.3.4') => {
    let cookie = null;
    return {
      get cookie() { return cookie; },
      set cookie(c) { cookie = c; },
      async chamar(opcoes) {
        const res = resFalso();
        await handler(reqFalso({ cookie, headers: { 'x-forwarded-for': ip }, ...opcoes }), res);
        const set = res.headers['set-cookie'];
        if (set) cookie = set.split(';')[0];
        respostas.push(res);
        return res;
      },
      desafio(opcoes = {}) { return this.chamar({ rota: 'desafio', ...opcoes }); },
      palpite(corpo, opcoes = {}) { return this.chamar({ method: 'POST', rota: 'palpite', body: corpo, ...opcoes }); },
    };
  };
  return { redis, fetchFn, relogio, respostas, pessoa, handler };
}

const palpite = (etapa, opcao, extra = {}) => ({ dia: HOJE, etapa, acao: 'palpite', opcao, ...extra });
const pular = (etapa, extra = {}) => ({ dia: HOJE, etapa, acao: 'pular', ...extra });
const semLimite = (k) => !k.includes(':rl:');

// ---- Sem vazamento (item 4) ----
const PROIBIDOS = [
  [new RegExp(String(ID_FAIXA(1))), 'deezerId'],
  [/dzcdn\.net\/images\/cover/, 'capa'],
  [/deezer\.com\/track/, 'link do Deezer'],
  [/opcaoCorreta/, 'opcaoCorreta'],
  [/correta/i, 'correta'],
  [new RegExp(`\\b${ANO_FAIXA(1)}\\b`), 'ano'],
  [/"capa"|"ano"|"linkDeezer"|"deezerId"/, 'campo de revelação'],
];
function semVazamento(res, antesDoFim = true) {
  if (!antesDoFim) return;
  const texto = JSON.stringify(res.corpo);
  for (const [re, nome] of PROIBIDOS) assert.doesNotMatch(texto, re, `${nome} vazou em ${res.statusCode}: ${texto}`);
}

// ---- Caminhos completos (item 3) ----
test('acertar em 1 s: fim com resultado 1, revelação e comunidade', async () => {
  const j = jogo();
  const p = j.pessoa();
  const r = await p.palpite(palpite(0, CORRETA_HOJE, { turnstile: 'tok' }));
  assert.equal(r.statusCode, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.ultimaAcao, 'acertou');
  assert.deepEqual(r.corpo.partida, { etapa: 0, historico: ['a'], eliminadas: [], resultado: '1' });
  assert.equal(r.corpo.numero, 1);
  assert.equal(r.corpo.revelacao.opcaoCorreta, CORRETA_HOJE);
  assert.equal(r.corpo.revelacao.titulo, 'Música 1B');
  assert.equal(r.corpo.revelacao.ano, ANO_FAIXA(1));
  assert.equal(r.corpo.revelacao.linkDeezer, `https://www.deezer.com/track/${ID_FAIXA(1)}`);
  assert.equal(r.corpo.comunidade.total, 1);
  assert.deepEqual(r.corpo.comunidade.resultados['1'], { pessoas: 1, percentual: 100 });
  assert.equal(r.corpo.comunidade.resultados.x.pessoas, 0);
  assert.equal(r.headers['cache-control'], 'no-store');
});

test('p, p, a dá 4 s', async () => {
  const p = jogo().pessoa();
  const um = await p.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(um.corpo.ultimaAcao, 'pulou');
  assert.equal(um.corpo.partida.etapa, 1);
  assert.equal((await p.palpite(pular(1))).corpo.partida.etapa, 2);
  const r = await p.palpite(palpite(2, CORRETA_HOJE));
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.partida.resultado, '4');
  assert.deepEqual(r.corpo.partida.historico, ['p', 'p', 'a']);
  assert.equal(r.corpo.partida.etapa, 2);
});

test('e, p, e, a dá 8 s', async () => {
  const p = jogo().pessoa();
  const e1 = await p.palpite(palpite(0, '1', { turnstile: 'tok' }));
  assert.equal(e1.corpo.ultimaAcao, 'errou');
  assert.deepEqual(e1.corpo.partida.eliminadas, ['1']);
  assert.equal(e1.corpo.status, 'jogando');
  await p.palpite(pular(1));
  const e3 = await p.palpite(palpite(2, '3'));
  assert.deepEqual(e3.corpo.partida.eliminadas, ['1', '3']);
  assert.equal(e3.corpo.partida.etapa, 3);
  const r = await p.palpite(palpite(3, CORRETA_HOJE));
  assert.equal(r.corpo.partida.resultado, '8');
  assert.deepEqual(r.corpo.partida.historico, ['e', 'p', 'e', 'a']);
});

test('e, e, e dá x (sobrou uma opção)', async () => {
  const p = jogo().pessoa();
  await p.palpite(palpite(0, '1', { turnstile: 'tok' }));
  await p.palpite(palpite(1, '3'));
  const r = await p.palpite(palpite(2, '4'));
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.ultimaAcao, 'errou');
  assert.equal(r.corpo.partida.resultado, 'x');
  assert.equal(r.corpo.comunidade.resultados.x.pessoas, 1);
  assert.equal(r.corpo.revelacao.opcaoCorreta, CORRETA_HOJE);
});

test('p, p, p, p dá x e desistiu', async () => {
  const p = jogo().pessoa();
  await p.palpite(pular(0, { turnstile: 'tok' }));
  await p.palpite(pular(1));
  await p.palpite(pular(2));
  const r = await p.palpite(pular(3));
  assert.equal(r.corpo.ultimaAcao, 'desistiu');
  assert.equal(r.corpo.partida.resultado, 'x');
  assert.deepEqual(r.corpo.partida.historico, ['p', 'p', 'p', 'p']);
  assert.equal(r.corpo.partida.etapa, 3);
});

test('errar na etapa de 8 s encerra com x', async () => {
  const p = jogo().pessoa();
  await p.palpite(pular(0, { turnstile: 'tok' }));
  await p.palpite(pular(1));
  await p.palpite(pular(2));
  const r = await p.palpite(palpite(3, '1'));
  assert.equal(r.corpo.status, 'fim');
  assert.equal(r.corpo.partida.resultado, 'x');
  assert.equal(r.corpo.ultimaAcao, 'errou');
});

test('o cookie só nasce na primeira jogada, que exige Turnstile; as seguintes não pedem', async () => {
  const j = jogo();
  const p = j.pessoa();
  const antes = await p.desafio();
  assert.equal(antes.headers['set-cookie'], undefined);
  assert.equal(antes.corpo.verificado, false);
  assert.deepEqual([...j.redis.kv.keys()].filter(semLimite).filter((k) => !k.includes(':pa:previa:')), []);

  const sem = await p.palpite(pular(0));
  assert.equal(sem.statusCode, 403);
  assert.equal(sem.corpo.codigo, 'verificacao_necessaria');
  assert.equal(sem.headers['set-cookie'], undefined);
  assert.equal(j.fetchFn.turnstile, 0);

  const primeira = await p.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(primeira.statusCode, 200);
  assert.match(primeira.headers['set-cookie'], /^hdl_jogos=[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+; Path=\/api\/jogos; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal(j.fetchFn.turnstile, 1);
  const sid = primeira.headers['set-cookie'].split('=')[1].split('.')[0];

  const segunda = await p.palpite(pular(1));
  assert.equal(segunda.statusCode, 200);
  assert.equal(segunda.headers['set-cookie'].split('=')[1].split('.')[0], sid, 'mesma sessão, cookie renovado');
  assert.equal(j.fetchFn.turnstile, 1, 'sem novo Turnstile');
  assert.equal((await p.desafio()).corpo.verificado, true);
  assert.ok(j.redis.kv.has(`jogos-local:pa:p:${HOJE}:${sid}`));
  assert.equal(j.redis.ex.get(`jogos-local:pa:p:${HOJE}:${sid}`), 172800);
});

test('Turnstile recusado: 403 verificacao_falhou e nada gravado; sem chave fora da máquina do dev: 503', async () => {
  const j = jogo({ fetchFn: fetchFalso({ turnstile: false }) });
  const p = j.pessoa();
  const r = await p.palpite(pular(0, { turnstile: 'ruim' }));
  assert.equal(r.statusCode, 403);
  assert.equal(r.corpo.codigo, 'verificacao_falhou');
  assert.equal(r.headers['set-cookie'], undefined);
  assert.deepEqual([...j.redis.kv.keys()].filter(semLimite).filter((k) => !k.includes(':pa:previa:')), []);

  const preview = jogo({ deps: { env: { ...ENV, VERCEL_ENV: 'preview' } } }).pessoa();
  const sem = await preview.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(sem.statusCode, 503);
  assert.equal(sem.corpo.codigo, 'indisponivel');
});

test('o Turnstile só é conferido depois das outras validações (token de uso único)', async () => {
  const j = jogo();
  const p = j.pessoa();
  assert.equal((await p.palpite({ dia: HOJE, etapa: 9, acao: 'pular', turnstile: 'tok' })).statusCode, 400);
  assert.equal((await p.palpite(palpite(1, '1', { turnstile: 'tok' }))).statusCode, 409);
  assert.equal((await p.palpite(palpite(0, '9', { turnstile: 'tok' }))).statusCode, 400);
  assert.equal(j.fetchFn.turnstile, 0);
});

test('409 para etapa antiga e para dia de ontem; 404 sem desafio', async () => {
  const j = jogo();
  const p = j.pessoa();
  await p.palpite(pular(0, { turnstile: 'tok' }));

  const velha = await p.palpite(pular(0));
  assert.equal(velha.statusCode, 409);
  assert.equal(velha.corpo.codigo, 'etapa_desatualizada');
  assert.deepEqual(velha.corpo.estado.partida, { etapa: 1, historico: ['p'], eliminadas: [], resultado: null });
  assert.equal(velha.corpo.estado.status, 'jogando');
  assert.equal(velha.corpo.estado.revelacao, null);
  const adiantada = await p.palpite(pular(2));
  assert.equal(adiantada.corpo.codigo, 'etapa_desatualizada');

  const ontem = await p.palpite({ dia: '2026-12-02', etapa: 1, acao: 'pular' });
  assert.equal(ontem.statusCode, 409);
  assert.equal(ontem.corpo.codigo, 'dia_encerrado');
  assert.equal(ontem.corpo.dia, HOJE);
  const amanha = await p.palpite({ dia: '2026-12-04', etapa: 1, acao: 'pular' });
  assert.equal(amanha.corpo.codigo, 'dia_encerrado');

  const antes = jogo({ deps: { filaPrimeiroAcorde: moduloAberto('2026-12-10') } }).pessoa();
  const sem = await antes.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(sem.statusCode, 404);
  assert.equal(sem.corpo.codigo, 'sem_desafio');
  assert.equal(sem.headers['set-cookie'], undefined);
});

test('partida encerrada: 409 partida_encerrada com o estado e a revelação', async () => {
  const j = jogo();
  const p = j.pessoa();
  await p.palpite(palpite(0, CORRETA_HOJE, { turnstile: 'tok' }));
  const r = await p.palpite(pular(1));
  assert.equal(r.statusCode, 409);
  assert.equal(r.corpo.codigo, 'partida_encerrada');
  assert.equal(r.corpo.estado.status, 'fim');
  assert.equal(r.corpo.estado.revelacao.titulo, 'Música 1B');
  assert.equal(r.corpo.estado.comunidade.total, 1);
  const contagem = j.redis.kv.get(`jogos-local:pa:c:${HOJE}`);
  assert.equal(contagem.get('1'), '1', 'a contagem não passa de 1');
});

test('opção já descartada: 400 opcao_invalida; corpo inválido: 400 corpo_invalido', async () => {
  const p = jogo().pessoa();
  await p.palpite(palpite(0, '1', { turnstile: 'tok' }));
  const dup = await p.palpite(palpite(1, '1'));
  assert.equal(dup.statusCode, 400);
  assert.equal(dup.corpo.codigo, 'opcao_invalida');
  const invalidos = [
    undefined, null, [], 'x', {},
    { etapa: 0, acao: 'pular' },
    { dia: '2026-02-30', etapa: 0, acao: 'pular' },
    { dia: HOJE, etapa: '0', acao: 'pular' },
    { dia: HOJE, etapa: 1.5, acao: 'pular' },
    { dia: HOJE, etapa: 4, acao: 'pular' },
    { dia: HOJE, etapa: -1, acao: 'pular' },
    { dia: HOJE, etapa: 0, acao: 'chutar' },
    { dia: HOJE, etapa: 0, acao: 'palpite' },
    { dia: HOJE, etapa: 0, acao: 'palpite', opcao: '5' },
    { dia: HOJE, etapa: 0, acao: 'palpite', opcao: 2 },
  ];
  for (const corpo of invalidos) {
    const r = await p.palpite(corpo);
    assert.equal(r.statusCode, 400, JSON.stringify(corpo));
    assert.equal(r.corpo.codigo, 'corpo_invalido', JSON.stringify(corpo));
  }
});

test('em pular, a opção enviada é ignorada', async () => {
  const p = jogo().pessoa();
  const r = await p.palpite({ dia: HOJE, etapa: 0, acao: 'pular', opcao: 'lixo', turnstile: 'tok' });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.corpo.partida.eliminadas, []);
});

test('duas jogadas simultâneas da mesma sessão: a gravação por compare-and-set deixa só uma passar', async () => {
  const j = jogo();
  const p = j.pessoa();
  await p.palpite(pular(0, { turnstile: 'tok' }));
  // Simula a outra aba gravando entre a leitura e o script: o eval vê o histórico já mudado.
  const original = j.redis.eval.bind(j.redis);
  let primeira = true;
  j.redis.eval = async (script, keys, args) => {
    if (primeira) {
      primeira = false;
      await original(script, keys, [args[0], `${args[0]}p`, '', '', args[4], args[5]]);
    }
    return original(script, keys, args);
  };
  const r = await p.palpite(pular(1));
  assert.equal(r.statusCode, 409);
  assert.equal(r.corpo.codigo, 'etapa_desatualizada');
  assert.deepEqual(r.corpo.estado.partida.historico, ['p', 'p']);
  assert.equal(r.corpo.estado.partida.etapa, 2);
});

test('duas pessoas: partidas separadas, contagem do dia somada, sem código de sessão na contagem', async () => {
  const j = jogo();
  const a = j.pessoa();
  const b = j.pessoa();
  await a.palpite(palpite(0, CORRETA_HOJE, { turnstile: 'tok' }));
  const rb = await b.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(rb.corpo.status, 'jogando');
  await b.palpite(pular(1));
  await b.palpite(pular(2));
  const fim = await b.palpite(pular(3));
  assert.equal(fim.corpo.comunidade.total, 2);
  assert.equal(fim.corpo.comunidade.resultados['1'].percentual, 50);
  assert.equal(fim.corpo.comunidade.resultados.x.percentual, 50);
  const contagem = [...j.redis.kv.get(`jogos-local:pa:c:${HOJE}`)];
  assert.deepEqual(contagem.sort(), [['1', '1'], ['x', '1']]);
  // GET de quem terminou traz revelação e comunidade; quem recarrega continua de onde parou.
  const get = await a.desafio();
  assert.equal(get.corpo.status, 'fim');
  assert.equal(get.corpo.comunidade.total, 2);
  assert.equal(get.corpo.revelacao.titulo, 'Música 1B');
  assert.equal(get.corpo.audio.inicio, 12.5);
});

test('GET desafio: formato, opções 1 a 4, áudio e relógio de Brasília', async () => {
  const j = jogo();
  const p = j.pessoa();
  const r = await p.desafio();
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.equal(r.corpo.status, 'jogando');
  assert.equal(r.corpo.dia, HOJE);
  assert.equal(r.corpo.numero, 1);
  assert.equal(r.corpo.agora, '2026-12-03T12:00:00.000Z');
  assert.equal(r.corpo.proximoEm, '2026-12-04T03:00:00.000Z');
  assert.equal(r.corpo.verificado, false);
  assert.deepEqual(r.corpo.opcoes.map((o) => Object.keys(o).sort()), Array(4).fill(['artista', 'id', 'titulo']));
  assert.deepEqual(r.corpo.opcoes.map((o) => o.id), ['1', '2', '3', '4']);
  assert.equal(r.corpo.opcoes[1].titulo, 'Música 1B');
  assert.deepEqual(r.corpo.audio, {
    url: URL_PREVIA(AGORA), inicio: 12.5, expiraEm: new Date((Math.floor(AGORA / 1000) + 900) * 1000).toISOString(),
  });
  assert.deepEqual(r.corpo.partida, { etapa: 0, historico: [], eliminadas: [], resultado: null });
  assert.equal(r.corpo.revelacao, null);
  assert.equal(r.corpo.comunidade, null);
});

test('o desafio vira à meia-noite de Brasília (03:00 UTC): numeração e opções do dia seguinte', async () => {
  const j = jogo();
  const p = j.pessoa();
  j.relogio.agora = Date.parse('2026-12-04T02:59:59.999Z');
  const antes = await p.desafio();
  assert.equal(antes.corpo.dia, '2026-12-03');
  assert.equal(antes.corpo.opcoes[0].titulo, 'Música 1A');
  j.relogio.agora = Date.parse('2026-12-04T03:00:00.000Z');
  const depois = await p.desafio();
  assert.equal(depois.corpo.dia, '2026-12-04');
  assert.equal(depois.corpo.numero, 2);
  assert.equal(depois.corpo.opcoes[0].titulo, 'Música 2A');
  assert.equal(depois.corpo.proximoEm, '2026-12-05T03:00:00.000Z');
  // Jogada enviada logo depois da meia-noite para o dia que acabou: 409 dia_encerrado.
  const velha = await p.palpite({ dia: '2026-12-03', etapa: 0, acao: 'pular', turnstile: 'tok' });
  assert.equal(velha.corpo.codigo, 'dia_encerrado');
  assert.equal(velha.corpo.dia, '2026-12-04');
});

test('antes do início e depois do fim: 200 sem_desafio', async () => {
  const antes = await jogo({ deps: { filaPrimeiroAcorde: moduloAberto('2026-12-10') } }).pessoa().desafio();
  assert.equal(antes.statusCode, 200);
  assert.deepEqual(antes.corpo, {
    status: 'sem_desafio', motivo: 'antes_do_inicio', dia: HOJE, agora: '2026-12-03T12:00:00.000Z',
    proximoEm: '2026-12-04T03:00:00.000Z', comecaEm: '2026-12-10',
  });
  const semData = await jogo({ deps: { filaPrimeiroAcorde: moduloAberto(null) } }).pessoa().desafio();
  assert.equal(semData.corpo.motivo, 'antes_do_inicio');
  assert.equal(semData.corpo.comecaEm, null);
  const fim = await jogo({ deps: { filaPrimeiroAcorde: moduloAberto('2026-11-20') } }).pessoa().desafio();
  assert.equal(fim.statusCode, 200);
  assert.equal(fim.corpo.motivo, 'fila_encerrada');
  assert.equal(fim.corpo.comecaEm, null);
});

// ---- Sem vazamento (item 4) ----
test('nenhuma resposta antes do fim identifica a música (GET, POST, erros 400 e 409)', async () => {
  const j = jogo();
  const a = j.pessoa();
  const b = j.pessoa('5.6.7.8');
  const antesDoFim = [];
  const reg = (r) => { antesDoFim.push(r); return r; };

  reg(await a.desafio());
  reg(await a.palpite(pular(0))); // 403
  reg(await a.palpite({ dia: HOJE, etapa: 7, acao: 'pular' })); // 400 corpo
  reg(await a.palpite({ dia: '2026-12-02', etapa: 0, acao: 'pular' })); // 409 dia
  reg(await a.palpite(palpite(0, '1', { turnstile: 'tok' }))); // errou
  reg(await a.desafio());
  reg(await a.palpite(palpite(1, '1'))); // 400 opção descartada
  reg(await a.palpite(pular(0))); // 409 etapa
  reg(await a.palpite(pular(1)));
  reg(await a.desafio());
  reg(await b.desafio());
  reg(await b.palpite(pular(0, { turnstile: 'tok' })));

  assert.ok(antesDoFim.some((r) => r.statusCode === 409 && r.corpo.estado));
  assert.ok(antesDoFim.some((r) => r.statusCode === 400));
  assert.ok(antesDoFim.every((r) => r.corpo.status !== 'fim'));
  for (const r of antesDoFim) semVazamento(r);
  for (const r of antesDoFim.filter((x) => x.corpo.opcoes)) {
    for (const o of r.corpo.opcoes) assert.deepEqual(Object.keys(o).sort(), ['artista', 'id', 'titulo']);
  }
  // A ordem das opções é a mesma para todo mundo.
  const gets = antesDoFim.filter((r) => r.corpo.opcoes).map((r) => JSON.stringify(r.corpo.opcoes));
  assert.ok(gets.length >= 4);
  assert.equal(new Set(gets).size, 1);
});

test('só depois do fim a revelação aparece', async () => {
  const p = jogo().pessoa();
  const fim = await p.palpite(palpite(0, CORRETA_HOJE, { turnstile: 'tok' }));
  assert.throws(() => semVazamento(fim), 'a revelação existe no fim');
  assert.ok(fim.corpo.revelacao);
});

// ---- Prévia (item 5) ----
test('prévia: uma chamada ao Deezer para várias requisições, só lendo a faixa certa', async () => {
  const j = jogo();
  const a = j.pessoa();
  const b = j.pessoa('9.9.9.9');
  await Promise.all([a.desafio(), b.desafio(), a.desafio(), b.desafio()]);
  await a.desafio();
  assert.equal(j.fetchFn.deezer, 1);
  assert.deepEqual(j.fetchFn.urls, [`https://api.deezer.com/track/${ID_FAIXA(1)}`]);
});

test('prévia: o Redis guarda com TTL = min(600, validade - agora - 300); a memória vazia lê do Redis', async () => {
  const j = jogo();
  await j.pessoa().desafio();
  assert.equal(j.redis.ex.get(`jogos-local:pa:previa:${ID_FAIXA(1)}`), 600, 'exp em 900 s: min(600, 600)');
  const guardado = JSON.parse(j.redis.kv.get(`jogos-local:pa:previa:${ID_FAIXA(1)}`));
  assert.deepEqual(Object.keys(guardado).sort(), ['expiraEm', 'url']);

  // Outra "instância" (memória vazia) usa o Redis e não chama o Deezer.
  _limparCachePrevias();
  const h = criarHandlerJogos({ redis: j.redis, env: ENV, filaPrimeiroAcorde: moduloAberto(), fetchFn: fetchFalso(), agora: AGORA });
  const res = resFalso();
  await h(reqFalso({ rota: 'desafio' }), res);
  assert.equal(res.corpo.audio.url, URL_PREVIA(AGORA));

  const curto = jogo({ fetchFn: fetchFalso({ preview: `https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=${Math.floor(AGORA / 1000) + 400}~acl=/` }) });
  const r = await curto.pessoa().desafio();
  assert.equal(r.corpo.audio.url.includes('exp='), true);
  assert.equal(curto.redis.ex.get(`jogos-local:pa:previa:${ID_FAIXA(1)}`), 100, 'exp em 400 s: 400 - 300');

  const quaseVencida = jogo({ fetchFn: fetchFalso({ preview: `https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=${Math.floor(AGORA / 1000) + 320}~acl=/` }) });
  const q = await quaseVencida.pessoa().desafio();
  assert.ok(q.corpo.audio);
  assert.equal(quaseVencida.redis.ex.has(`jogos-local:pa:previa:${ID_FAIXA(1)}`), false, 'menos de 30 s de TTL: não grava');

  const semToken = jogo({ fetchFn: fetchFalso({ preview: 'https://cdnt-preview.dzcdn.net/x.mp3' }) });
  const s = await semToken.pessoa().desafio();
  assert.equal(s.corpo.audio.expiraEm, new Date(AGORA + 10 * 60 * 1000).toISOString(), 'sem token: agora + 10 min');
});

test('prévia: memória só vale com 5 min ou mais para expirar; depois busca de novo', async () => {
  const j = jogo();
  const p = j.pessoa();
  await p.desafio();
  j.relogio.agora = AGORA + 9 * 60 * 1000; // faltam 6 min
  await p.desafio();
  assert.equal(j.fetchFn.deezer, 1);
  j.relogio.agora = AGORA + 11 * 60 * 1000; // faltam 4 min
  const r = await p.desafio();
  assert.equal(j.fetchFn.deezer, 2);
  assert.equal(r.corpo.audio.url, URL_PREVIA(AGORA + 11 * 60 * 1000));
});

test('prévia indisponível: audio null sem derrubar a rota; a falha fica guardada por 60 s', async () => {
  for (const preview of ['erro', '', 'https://exemplo.com/x.mp3', 'falha']) {
    const j = jogo({ fetchFn: fetchFalso({ preview }) });
    const p = j.pessoa();
    const r = await p.desafio();
    assert.equal(r.statusCode, 200, preview);
    assert.equal(r.corpo.audio, null, preview);
    assert.equal(r.corpo.status, 'jogando');
    assert.equal(r.corpo.opcoes.length, 4);
    semVazamento(r);
    await p.desafio();
    assert.equal(j.fetchFn.deezer, 1, `${preview}: a falha não é repetida em 60 s`);
    j.relogio.agora = AGORA + 61 * 1000;
    await p.desafio();
    assert.equal(j.fetchFn.deezer, 2, `${preview}: depois de 60 s tenta de novo`);
    assert.ok(logs.some((l) => l.includes('prévia indisponível')));
    assert.ok(!logs.some((l) => l.includes('dzcdn') && l.includes('prévia')), 'o log não traz a URL');
  }
});

test('prévia com validade absurda, vencida ou sem número vira falha guardada, sem lançar', async () => {
  const seg = Math.floor(AGORA / 1000);
  const casos = {
    'exp absurdo': `https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=99999999999999999999~acl=/`,
    'exp acima de 24 h': `https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=${seg + 25 * 3600}~acl=/`,
    'exp vencido': `https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=${seg - 60}~acl=/`,
    'exp com menos de 5 min': `https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=${seg + 200}~acl=/`,
    'exp sem número': `https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=~acl=/`,
  };
  for (const [nome, preview] of Object.entries(casos)) {
    const j = jogo({ fetchFn: fetchFalso({ preview }) });
    const p = j.pessoa();
    const r = await p.desafio();
    assert.equal(r.statusCode, 200, nome);
    assert.equal(r.corpo.audio, null, nome);
    await p.desafio();
    assert.equal(j.fetchFn.deezer, 1, `${nome}: a falha fica guardada por 60 s`);
    j.relogio.agora = AGORA + 61 * 1000;
    await p.desafio();
    assert.equal(j.fetchFn.deezer, 2, `${nome}: depois de 60 s tenta de novo`);
  }
});

test('prévia com readable false é recusada', async () => {
  const f = async (url) => {
    if (String(url).includes('api.deezer.com')) return { json: async () => ({ readable: false, preview: URL_PREVIA(AGORA) }) };
    return { json: async () => ({ success: true }) };
  };
  const r = await jogo({ fetchFn: f }).pessoa().desafio();
  assert.equal(r.corpo.audio, null);
});

test('o Redis falhando na prévia não derruba a rota', async () => {
  const redis = redisFalso();
  const get = redis.get.bind(redis);
  redis.get = async (k) => { if (k.includes(':pa:previa:')) throw new Error('redis fora'); return get(k); };
  const set = redis.set.bind(redis);
  redis.set = async (k, ...resto) => { if (k.includes(':pa:previa:')) throw new Error('redis fora'); return set(k, ...resto); };
  const r = await jogo({ redis }).pessoa().desafio();
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.audio.url, URL_PREVIA(AGORA));
});

test('o servidor só lê metadados do Deezer: uma chamada GET /track/{id}, sem baixar áudio', async () => {
  const j = jogo();
  await j.pessoa().desafio();
  assert.deepEqual(j.fetchFn.urls.filter((u) => !u.startsWith('https://api.deezer.com/track/')), []);
  assert.ok(!j.fetchFn.urls.some((u) => u.includes('dzcdn')));
});

// ---- Limites (item 6) ----
test('429 com Retry-After por sessão (30 em 10 min); outra sessão no mesmo IP continua', async () => {
  const j = jogo();
  const a = j.pessoa();
  const b = j.pessoa();
  await a.palpite(pular(0, { turnstile: 'tok' }));
  for (let i = 0; i < 30; i += 1) assert.equal((await a.palpite({ dia: HOJE, etapa: 9, acao: 'pular' })).statusCode, 400);
  const barrada = await a.palpite(pular(1));
  assert.equal(barrada.statusCode, 429);
  assert.equal(barrada.corpo.codigo, 'limite');
  assert.ok(Number(barrada.headers['retry-after']) >= 1);
  const outra = await b.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(outra.statusCode, 200);
  assert.equal((await b.desafio()).statusCode, 200);
});

test('429 por IP sem sessão (120 em 10 min); o GET desafio usa a ação jogos-leitura', async () => {
  const j = jogo();
  const a = j.pessoa('8.8.8.8');
  for (let i = 0; i < 120; i += 1) assert.equal((await a.palpite({ dia: HOJE, etapa: 9, acao: 'pular' })).statusCode, 400);
  const r = await a.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(r.statusCode, 429);
  assert.ok(Number(r.headers['retry-after']) >= 1);
  assert.equal((await j.pessoa('9.9.9.9').palpite(pular(0, { turnstile: 'tok' }))).statusCode, 200, 'outro IP não é afetado');
  const chaves = [...j.redis.kv.keys()].filter((k) => k.includes(':rl:'));
  assert.ok(chaves.some((k) => k.includes(':rl:jogos-palpite:')));
  await j.pessoa('9.9.9.9').desafio();
  assert.ok([...j.redis.kv.keys()].some((k) => k.includes(':rl:jogos-leitura:')));
});

// ---- Ambiente (item 6) ----
const PROD = { ...ENV, VERCEL_ENV: 'production', TURNSTILE_SECRET_KEY: 'segredo-real' };
const desafioCom = (deps) => jogo({ deps }).pessoa().desafio();

test('produção com fila cifrada, chave certa e fila final: o desafio vale (prefixo jogos)', async () => {
  const chave = gerarChave();
  const j = jogo({ deps: { env: { ...PROD, PRIMEIRO_ACORDE_CHAVE: chave }, filaPrimeiroAcorde: moduloCifrado(chave) } });
  const r = await j.pessoa().desafio();
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.status, 'jogando');
  assert.equal(r.corpo.opcoes[1].titulo, 'Música 1B');
  const jogada = await j.pessoa().palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(jogada.statusCode, 200);
  assert.ok([...j.redis.kv.keys()].some((k) => k.startsWith(`jogos:pa:p:${HOJE}:`)));
});

test('produção sem chave, com chave errada ou com rascunho: sem_desafio/indisponivel, com o motivo no log', async () => {
  const chave = gerarChave();
  logs.length = 0;
  const semChave = await desafioCom({ env: PROD, filaPrimeiroAcorde: moduloCifrado(chave) });
  assert.equal(semChave.statusCode, 200);
  assert.equal(semChave.corpo.status, 'sem_desafio');
  assert.equal(semChave.corpo.motivo, 'indisponivel');
  assert.ok(logs.some((l) => l.includes('PRIMEIRO_ACORDE_CHAVE ausente')));

  logs.length = 0;
  const errada = await desafioCom({ env: { ...PROD, PRIMEIRO_ACORDE_CHAVE: gerarChave() }, filaPrimeiroAcorde: moduloCifrado(chave) });
  assert.equal(errada.corpo.motivo, 'indisponivel');
  assert.ok(logs.some((l) => l.includes('chave errada?')));

  const invalida = await desafioCom({ env: { ...PROD, PRIMEIRO_ACORDE_CHAVE: 'curta' }, filaPrimeiroAcorde: moduloCifrado(chave) });
  assert.equal(invalida.corpo.motivo, 'indisponivel');

  logs.length = 0;
  const rascunho = await desafioCom({ env: { ...PROD, PRIMEIRO_ACORDE_CHAVE: chave }, filaPrimeiroAcorde: moduloCifrado(chave, '2026-12-03', true) });
  assert.equal(rascunho.corpo.motivo, 'indisponivel');
  assert.ok(logs.some((l) => l.includes('rascunho')));
  const rascunhoAberto = await desafioCom({ env: PROD, filaPrimeiroAcorde: moduloAberto('2026-12-03', true) });
  assert.equal(rascunhoAberto.corpo.motivo, 'indisponivel');

  const p = jogo({ deps: { env: PROD, filaPrimeiroAcorde: moduloCifrado(chave) } }).pessoa();
  const post = await p.palpite(pular(0, { turnstile: 'tok' }));
  assert.equal(post.statusCode, 404);
  assert.equal(post.corpo.codigo, 'sem_desafio');
});

test('módulo corrompido: indisponivel, sem derrubar nem vazar', async () => {
  for (const modulo of [{ versao: 2 }, { versao: 1, formato: 'aberto', inicio: null, fila: { versao: 1 } }, 'lixo', 42]) {
    const r = await desafioCom({ filaPrimeiroAcorde: modulo });
    assert.equal(r.statusCode, 200);
    assert.equal(r.corpo.motivo, 'indisponivel');
  }
});

test('fila vazia: fora de produção usa o exemplo; produção não usa', async () => {
  const dev = await desafioCom({ filaPrimeiroAcorde: null });
  assert.equal(dev.corpo.status, 'jogando');
  assert.equal(dev.corpo.numero, 1);
  assert.equal(dev.corpo.dia, HOJE);
  assert.equal(dev.corpo.opcoes[2].titulo, 'Envolver');
  semVazamento(dev, false);
  for (const env of [{ ...ENV, VERCEL_ENV: 'preview' }, { ...ENV, VERCEL_ENV: 'development' }]) {
    assert.equal((await desafioCom({ env, filaPrimeiroAcorde: null })).corpo.status, 'jogando');
  }
  const prod = await desafioCom({ env: PROD, filaPrimeiroAcorde: null });
  assert.equal(prod.corpo.status, 'sem_desafio');
  assert.equal(prod.corpo.motivo, 'indisponivel');
  const prodExemplo = await desafioCom({ env: PROD, filaPrimeiroAcorde: exemplo });
  assert.equal(prodExemplo.corpo.motivo, 'indisponivel', 'o exemplo nunca vale em produção');
});

test('fila cifrada sem chave: só a máquina do dev usa o exemplo', async () => {
  const modulo = moduloCifrado(gerarChave());
  assert.equal((await desafioCom({ filaPrimeiroAcorde: modulo })).corpo.opcoes[2].titulo, 'Envolver');
  assert.equal((await desafioCom({ env: { ...ENV, VERCEL_ENV: 'development' }, filaPrimeiroAcorde: modulo })).corpo.status, 'jogando');
  const preview = await desafioCom({ env: { ...ENV, VERCEL_ENV: 'preview' }, filaPrimeiroAcorde: modulo });
  assert.equal(preview.corpo.motivo, 'indisponivel');
});

test('sem filaPrimeiroAcorde injetada, o servidor lê fila.gerada.js (vazia: exemplo fora de produção)', async () => {
  _limparCacheFila();
  const j = jogo({ deps: { filaPrimeiroAcorde: undefined } });
  const r = await j.pessoa().desafio();
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.status, 'jogando');
  assert.equal(r.corpo.opcoes[2].titulo, 'Envolver');
  _limparCacheFila();
  const prod = await jogo({ deps: { env: PROD, filaPrimeiroAcorde: undefined } }).pessoa().desafio();
  assert.equal(prod.corpo.motivo, 'indisponivel');
  _limparCacheFila();
});

test('fila de exemplo em cache acompanha o dia atual, sem limpar o cache', () => {
  _limparCacheFila();
  const dia1 = carregarFila({}, AGORA);
  assert.equal(dia1.exemplo, true);
  assert.equal(dia1.inicio, HOJE);
  const dia2 = carregarFila({}, AGORA + 24 * 3600 * 1000);
  assert.equal(dia2.inicio, '2026-12-04', 'instância quente de ontem serve o dia de hoje');
  assert.equal(desafioDoDia(dia2, '2026-12-04').numero, 1);
  _limparCacheFila();
});

test('o Primeiro Acorde funciona com o catálogo do Disco de Ouro quebrado',async () => {
  for (const catalogo of [{ lixo: true }, null, 'x']) {
    const j = jogo({ deps: { catalogo } });
    const p = j.pessoa();
    assert.equal((await p.desafio()).statusCode, 200);
    assert.equal((await p.palpite(pular(0, { turnstile: 'tok' }))).statusCode, 200);
    // O Disco de Ouro, esse sim, continua dependendo do catálogo.
    const ddo = resFalso();
    await j.handler(reqFalso({ rota: 'rankings', query: { jogo: 'disco-de-ouro' } }), ddo);
    assert.equal(ddo.statusCode, 503);
    assert.equal(ddo.corpo.codigo, 'catalogo_indisponivel');
  }
});

// ---- Proteções herdadas ----
test('proteções: sem segredo, sem Redis, método, query, origem e Content-Type', async () => {
  const semSegredo = await desafioCom({ env: { VERCEL_ENV: 'production' } });
  assert.equal(semSegredo.statusCode, 503);
  assert.equal(semSegredo.corpo.codigo, 'indisponivel');
  const semRedis = await jogo({ redis: null }).pessoa().desafio();
  assert.equal(semRedis.statusCode, 503);

  const p = jogo().pessoa();
  assert.equal((await p.chamar({ method: 'POST', rota: 'desafio', body: {} })).statusCode, 405);
  assert.equal((await p.chamar({ rota: 'palpite' })).statusCode, 405);
  assert.equal((await p.chamar({ rota: 'desafio', query: { x: '1' } })).corpo.codigo, 'parametro_invalido');
  assert.equal((await p.chamar({ rota: 'outra' })).statusCode, 404);
  assert.equal((await p.chamar({ method: 'POST', rota: 'palpite', body: pular(0), headers: { 'content-type': 'text/plain' } })).statusCode, 415);
  assert.equal((await p.chamar({ method: 'POST', rota: 'palpite', body: pular(0), headers: { origin: 'https://outro.site' } })).statusCode, 403);
  assert.equal((await p.chamar({ rota: 'desafio', query: { jogo: 'nada' } })).corpo.codigo, 'jogo_invalido');
  // O ?rota= que a Vercel acrescenta não vira parâmetro desconhecido.
  const j = jogo();
  const res = resFalso();
  await j.handler({ method: 'GET', url: '/api/jogos/desafio?jogo=primeiro-acorde&rota=desafio', query: { jogo: 'primeiro-acorde', rota: 'desafio' }, headers: { host: 'site.test', 'x-forwarded-for': '1.2.3.4' } }, res);
  assert.equal(res.statusCode, 200);
});

// ---- Fila (unidade) ----
test('prepararFila e desafioDoDia: numeração, antes do início e fim da fila', () => {
  const dados = prepararFila(moduloAberto('2026-12-03'), ENV, AGORA);
  assert.equal(dados.exemplo, false);
  assert.equal(desafioDoDia(dados, '2026-12-03').numero, 1);
  assert.equal(desafioDoDia(dados, '2026-12-06').numero, 4);
  assert.deepEqual(desafioDoDia(dados, '2026-12-07'), { tipo: 'sem_desafio', motivo: 'fila_encerrada', comecaEm: null });
  assert.deepEqual(desafioDoDia(dados, '2026-12-02'), { tipo: 'sem_desafio', motivo: 'antes_do_inicio', comecaEm: '2026-12-03' });
  assert.deepEqual(desafioDoDia(null, HOJE), { tipo: 'sem_desafio', motivo: 'indisponivel', comecaEm: null });
  const ex = prepararFila(null, ENV, AGORA);
  assert.equal(ex.exemplo, true);
  assert.equal(ex.inicio, HOJE);
});
