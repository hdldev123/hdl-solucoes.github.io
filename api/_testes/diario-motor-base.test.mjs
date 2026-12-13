// Testes mínimos do motor dos jogos diários com um jogo falso (docs/jogos/diario/PLANO.md, T7).
// Os de integração completos (orçamento, bordas de cache, pausa) são da T8 (diario-motor.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { DEFINICOES_DIARIAS } from '../_lib/jogos/diario/registro.js';
import { SLUGS_DIARIOS } from '../../src/jogos/diario/contrato.js';
import { SCRIPT_RESULTADO_DIARIO } from '../_lib/jogos/diario/resultado.js';

const AGORA = Date.parse('2026-12-05T15:00:00Z'); // 12:00 em Brasília
const HOJE = '2026-12-05';
// VERCEL_ENV ausente vale produção (falha fechada); o jogo falso precisa do modo de ensaio da máquina do dev.
const ENV = { JOGOS_SEGREDO_SESSAO: 'segredo-teste', CADERNO_SALT: 'sal', VERCEL_ENV: 'development' };

const FALSO = {
  slug: 'jogo-falso',
  sigla: 'jf',
  regras: {
    versao: 1,
    maxJogadas: 3,
    estadoInicial: () => ({ erros: 0 }),
    lerJogada: (b) => (b === 'a' || b === 'b' ? { l: b } : null),
    aplicar: (estado, j) => {
      if (j.l === 'b') return { ok: true, estado, fim: { codigo: 'v' }, ultimaAcao: 'b' };
      const erros = estado.erros + 1;
      return { ok: true, estado: { erros }, fim: erros >= 2 ? { codigo: 'd' } : null, ultimaAcao: 'a' };
    },
  },
  conteudo: { tipo: 'gerado', versoes: [{ desde: null, gerar: (_s, { numero }) => ({ palavra: 'segredo', numero }) }] },
  paraOAparelho: (d) => ({ palavra: d.palavra }),
  comunidade: { tipo: 'categorias', codigos: ['v', 'd'] },
};

function redisFalso() {
  const r = { comandos: 0, marcas: new Set(), hash: {} };
  r.eval = async (script, keys, args) => {
    assert.equal(script, SCRIPT_RESULTADO_DIARIO);
    r.comandos += 2;
    if (r.marcas.has(keys[0])) return 0;
    r.marcas.add(keys[0]);
    r.comandos += 1;
    r.hash[args[0]] = (r.hash[args[0]] ?? 0) + 1;
    return 1;
  };
  r.hgetall = async () => {
    r.comandos += 1;
    return { ...r.hash };
  };
  return r;
}

function chamar(handler, { method = 'GET', rota, query = {}, body, cookie, jogo = 'jogo-falso' }) {
  const qs = new URLSearchParams({ jogo, ...query }).toString();
  const headers = { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) };
  if (cookie) headers.cookie = cookie;
  const res = { headers: {}, statusCode: 200, corpo: null };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (s) => { res.corpo = s ? JSON.parse(s) : null; };
  return handler({ method, url: `/api/jogos/${rota}?${qs}`, body, headers }, res).then(() => res);
}

function montar(extra = {}) {
  const redis = extra.redis === undefined ? redisFalso() : extra.redis;
  const handler = criarHandlerJogos({
    redis, env: ENV, agora: AGORA, fetchFn: async () => ({ json: async () => ({ success: true }) }),
    diario: { jogos: { 'jogo-falso': FALSO }, estreia: null }, ...extra.deps,
  });
  return { redis, handler };
}

test('as vagas ainda vazias respondem 400 jogo_invalido (vale com qualquer número de jogos prontos)', async () => {
  const handler = criarHandlerJogos({ redis: redisFalso(), env: ENV, agora: AGORA });
  for (const slug of SLUGS_DIARIOS.filter((s) => DEFINICOES_DIARIAS[s] == null)) {
    const res = await chamar(handler, { rota: 'desafio', jogo: slug, query: { dia: HOJE } });
    assert.equal(res.statusCode, 400);
    assert.equal(res.corpo.codigo, 'jogo_invalido');
  }
});

test('validarDefinicao aceita o jogo falso e recusa formas erradas', () => {
  assert.deepEqual(validarDefinicao(FALSO), { ok: true, erros: [] });
  assert.equal(validarDefinicao(null).ok, false);
  assert.equal(validarDefinicao({ ...FALSO, comunidade: { tipo: 'faixas', limites: [5, 3], melhorMenor: true } }).ok, false);
  assert.equal(validarDefinicao({ ...FALSO, conteudo: { tipo: 'gerado', versoes: [] } }).ok, false);
  const gerado = { tipo: 'gerado', versoes: [{ desde: null, gerar: () => ({}) }] };
  for (const inicio of [undefined, null, '2026-12-20']) assert.equal(validarDefinicao({ ...FALSO, conteudo: { ...gerado, inicio } }).ok, true);
  for (const inicio of ['2026-02-30', 'amanhã', 20261220]) assert.equal(validarDefinicao({ ...FALSO, conteudo: { ...gerado, inicio } }).ok, false);
});

