// Resultado, comunidade, cache e limitador dos jogos diários (docs/jogos/diario/PLANO.md, T3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { registrarResultado, chavesDiarias, SCRIPT_RESULTADO_DIARIO } from '../_lib/jogos/diario/resultado.js';
import { lerDistribuicao, normalizarComunidade, montarRespostaComunidade } from '../_lib/jogos/diario/comunidade.js';
import { cacheAteAVirada, cacheComunidade, semCache } from '../_lib/jogos/diario/cache.js';
import { criarLimitadorEmMemoria, LIMITE_RESULTADO } from '../_lib/jogos/diario/limite-memoria.js';
import { CACHE_COMUNIDADE_S, VALIDADE_MARCA_S } from '../../src/jogos/diario/contrato.js';
import { proximaVirada } from '../../src/jogos/diario/dia.js';

/** Redis falso que reproduz o script e conta comandos como o Upstash cobra (EVAL = 1 + 1 por redis.call). */
function criarRedisFalso() {
  const textos = new Map();
  const hashes = new Map();
  const r = {
    comandos: 0,
    ttls: new Map(),
    textos,
    hashes,
    async eval(script, keys, args) {
      assert.equal(script, SCRIPT_RESULTADO_DIARIO);
      r.comandos += 1; // o EVAL
      r.comandos += 1; // SET NX EX
      if (textos.has(keys[0])) return 0;
      textos.set(keys[0], args[0]);
      r.ttls.set(keys[0], Number(args[1]));
      r.comandos += 1; // HINCRBY
      const h = hashes.get(keys[1]) ?? {};
      h[args[0]] = (Number(h[args[0]]) || 0) + 1;
      hashes.set(keys[1], h);
      return 1;
    },
    async hgetall(chave) {
      r.comandos += 1;
      const h = hashes.get(chave);
      return h ? Object.fromEntries(Object.entries(h).map(([k, v]) => [k, String(v)])) : null;
    },
  };
  return r;
}

const dados = { prefixo: 'jogos', sigla: 'pn', dia: '2026-12-05', sid: 'abc', codigo: 'v' };

test('resultado novo custa 3 comandos e soma 1 na distribuição', async () => {
  const redis = criarRedisFalso();
  assert.equal(await registrarResultado(redis, dados), true);
  assert.equal(redis.comandos, 3);
  const k = chavesDiarias('jogos', 'pn');
  assert.deepEqual(redis.hashes.get(k.distribuicao('2026-12-05')), { v: 1 });
  assert.equal(redis.ttls.get(k.marca('2026-12-05', 'abc')), VALIDADE_MARCA_S);
});

test('resultado repetido custa 2 comandos e não soma', async () => {
  const redis = criarRedisFalso();
  await registrarResultado(redis, dados);
  redis.comandos = 0;
  assert.equal(await registrarResultado(redis, { ...dados, codigo: 'd' }), false);
  assert.equal(redis.comandos, 2);
  assert.deepEqual(redis.hashes.get('jogos:pn:c:2026-12-05'), { v: 1 });
});

test('sessões diferentes e dias diferentes contam à parte; chaves usam prefixo e sigla', async () => {
  const redis = criarRedisFalso();
  await registrarResultado(redis, dados);
  await registrarResultado(redis, { ...dados, sid: 'outra' });
  await registrarResultado(redis, { ...dados, dia: '2026-12-06' });
  assert.deepEqual(redis.hashes.get('jogos:pn:c:2026-12-05'), { v: 2 });
  assert.deepEqual(redis.hashes.get('jogos:pn:c:2026-12-06'), { v: 1 });
  assert.ok(redis.textos.has('jogos:pn:r:2026-12-05:abc'));
});

test('comunidade: leitura custa 1 comando e normaliza categorias (textos numéricos e códigos desconhecidos)', async () => {
  const redis = criarRedisFalso();
  await registrarResultado(redis, dados);
  await registrarResultado(redis, { ...dados, sid: 'b' });
  await registrarResultado(redis, { ...dados, sid: 'c', codigo: 'd' });
  redis.comandos = 0;
  const hash = await lerDistribuicao(redis, { prefixo: 'jogos', sigla: 'pn', dia: '2026-12-05' });
  assert.equal(redis.comandos, 1);
  const c = normalizarComunidade({ ...hash, lixo: '9' }, { tipo: 'categorias', codigos: ['v', 'd', 'x'] });
  assert.deepEqual(c, { tipo: 'categorias', total: 3, codigos: ['v', 'd', 'x'], pessoas: [2, 1, 0] });
});

test('comunidade: dia sem ninguém e faixas', async () => {
  const redis = criarRedisFalso();
  assert.deepEqual(await lerDistribuicao(redis, { prefixo: 'jogos', sigla: 'pn', dia: '2026-12-05' }), {});
  const c = normalizarComunidade({ 0: '1', 2: 4, 9: 7, 1: '-3' }, { tipo: 'faixas', limites: [10, 20], melhorMenor: true });
  assert.deepEqual(c, { tipo: 'faixas', total: 5, limites: [10, 20], melhorMenor: true, pessoas: [1, 0, 4] });
  const resp = montarRespostaComunidade({
    jogo: 'coroas', dia: '2026-12-05', agora: Date.UTC(2026, 11, 5, 12), hash: null,
    def: { tipo: 'categorias', codigos: ['a'] },
  });
  assert.equal(resp.atualizadoEm, '2026-12-05T12:00:00.000Z');
  assert.deepEqual(resp.comunidade.pessoas, [0]);
});

