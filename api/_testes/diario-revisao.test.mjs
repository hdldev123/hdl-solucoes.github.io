// Achados da revisão de código e de segurança do servidor dos jogos diários (docs/jogos/diario/PLANO.md).
// URL canônica dos GET públicos, limitador em memória, Turnstile depois do limite por IP e um limitador para todos os jogos.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { _limparCacheMotor } from '../_lib/jogos/diario/motor.js';
import { _limparCacheConteudo } from '../_lib/jogos/diario/conteudo.js';
import { criarHandlerJogos, _limparLimitadoresDiarios } from '../_lib/jogos/rotas.js';
import {
  AGORA, HOJE, ENV, JOGO_GERADO, ALVO_GERADO,
  redisContador, turnstileFalso, chamar, montar, capturarErros,
} from './apoio-diario.mjs';

let erros;
beforeEach(() => { _limparCacheMotor(); _limparCacheConteudo(); _limparLimitadoresDiarios(); erros = capturarErros(); });
afterEach(() => erros.restaurar());

const JOGADAS_CERTAS = [{ n: ALVO_GERADO }];

/** Chama o handler com a URL crua escolhida pelo teste. */
function crua(handler, url, { ip = '1.2.3.4' } = {}) {
  const res = { headers: {}, statusCode: 200, corpo: null };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (s) => { res.corpo = s ? JSON.parse(s) : null; };
  return handler({ method: 'GET', url, headers: { host: 'site.test', 'x-forwarded-for': ip } }, res).then(() => res);
}

// ---- URL canônica ----
test('GET desafio e comunidade: só a URL canônica passa (com ou sem o rota da Vercel)', async () => {
  const { handler } = montar();
  for (const rota of ['desafio', 'comunidade']) {
    const base = `/api/jogos/${rota}`;
    const q = `jogo=jogo-falso&dia=${HOJE}`;
    assert.equal((await crua(handler, `${base}?${q}`)).statusCode, 200, rota);
    assert.equal((await crua(handler, `${base}?${q}&rota=${rota}`)).statusCode, 200, `${rota} com rota no fim`);
    assert.equal((await crua(handler, `${base}?rota=${rota}&${q}`)).statusCode, 200, `${rota} com rota no começo`);
    assert.equal((await crua(handler, `${base}?jogo=jogo-falso&rota=${rota}&dia=${HOJE}`)).statusCode, 200, `${rota} com rota no meio`);
    const ruins = [
      `${base}?dia=${HOJE}&jogo=jogo-falso`, // ordem trocada
      `${base}?${q}&jogo=jogo-falso`, // chave repetida
      `${base}?${q}&dia=${HOJE}`,
      `${base}?${q}&x=1`, // chave extra
      `${base}?${q}&`, // & sobrando
      `${base}?jogo=jogo%2Dfalso&dia=${HOJE}`, // com %
      `${base}?jogo=jogo-falso&dia=2026-12-%30%35`,
      `${base}/?${q}`, // barra no fim
      `${base}?jogo=jogo-falso&dia=${HOJE}#a`,
      `${base}?${q}&rota=outra`,
      `${base}?${q}&rota=${rota}&rota=${rota}`,
      `${base}?${q}&rota=${rota}x`,
      `${base}?${q}&ROTA=${rota}`,
      `${base}?jogo=jogo-falso&dia=${HOJE.replace(/-/g, '%2D')}`,
    ];
    for (const url of ruins) {
      const res = await crua(handler, url);
      assert.equal(res.statusCode, 400, url);
      assert.equal(res.corpo.codigo, 'parametro_invalido', url);
      assert.equal(res.headers['cache-control'], 'no-store', url);
    }
  }
});

test('a URL canônica só vale para os GET públicos dos diários: o resultado (POST) segue como antes', async () => {
  const { handler } = montar();
  const res = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' } });
  assert.equal(res.statusCode, 200);
});