test('GET desafio: sem Redis, com cache até a virada e sem Set-Cookie', async () => {
  const { handler } = montar({ redis: null });
  const res = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.status, 'ativo');
  assert.deepEqual(res.corpo.conteudo, { palavra: 'segredo' });
  assert.match(res.headers['cache-control'], /^public, max-age=0, s-maxage=\d+$/);
  assert.equal(res.headers['set-cookie'], undefined);
});

test('GET desafio: amanhã, anteontem e dia inválido não têm cache', async () => {
  const { handler } = montar();
  for (const dia of ['2026-12-06', '2026-12-04', '2026-12-03']) {
    const res = await chamar(handler, { rota: 'desafio', query: { dia } });
    assert.equal(res.statusCode, 409);
    assert.equal(res.corpo.codigo, 'dia_diferente');
    assert.equal(res.corpo.dia, HOJE);
    assert.equal(res.headers['cache-control'], 'no-store');
  }
  const ruim = await chamar(handler, { rota: 'desafio', query: { dia: '2026-13-40' } });
  assert.equal(ruim.statusCode, 400);
  assert.equal(ruim.corpo.codigo, 'parametro_invalido');
  const extra = await chamar(handler, { rota: 'desafio', query: { dia: HOJE, x: '1' } });
  assert.equal(extra.statusCode, 400);
});

test('POST resultado inválido custa 0 comandos e não gasta o Turnstile', async () => {
  let chamadasTurnstile = 0;
  const { handler, redis } = montar({ deps: { fetchFn: async () => { chamadasTurnstile += 1; return { json: async () => ({ success: true }) }; } } });
  for (const jogadas of [['z'], ['a'], ['a', 'a', 'a']]) {
    const res = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas, turnstile: 't' } });
    assert.equal(res.statusCode, 400);
    assert.equal(res.corpo.codigo, 'resultado_invalido');
  }
  const semCorpo = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE } });
  assert.equal(semCorpo.corpo.codigo, 'corpo_invalido');
  assert.equal(redis.comandos, 0);
  assert.equal(chamadasTurnstile, 0);
});

test('POST resultado: Turnstile na primeira vez, depois a sessão; repetido não soma; ontem vale e anteontem não', async () => {
  const { handler, redis } = montar();
  const corpo = { dia: HOJE, jogadas: ['a', 'b'] };
  const sem = await chamar(handler, { method: 'POST', rota: 'resultado', body: corpo });
  assert.equal(sem.statusCode, 403);
  assert.equal(sem.corpo.codigo, 'verificacao_necessaria');

  const ok = await chamar(handler, { method: 'POST', rota: 'resultado', body: { ...corpo, turnstile: 't' } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.registrado, true);
  assert.equal(ok.corpo.codigo, 'v');
  assert.equal(ok.headers['cache-control'], 'no-store');
  const cookie = ok.headers['set-cookie'].split(';')[0];
  assert.equal(redis.comandos, 3);

  const repetido = await chamar(handler, { method: 'POST', rota: 'resultado', body: corpo, cookie });
  assert.equal(repetido.statusCode, 200);
  assert.equal(repetido.corpo.registrado, false);
  assert.equal(redis.comandos, 3, 'o repetido na mesma instância responde pela memória, sem chamar o Redis');
  assert.deepEqual(redis.hash, { v: 1 });

  const ontem = await chamar(handler, { method: 'POST', rota: 'resultado', body: { ...corpo, dia: '2026-12-04' }, cookie });
  assert.equal(ontem.statusCode, 200);
  const anteontem = await chamar(handler, { method: 'POST', rota: 'resultado', body: { ...corpo, dia: '2026-12-03' }, cookie });
  assert.equal(anteontem.statusCode, 409);
  assert.equal(anteontem.headers['cache-control'], 'no-store');
});

test('POST resultado: corpo que não é JSON de objeto dá corpo_invalido e corpo grande dá 413', async () => {
  const { handler } = montar();
  const lixo = await chamar(handler, { method: 'POST', rota: 'resultado', body: '[1]' });
  assert.equal(lixo.statusCode, 400);
  assert.equal(lixo.corpo.codigo, 'corpo_invalido');
  const grande = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: ['a'.repeat(17 * 1024)] } });
  assert.equal(grande.statusCode, 413);
});

test('GET comunidade: 1 comando, cache de 300 s, sem Set-Cookie; amanhã recusado', async () => {
  const { handler, redis } = montar();
  const res = await chamar(handler, { rota: 'comunidade', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'public, max-age=0, s-maxage=300');
  assert.equal(res.headers['set-cookie'], undefined);
  assert.equal(redis.comandos, 1);
  assert.deepEqual(res.corpo.comunidade.codigos, ['v', 'd']);
  const amanha = await chamar(handler, { rota: 'comunidade', query: { dia: '2026-12-06' } });
  assert.equal(amanha.statusCode, 409);
  assert.equal(amanha.headers['cache-control'], 'no-store');
});

test('JOGOS_PAUSADOS: desafio sem desafio e resultado 503', async () => {
  const { handler } = montar({ deps: { env: { ...ENV, JOGOS_PAUSADOS: 'jogo-falso' } } });
  const d = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(d.corpo.status, 'sem_desafio');
  assert.equal(d.corpo.motivo, 'pausado');
  const r = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: ['b'], turnstile: 't' } });
  assert.equal(r.statusCode, 503);
});