test('cache até a virada vence antes da meia-noite de Brasília em todos os instantes testados', () => {
  const virada = Date.UTC(2026, 11, 6, 3, 0, 0);
  const instantes = [
    virada - 86_400_000 + 100, virada - 86_400_000, virada - 3_600_000, virada - 61_000, virada - 5_000,
    virada - 2_000, virada - 1_999, virada - 1_500, virada - 1_001, virada - 1_000, virada - 999, virada - 600,
    virada - 1, virada, virada + 100,
  ];
  for (const t of instantes) {
    const cc = cacheAteAVirada(t)['Cache-Control'];
    const m = /s-maxage=(\d+)/.exec(cc);
    if (m) {
      assert.ok(t + Number(m[1]) * 1000 < proximaVirada(t), `vence antes da virada em ${t}`);
      assert.ok(Number(m[1]) >= 1);
      assert.match(cc, /^public, max-age=0, s-maxage=\d+$/);
    } else assert.equal(cc, 'no-store');
    assert.doesNotMatch(cc, /stale-while-revalidate/);
  }
});

test('cache: 23:59:59.4 e menos de 2 segundos para a virada viram no-store; 00:00:00.1 vale o dia novo', () => {
  const virada = Date.UTC(2026, 11, 6, 3, 0, 0);
  assert.equal(cacheAteAVirada(Date.UTC(2026, 11, 6, 2, 59, 59, 400))['Cache-Control'], 'no-store'); // 23:59:59.4 em Brasília
  assert.equal(cacheAteAVirada(virada - 1_999)['Cache-Control'], 'no-store'); // 1,999 s: inteiros 1, menos 1 = 0
  assert.equal(cacheAteAVirada(virada - 2_000)['Cache-Control'], 'public, max-age=0, s-maxage=1');
  assert.equal(cacheAteAVirada(virada)['Cache-Control'], 'public, max-age=0, s-maxage=86399'); // 00:00:00.0 do dia novo
  assert.equal(cacheAteAVirada(virada + 100)['Cache-Control'], 'public, max-age=0, s-maxage=86398'); // 00:00:00.1
});

test('cabeçalhos fixos: sem cache e comunidade', () => {
  assert.deepEqual(semCache(), { 'Cache-Control': 'no-store' });
  assert.equal(cacheComunidade()['Cache-Control'], `public, max-age=0, s-maxage=${CACHE_COMUNIDADE_S}`);
  assert.equal(CACHE_COMUNIDADE_S, 300);
});

test('limitador: estoura, devolve retryAfter, não conta quando recusa e libera depois da janela', () => {
  let agora = 1_000_000;
  const lim = criarLimitadorEmMemoria({ porSessao: { janela: 10, max: 2 }, porIp: { janela: 10, max: 5 } }, () => agora);
  assert.deepEqual(lim.verificar({ porSessao: 's1', porIp: 'ip' }), { ok: true });
  agora += 3000;
  assert.deepEqual(lim.verificar({ porSessao: 's1', porIp: 'ip' }), { ok: true });
  agora += 1000;
  assert.deepEqual(lim.verificar({ porSessao: 's1', porIp: 'ip' }), { ok: false, retryAfter: 6 });
  // a recusa não gastou o IP: outras sessões ainda passam até o teto do IP (2 usados + 3)
  for (let i = 0; i < 3; i++) assert.equal(lim.verificar({ porSessao: `x${i}`, porIp: 'ip' }).ok, true);
  assert.equal(lim.verificar({ porSessao: 'y', porIp: 'ip' }).ok, false);
  agora += 7000;
  assert.equal(lim.verificar({ porSessao: 's1', porIp: 'ip' }).ok, true);
});

test('limitador: poda as entradas vencidas e regra sem identificador não vale', () => {
  let agora = 0;
  const lim = criarLimitadorEmMemoria({ porSessao: { janela: 10, max: 1 } }, () => agora);
  for (let i = 0; i < 100; i++) lim.verificar({ porSessao: `s${i}` });
  assert.equal(lim.tamanho(), 100);
  assert.equal(lim.verificar({}).ok, true);
  assert.equal(lim.tamanho(), 100);
  agora += 61_000;
  lim.verificar({ porSessao: 'nova' });
  assert.equal(lim.tamanho(), 1);
});

test('limitador: teto de entradas', () => {
  let agora = 0;
  const lim = criarLimitadorEmMemoria({ porSessao: { janela: 600, max: 1 } }, () => agora);
  for (let i = 0; i < 6000; i++) {
    agora += 1;
    lim.verificar({ porSessao: `s${i}` });
  }
  agora += 1000;
  lim.verificar({ porSessao: 'fim' });
  assert.ok(lim.tamanho() <= 5001);
});

test('LIMITE_RESULTADO segue a seção 4.7', () => {
  assert.deepEqual(LIMITE_RESULTADO.porSessao, { janela: 600, max: 20 });
  assert.deepEqual(LIMITE_RESULTADO.porIp, { janela: 600, max: 600 });
});