// ---- limitador do GET comunidade ----
test('GET comunidade tem limite por IP em memória e a recusa custa 0 comandos', async () => {
  const redis = redisContador();
  const { handler } = montar({ redis });
  const url = `/api/jogos/comunidade?jogo=jogo-falso&dia=${HOJE}`;
  const ip = '5.5.5.5'; // o limitador vive na instância: cada teste usa o seu IP
  for (let i = 0; i < 120; i += 1) assert.equal((await crua(handler, url, { ip })).statusCode, 200, `pedido ${i + 1}`);
  const comandos = redis.comandos;
  const barrado = await crua(handler, url, { ip });
  assert.equal(barrado.statusCode, 429);
  assert.equal(barrado.corpo.codigo, 'limite');
  assert.equal(barrado.headers['cache-control'], 'no-store');
  assert.ok(Number(barrado.headers['retry-after']) >= 1);
  assert.equal(redis.comandos, comandos);
  // Outro IP não é afetado.
  assert.equal((await crua(handler, url, { ip: '9.9.9.9' })).statusCode, 200);
});

// ---- Turnstile depois do limite por IP ----
test('sem sessão, o limite por IP vale antes do Turnstile: estourado, o siteverify não é chamado', async () => {
  const turnstile = turnstileFalso(false);
  const redis = redisContador();
  const { handler } = montar({ redis, turnstile });
  const pedir = () => chamar(handler, { method: 'POST', rota: 'resultado', ip: '6.6.6.6', body: { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' } });
  for (let i = 0; i < 600; i += 1) assert.equal((await pedir()).statusCode, 403, `pedido ${i + 1}`);
  assert.equal(turnstile.chamadas, 600);
  const barrado = await pedir();
  assert.equal(barrado.statusCode, 429);
  assert.equal(barrado.corpo.codigo, 'limite');
  assert.equal(turnstile.chamadas, 600, 'o 601º pedido nem chega ao Turnstile');
  assert.equal(redis.comandos, 0);
});

// ---- um limitador para todos os jogos ----
test('os jogos dividem o mesmo limitador em memória (o IP conta em todos)', async () => {
  const turnstile = turnstileFalso(false);
  const jogo = (slug) => ({ ...JOGO_GERADO, slug, sigla: 'jf' });
  const handler = criarHandlerJogos({
    redis: redisContador(), env: ENV, agora: AGORA, fetchFn: turnstile.fetchFn,
    diario: { jogos: { 'jogo-a': jogo('jogo-a'), 'jogo-b': jogo('jogo-b') }, estreia: null },
  });
  const pedir = (slug) => chamar(handler, { method: 'POST', rota: 'resultado', jogo: slug, ip: '7.7.7.7', body: { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' } });
  for (let i = 0; i < 300; i += 1) { await pedir('jogo-a'); await pedir('jogo-b'); }
  assert.equal(turnstile.chamadas, 600);
  assert.equal((await pedir('jogo-a')).statusCode, 429);
  assert.equal((await pedir('jogo-b')).statusCode, 429);
  assert.equal(turnstile.chamadas, 600);
});

// ---- POST sem sessão e sem token: o aparelho tenta primeiro assim e só abre o Turnstile depois deste 403 ----
test('POST resultado sem sessão e sem token responde 403 verificacao_necessaria, sem Redis nem siteverify', async () => {
  const turnstile = turnstileFalso();
  const redis = redisContador();
  const { handler } = montar({ redis, turnstile });
  const res = await chamar(handler, { method: 'POST', rota: 'resultado', ip: '8.8.8.8', body: { dia: HOJE, jogadas: JOGADAS_CERTAS } });
  assert.equal(res.statusCode, 403);
  assert.equal(res.corpo.codigo, 'verificacao_necessaria');
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.headers['set-cookie'], undefined);
  assert.equal(redis.comandos, 0);
  assert.equal(turnstile.chamadas, 0);
  // Partida inválida vem antes: 400, sem pedir verificação.
  const ruim = await chamar(handler, { method: 'POST', rota: 'resultado', ip: '8.8.8.8', body: { dia: HOJE, jogadas: [{ n: 99 }] } });
  assert.equal(ruim.statusCode, 400);
  // Com sessão válida e sem token segue normal.
  const comToken = await chamar(handler, { method: 'POST', rota: 'resultado', ip: '8.8.8.8', body: { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' } });
  const cookie = String(comToken.headers['set-cookie']).split(';')[0];
  const dia = await chamar(handler, { method: 'POST', rota: 'resultado', ip: '8.8.8.8', cookie, body: { dia: HOJE, jogadas: JOGADAS_CERTAS } });
  assert.equal(dia.statusCode, 200);
});
