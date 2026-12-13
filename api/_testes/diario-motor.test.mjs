// Integração do motor dos jogos diários pelo handler real (docs/jogos/diario/PLANO.md, T8): orçamento de comandos
// do Redis, bordas de cache, resultado refeito no servidor, Turnstile, pausa e modo de ensaio.
// Complementa diario-motor-base.test.mjs (que cobre o caminho feliz com um jogo falso). Só dados fictícios.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { _limparCacheMotor } from '../_lib/jogos/diario/motor.js';
import { _limparCacheConteudo } from '../_lib/jogos/diario/conteudo.js';
import { gerarChave } from '../_lib/jogos/diario/cifra.js';
import { diasEntre, proximaVirada } from '../../src/jogos/diario/dia.js';
import { META_COMANDOS_POR_PARTIDA } from '../../src/jogos/diario/contrato.js';
import {
  AGORA, HOJE, ONTEM, ANTEONTEM, AMANHA, SLUG, ENV, ENV_PRODUCAO, MARCA_REAL, MARCA_EXEMPLO,
  ALVO_GERADO, ALVOS_EXEMPLO, JOGO_GERADO, criarJogoFila, moduloReal,
  redisContador, turnstileFalso, chamar, montar, cookieDe, capturarErros,
} from './apoio-diario.mjs';

let erros;
beforeEach(() => {
  _limparCacheMotor();
  _limparCacheConteudo();
  erros = capturarErros();
});
afterEach(() => erros.restaurar());

const JOGADAS_CERTAS = [{ n: ALVO_GERADO }]; // acerta de primeira: código '1'
const resultado = (handler, corpo, cookie) => chamar(handler, { method: 'POST', rota: 'resultado', body: corpo, cookie });

// ---- orçamento de comandos (D-18) ----
test('GET desafio custa 0 comandos e funciona até com o Redis fora do ar', async () => {
  const contador = redisContador();
  const { handler } = montar({ redis: contador });
  const res = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.status, 'ativo');
  assert.equal(contador.comandos, 0);

  // Mesmo que qualquer acesso ao Redis lance erro, o desafio responde: ele nem abre o Redis.
  const quebrado = montar({ redis: redisContador({ lancaTudo: true }) });
  const ok = await chamar(quebrado.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.status, 'ativo');
});

test('partida completa (desafio, resultado com Turnstile, comunidade sem cache) custa no máximo 4 comandos', async () => {
  const { handler, redis, turnstile } = montar();
  const desafio = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(desafio.statusCode, 200);
  assert.equal(redis.comandos, 0);

  const enviado = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  assert.equal(enviado.statusCode, 200);
  assert.equal(enviado.corpo.registrado, true);
  assert.equal(redis.comandos, 3, 'EVAL + SET + HINCRBY');

  const comunidade = await chamar(handler, { rota: 'comunidade', query: { dia: HOJE } });
  assert.equal(comunidade.statusCode, 200);
  assert.equal(redis.comandos, 4);
  assert.ok(redis.comandos <= META_COMANDOS_POR_PARTIDA);
  assert.equal(turnstile.chamadas, 1);
  assert.equal(META_COMANDOS_POR_PARTIDA, 4);
});

test('o envio repetido na mesma instância custa 0 comandos; em outra instância custa 2', async () => {
  const { handler, redis, turnstile } = montar();
  const primeiro = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  const cookie = cookieDe(primeiro);
  assert.equal(redis.comandos, 3);
  const antes = redis.comandos;
  // Mesma instância: a memória já sabe do par sessão/jogo/dia e nem chama o Redis.
  const repetido = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS }, cookie);
  assert.equal(repetido.statusCode, 200);
  assert.equal(repetido.corpo.registrado, false);
  assert.equal(redis.comandos - antes, 0);
  // Outra instância (memória vazia) e o mesmo Redis: o script devolve 0 e custa 2 comandos (EVAL + SET).
  const outra = montar({ redis });
  const naOutra = await resultado(outra.handler, { dia: HOJE, jogadas: JOGADAS_CERTAS }, cookie);
  assert.equal(naOutra.corpo.registrado, false);
  assert.equal(redis.comandos - antes, 2);
  assert.equal(turnstile.chamadas, 1);
  // Erros de validação, de verificação e de limite nunca chegam ao Redis.
  const semSessao = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS });
  assert.equal(semSessao.corpo.codigo, 'verificacao_necessaria');
  assert.equal(redis.comandos - antes, 2);
});

test('a marca no Redis guarda só "1", não o código do resultado', async () => {
  const { handler, redis } = montar();
  await resultado(handler, { dia: HOJE, jogadas: [{ n: 1 }, { n: ALVO_GERADO }], turnstile: 't' });
  const [valor] = [...redis.marcas.values()];
  assert.equal(valor, '1');
  assert.equal(Object.keys(redis.hash).length, 1);
});

test('as chaves do Redis seguem o plano: marca por sessão e dia, distribuição por dia e sem jogadas gravadas', async () => {
  const { handler, redis } = montar();
  await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  const [chamada] = redis.chamadas;
  assert.match(chamada.keys[0], new RegExp(`^jogos-development:jf:r:${HOJE}:[^:]+$`));
  assert.equal(chamada.keys[1], `jogos-development:jf:c:${HOJE}`);
  assert.deepEqual(chamada.args, ['1', String(2 * 24 * 60 * 60)]);
  assert.equal(JSON.stringify(redis.chamadas).includes('"n"'), false, 'as jogadas nunca vão para o Redis');
});

// ---- cache e virada do dia (D-13) ----
test('o desafio de amanhã e o de ontem nunca saem na URL de hoje', async () => {
  const { handler } = montar();
  for (const dia of [AMANHA, ONTEM, ANTEONTEM, '2027-01-01']) {
    const res = await chamar(handler, { rota: 'desafio', query: { dia } });
    assert.equal(res.statusCode, 409, dia);
    assert.equal(res.corpo.codigo, 'dia_diferente');
    assert.equal(res.corpo.dia, HOJE);
    assert.equal(res.corpo.conteudo, undefined);
    assert.equal(res.texto.includes('GERADO'), false);
    assert.equal(res.headers['cache-control'], 'no-store');
  }
});

test('cache longo só em resposta 200, nunca com Set-Cookie e nunca com stale-while-revalidate', async () => {
  const pausado = montar({ env: { ...ENV, JOGOS_PAUSADOS: SLUG } });
  const normal = montar();
  const casos = [
    [normal.handler, { rota: 'desafio', query: { dia: HOJE } }],
    [normal.handler, { rota: 'desafio', query: { dia: AMANHA } }],
    [normal.handler, { rota: 'desafio', query: { dia: 'lixo' } }],
    [normal.handler, { rota: 'desafio', query: { dia: HOJE, extra: '1' } }],
    [normal.handler, { rota: 'comunidade', query: { dia: HOJE } }],
    [normal.handler, { rota: 'comunidade', query: { dia: ONTEM } }],
    [normal.handler, { rota: 'comunidade', query: { dia: AMANHA } }],
    [normal.handler, { rota: 'comunidade', query: { dia: ANTEONTEM } }],
    [normal.handler, { rota: 'desafio', query: { dia: HOJE }, jogo: 'nao-existe' }],
    [normal.handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' } }],
    [normal.handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: [] } }],
    [normal.handler, { method: 'POST', rota: 'resultado', body: [] }],
    [pausado.handler, { rota: 'desafio', query: { dia: HOJE } }],
    [pausado.handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' } }],
  ];
  let comCacheLongo = 0;
  for (const [handler, pedido] of casos) {
    const res = await chamar(handler, pedido);
    const cc = String(res.headers['cache-control'] ?? '');
    assert.doesNotMatch(cc, /stale-while-revalidate/);
    if (/s-maxage/.test(cc)) {
      comCacheLongo += 1;
      assert.equal(res.statusCode, 200, `${pedido.rota} ${res.statusCode} não pode ter cache longo`);
      assert.equal(res.headers['set-cookie'], undefined);
      assert.equal(pedido.method ?? 'GET', 'GET');
    } else if (res.statusCode !== 200 || pedido.method === 'POST') {
      assert.equal(cc, 'no-store', `${pedido.rota} ${res.statusCode}`);
    }
  }
  assert.ok(comCacheLongo >= 4, 'os casos de cache longo existem');
});

test('o s-maxage vence antes da virada: com menos de 1 s para a meia-noite é no-store, e depois dela a URL antiga é 409', async () => {
  const virada = proximaVirada(AGORA);
  // 30 s antes da meia-noite de Brasília
  const t30 = montar({ agora: virada - 30_000 });
  const perto = await chamar(t30.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(perto.headers['cache-control'], 'public, max-age=0, s-maxage=29');
  assert.ok(virada - 30_000 + 29_000 < virada);

  // meio segundo antes da virada: nada de cache
  const t05 = montar({ agora: virada - 500 });
  const quase = await chamar(t05.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(quase.statusCode, 200);
  assert.equal(quase.headers['cache-control'], 'no-store');

  // um segundo depois da virada, a URL de ontem não entrega nada
  const depois = montar({ agora: virada + 1000 });
  const velha = await chamar(depois.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(velha.statusCode, 409);
  assert.equal(velha.headers['cache-control'], 'no-store');
  assert.notEqual(velha.corpo.dia, HOJE);

  // ao meio-dia o cache vai até a virada menos 1 s
  const meioDia = await chamar(montar().handler, { rota: 'desafio', query: { dia: HOJE } });
  const n = Number(/s-maxage=(\d+)/.exec(meioDia.headers['cache-control'])[1]);
  assert.equal(n, Math.floor((virada - AGORA) / 1000) - 1);
});

// ---- resultado refeito no servidor (D-14) ----
test('o servidor refaz a partida: o código vem das jogadas, nunca do que o aparelho declara', async () => {
  const { handler, redis } = montar();
  // Aparelho mente: declara código '1' e valor 1, mas jogou 2 erros e acertou na 3ª.
  const mentira = {
    dia: HOJE, codigo: '1', valor: 1, resultado: { codigo: '1' }, turnstile: 't',
    jogadas: [{ n: ALVO_GERADO - 1 }, { n: ALVO_GERADO + 1 }, { n: ALVO_GERADO }],
  };
  const res = await resultado(handler, mentira);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.codigo, '3');
  assert.equal(res.corpo.valor, 3);
  assert.deepEqual(redis.hash, { 3: 1 });
});

test('resultado inválido custa 0 comandos e não chama o Turnstile, com e sem sessão', async () => {
  const { handler, redis, turnstile } = montar();
  const sessao = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  const cookie = cookieDe(sessao);
  const comandosAntes = redis.comandos;
  const chamadasAntes = turnstile.chamadas;
  const invalidos = [
    [{ n: 1 }], // acabou sem fim: errou uma e parou
    [{ n: 'a' }], // jogada ilegível
    [{ n: 99 }], // fora do intervalo
    [{ n: ALVO_GERADO }, { n: ALVO_GERADO }], // jogada depois do fim
    [{ n: 1 }, { n: 1 }, { n: 1 }, { n: 1 }], // mais jogadas que maxJogadas
    [null], [[]], ['5'], [],
  ];
  for (const jogadas of invalidos) {
    for (const c of [undefined, cookie]) {
      const res = await resultado(handler, { dia: HOJE, jogadas, turnstile: 'outro-token' }, c);
      assert.equal(res.statusCode, 400, JSON.stringify(jogadas));
      assert.equal(res.corpo.codigo, 'resultado_invalido');
      assert.equal(res.headers['cache-control'], 'no-store');
      assert.equal(res.headers['set-cookie'], undefined);
    }
  }
  assert.equal(redis.comandos, comandosAntes);
  assert.equal(turnstile.chamadas, chamadasAntes);
});

test('corpo malformado dá corpo_invalido sem tocar no Redis nem no Turnstile', async () => {
  const { handler, redis, turnstile } = montar();
  for (const corpo of [{}, { dia: HOJE }, { jogadas: [] }, { dia: '2026-02-30', jogadas: [] }, { dia: HOJE, jogadas: 'x' }, { dia: 20261205, jogadas: [] }, null, '[1]']) {
    const res = await resultado(handler, corpo);
    assert.equal(res.statusCode, 400, JSON.stringify(corpo));
    assert.equal(res.corpo.codigo, 'corpo_invalido');
  }
  assert.equal(redis.comandos, 0);
  assert.equal(turnstile.chamadas, 0);
});

// ---- Turnstile, sessão e repetição ----
test('o Turnstile só é pedido sem sessão, e token recusado não cria sessão nem conta', async () => {
  const recusa = montar({ turnstile: turnstileFalso(false) });
  const negado = await resultado(recusa.handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 'ruim' });
  assert.equal(negado.statusCode, 403);
  assert.equal(negado.corpo.codigo, 'verificacao_falhou');
  assert.equal(negado.headers['set-cookie'], undefined);
  assert.equal(recusa.redis.comandos, 0);
  assert.equal(recusa.turnstile.chamadas, 1);

  const { handler, turnstile, redis } = montar();
  const semToken = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS });
  assert.equal(semToken.corpo.codigo, 'verificacao_necessaria');
  assert.equal(turnstile.chamadas, 0, 'sem token, nem consulta o Turnstile');

  const primeiro = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  assert.equal(turnstile.chamadas, 1);
  const cookie = cookieDe(primeiro);
  assert.match(cookie, /^hdl_jogos=/);
  // Com a sessão, outro dia e outro envio não pedem Turnstile, mesmo mandando um token.
  await resultado(handler, { dia: ONTEM, jogadas: JOGADAS_CERTAS, turnstile: 't' }, cookie);
  await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' }, cookie);
  assert.equal(turnstile.chamadas, 1);
  assert.equal(redis.hash['1'], 2, 'hoje e ontem contam uma vez cada');

  // Cookie forjado vale como sem sessão.
  const forjado = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS }, 'hdl_jogos=forjado.assinatura');
  assert.equal(forjado.corpo.codigo, 'verificacao_necessaria');
});

test('o Turnstile em produção sem chave configurada responde indisponível e não conta', async () => {
  const env = { ...ENV, VERCEL_ENV: 'production' };
  const { handler, redis } = montar({ env, estreia: '2026-12-01', deps: { env: { ...env, JOGOS_CHAVE_FILAS: gerarChave() } } });
  const res = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  assert.equal(res.statusCode, 503);
  assert.equal(res.corpo.codigo, 'indisponivel');
  assert.equal(redis.comandos, 0);
});

test('resultado repetido da mesma sessão não soma, mas outra sessão soma', async () => {
  const { handler, redis } = montar();
  const a = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  const cookieA = cookieDe(a);
  for (let i = 0; i < 3; i += 1) {
    const rep = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS }, cookieA);
    assert.equal(rep.statusCode, 200);
    assert.equal(rep.corpo.registrado, false);
  }
  assert.deepEqual(redis.hash, { 1: 1 });
  await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  assert.deepEqual(redis.hash, { 1: 2 });
  // A sessão também não pode trocar o código: refazer com outra partida no mesmo dia não muda o que foi contado.
  const outra = await resultado(handler, { dia: HOJE, jogadas: [{ n: 1 }, { n: 2 }, { n: ALVO_GERADO }], turnstile: 't' }, cookieA);
  assert.equal(outra.corpo.registrado, false);
  assert.deepEqual(redis.hash, { 1: 2 });
});

test('o dia de ontem é aceito e o de anteontem e o de amanhã são recusados com 409', async () => {
  const { handler, redis } = montar();
  const ontem = await resultado(handler, { dia: ONTEM, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  assert.equal(ontem.statusCode, 200);
  assert.equal(ontem.corpo.registrado, true);
  assert.equal(redis.chamadas[0].keys[1], `jogos-development:jf:c:${ONTEM}`);
  const comandos = redis.comandos;
  for (const dia of [ANTEONTEM, AMANHA]) {
    const res = await resultado(handler, { dia, jogadas: JOGADAS_CERTAS, turnstile: 't' }, cookieDe(ontem));
    assert.equal(res.statusCode, 409, dia);
    assert.equal(res.corpo.codigo, 'dia_diferente');
    assert.equal(res.corpo.dia, HOJE);
    assert.equal(res.headers['cache-control'], 'no-store');
  }
  assert.equal(redis.comandos, comandos);
});

test('a comunidade aceita hoje e ontem, devolve as contagens e recusa os outros dias sem Redis', async () => {
  const { handler, redis } = montar();
  await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  await resultado(handler, { dia: HOJE, jogadas: [{ n: 1 }, { n: 1 }, { n: 1 }], turnstile: 't' });
  const antes = redis.comandos;
  const res = await chamar(handler, { rota: 'comunidade', query: { dia: HOJE } });
  assert.equal(res.corpo.comunidade.total, 2);
  assert.deepEqual(res.corpo.comunidade.pessoas, [1, 0, 0, 1]);
  assert.equal(redis.comandos - antes, 1);
  assert.equal((await chamar(handler, { rota: 'comunidade', query: { dia: ONTEM } })).statusCode, 200);
  for (const dia of [ANTEONTEM, AMANHA]) {
    const r = await chamar(handler, { rota: 'comunidade', query: { dia } });
    assert.equal(r.statusCode, 409);
    assert.equal(r.headers['cache-control'], 'no-store');
  }
  assert.equal(redis.comandos - antes, 2);
});

// ---- pausa (D-20) ----
test('jogo pausado responde certo nas 3 rotas e custa 0 comandos nas duas primeiras', async () => {
  const env = { ...ENV, JOGOS_PAUSADOS: ' outro-jogo , jogo-falso ' };
  const { handler, redis, turnstile } = montar({ env });
  const desafio = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(desafio.statusCode, 200);
  assert.equal(desafio.corpo.status, 'sem_desafio');
  assert.equal(desafio.corpo.motivo, 'pausado');
  assert.equal(desafio.corpo.conteudo, undefined);
  assert.match(desafio.headers['cache-control'], /^public, max-age=0, s-maxage=\d+$/);
  assert.equal(desafio.texto.includes('GERADO'), false);

  const enviado = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  assert.equal(enviado.statusCode, 503);
  assert.equal(enviado.corpo.codigo, 'indisponivel');
  assert.equal(enviado.headers['cache-control'], 'no-store');
  assert.equal(redis.comandos, 0);
  assert.equal(turnstile.chamadas, 0);

  const comunidade = await chamar(handler, { rota: 'comunidade', query: { dia: HOJE } });
  assert.equal(comunidade.statusCode, 200, 'a comunidade é só leitura e continua respondendo');
  assert.equal(comunidade.corpo.comunidade.total, 0);
  assert.equal(comunidade.headers['set-cookie'], undefined);
});

test('a pausa vale só para o slug listado e também em produção', async () => {
  const lista = { ...ENV, JOGOS_PAUSADOS: 'coroas,colmeia' };
  const { handler } = montar({ env: lista });
  assert.equal((await chamar(handler, { rota: 'desafio', query: { dia: HOJE } })).corpo.status, 'ativo');

  const prod = montar({ env: { ...ENV_PRODUCAO, JOGOS_PAUSADOS: SLUG }, estreia: '2026-12-01' });
  const res = await chamar(prod.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.corpo.motivo, 'pausado');
  assert.equal((await resultado(prod.handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' })).statusCode, 503);
});

// ---- ensaio (D-09) ----
const AMBIENTES_QUE_ENSAIAM = ['preview', 'development', undefined];
const VALORES_DE_PRODUCAO = ['production', 'Production', 'PRODUCTION', 'prod', 'staging', 'test', 'previews', 'preview ', 'dev'];
const envCom = (VERCEL_ENV, extra = {}) => ({ ...ENV, TURNSTILE_SECRET_KEY: 'chave', ...(VERCEL_ENV === undefined ? {} : { VERCEL_ENV }), ...extra });

test('ensaio nunca acontece com VERCEL_ENV=production nem com valor desconhecido', async () => {
  for (const valor of VALORES_DE_PRODUCAO) {
    for (const estreia of [null, '2026-12-10', '2026-12-01']) {
      for (const jogo of [JOGO_GERADO, criarJogoFila()]) {
        _limparCacheMotor();
        _limparCacheConteudo();
        const { handler } = montar({ jogo, env: envCom(valor), estreia });
        const res = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
        const rotulo = `${valor} estreia=${estreia} ${jogo.conteudo.tipo}`;
        assert.equal(res.statusCode, 200, rotulo);
        assert.equal(res.corpo.ensaio, null, rotulo);
        assert.equal(res.texto.includes(MARCA_EXEMPLO), false, rotulo);
        if (estreia !== '2026-12-01') {
          assert.equal(res.corpo.status, 'sem_desafio', rotulo);
          assert.equal(res.corpo.motivo, 'antes_do_inicio', rotulo);
          assert.equal(res.corpo.comecaEm, estreia, rotulo);
        } else if (jogo.conteudo.tipo === 'gerado') {
          // Sem chave das filas, produção não inventa conteúdo: fica indisponível, nunca em ensaio.
          assert.equal(res.corpo.status, 'sem_desafio', rotulo);
          assert.equal(res.corpo.motivo, 'indisponivel', rotulo);
        }
      }
    }
  }
});

test('em produção antes da estreia o resultado responde 404 sem_desafio e não toca em nada', async () => {
  const { handler, redis, turnstile } = montar({ env: ENV_PRODUCAO, estreia: '2026-12-10' });
  const res = await resultado(handler, { dia: HOJE, jogadas: JOGADAS_CERTAS, turnstile: 't' });
  assert.equal(res.statusCode, 404);
  assert.equal(res.corpo.codigo, 'sem_desafio');
  assert.equal(redis.comandos, 0);
  assert.equal(turnstile.chamadas, 0);
});

test('ensaio de jogo gerado: conteúdo da semente de ensaio, com selo e sem conteúdo real', async () => {
  for (const valor of AMBIENTES_QUE_ENSAIAM) {
    for (const estreia of [null, '2026-12-10']) {
      _limparCacheMotor();
      const { handler } = montar({ env: envCom(valor, { JOGOS_CHAVE_FILAS: gerarChave() }), estreia });
      const res = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
      assert.equal(res.corpo.status, 'ativo', `${valor} ${estreia}`);
      assert.deepEqual(res.corpo.ensaio, { conteudo: 'gerado', filaReal: 'nao_se_aplica', dias: null });
      assert.equal(res.corpo.numero, diasEntre('2026-01-01', HOJE) + 1);
      assert.deepEqual(res.corpo.conteudo, { alvo: ALVO_GERADO, dica: 'GERADO' });
    }
  }
});

test('jogo gerado com `conteudo.inicio`: antes do início produção bloqueia e a prévia ensaia; no dia é o #1', async () => {
  const jogo = (inicio) => ({ ...JOGO_GERADO, conteudo: { ...JOGO_GERADO.conteudo, inicio } });
  const chave = gerarChave();
  // Estreia conjunta já passou (2026-12-01), mas o início do jogo é amanhã.
  const prod = montar({ jogo: jogo(AMANHA), env: { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: chave }, estreia: '2026-12-01' });
  const antes = await chamar(prod.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(antes.corpo.status, 'sem_desafio');
  assert.equal(antes.corpo.motivo, 'antes_do_inicio');
  assert.equal(antes.corpo.comecaEm, AMANHA);
  for (const valor of AMBIENTES_QUE_ENSAIAM) {
    _limparCacheMotor();
    const previa = montar({ jogo: jogo(AMANHA), env: envCom(valor, { JOGOS_CHAVE_FILAS: chave }), estreia: '2026-12-01' });
    const ens = await chamar(previa.handler, { rota: 'desafio', query: { dia: HOJE } });
    assert.equal(ens.corpo.status, 'ativo', String(valor));
    assert.equal(ens.corpo.ensaio.conteudo, 'gerado', String(valor));
  }
  _limparCacheMotor();
  // O início próprio vence a estreia conjunta anterior: no dia dele é o #1.
  const noDia = montar({ jogo: jogo(HOJE), env: { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: chave }, estreia: '2026-12-01' });
  const dia1 = await chamar(noDia.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(dia1.corpo.status, 'ativo');
  assert.equal(dia1.corpo.numero, 1);
  assert.equal(dia1.corpo.ensaio, null);
});

test('ensaio de jogo de fila entrega a fila de exemplo, gira pelos dias e nunca traz a fila real', async () => {
  const esperado = (diasEntre('2026-01-01', HOJE) % ALVOS_EXEMPLO.length) + 1;
  const filas = {
    aberta: moduloReal(),
    'cifrada sem chave': moduloReal({ cifrado: true }),
    'cifrada com chave errada': moduloReal({ cifrado: true, chave: gerarChave() }),
    ausente: null,
    inválida: { versao: 1, formato: 'aberto', jogo: SLUG, inicio: null, fila: { ...moduloReal().fila, dias: [{ dia: 1, alvo: 99, dica: MARCA_REAL }] } },
  };
  const situacoes = {
    aberta: ['ok', 40], 'cifrada sem chave': ['sem_chave', null], 'cifrada com chave errada': ['invalida', null],
    ausente: ['ausente', null], 'inválida': ['invalida', null],
  };
  for (const valor of AMBIENTES_QUE_ENSAIAM) {
    for (const [nome, gerada] of Object.entries(filas)) {
      _limparCacheMotor();
      _limparCacheConteudo();
      const chaveAmbiente = nome === 'cifrada com chave errada' ? { JOGOS_CHAVE_FILAS: gerarChave() } : {};
      const { handler } = montar({ jogo: criarJogoFila({ gerada }), env: envCom(valor, chaveAmbiente), estreia: null });
      const res = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
      const rotulo = `${valor} ${nome}`;
      assert.equal(res.corpo.status, 'ativo', rotulo);
      assert.deepEqual(res.corpo.ensaio, { conteudo: 'exemplo', filaReal: situacoes[nome][0], dias: situacoes[nome][1] }, rotulo);
      assert.equal(res.corpo.numero, esperado, rotulo);
      assert.equal(res.corpo.conteudo.dica, `${MARCA_EXEMPLO}-${esperado}`, rotulo);
      assert.equal(res.corpo.conteudo.alvo, ALVOS_EXEMPLO[esperado - 1], rotulo);
      assert.equal(res.texto.includes(MARCA_REAL), false, rotulo);
    }
  }
});

test('nenhuma resposta do ensaio, nem de erro, traz conteúdo da fila real (nem o log)', async () => {
  const chave = gerarChave();
  const reais = [
    moduloReal(),
    moduloReal({ cifrado: true, chave }),
    moduloReal({ cifrado: true }), // chave errada para o ambiente
  ];
  for (const valor of AMBIENTES_QUE_ENSAIAM) {
    for (const gerada of reais) {
      _limparCacheMotor();
      _limparCacheConteudo();
      const env = envCom(valor, { JOGOS_CHAVE_FILAS: chave });
      const { handler } = montar({ jogo: criarJogoFila({ gerada }), env, estreia: '2026-12-10' });
      const alvo = ALVOS_EXEMPLO[(diasEntre('2026-01-01', HOJE) % ALVOS_EXEMPLO.length)];
      const pedidos = [
        { rota: 'desafio', query: { dia: HOJE } },
        { rota: 'desafio', query: { dia: AMANHA } },
        { rota: 'desafio', query: { dia: '2026-99-99' } },
        { rota: 'desafio', query: { dia: HOJE, extra: '1' } },
        { rota: 'comunidade', query: { dia: HOJE } },
        { rota: 'comunidade', query: { dia: AMANHA } },
        { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: [{ n: alvo }], turnstile: 't' } }, // 200
        { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: [{ n: 99 }] } }, // resultado_invalido
        { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: [{ n: alvo }] } }, // verificação
        { method: 'POST', rota: 'resultado', body: { dia: ANTEONTEM, jogadas: [{ n: alvo }], turnstile: 't' } }, // 409
        { method: 'POST', rota: 'resultado', body: { jogadas: 'x' } }, // corpo_invalido
        { method: 'DELETE', rota: 'desafio', query: { dia: HOJE } }, // 405
        { rota: 'nao-existe' }, // 404
      ];
      for (const pedido of pedidos) {
        const res = await chamar(handler, pedido);
        assert.equal(res.texto.includes(MARCA_REAL), false, `${valor} ${pedido.rota} ${res.statusCode}`);
        assert.equal(String(res.headers['set-cookie'] ?? '').includes(MARCA_REAL), false);
      }
      assert.equal(erros.linhas.some((l) => l.includes(MARCA_REAL)), false, 'o log não traz conteúdo');
    }
  }
});

test('o resultado no ensaio é refeito com o conteúdo de ensaio, não com o da fila real', async () => {
  const { handler, redis } = montar({ jogo: criarJogoFila(), env: envCom('preview'), estreia: null });
  const esperado = (diasEntre('2026-01-01', HOJE) % ALVOS_EXEMPLO.length) + 1;
  const alvoExemplo = ALVOS_EXEMPLO[esperado - 1];
  // O alvo do dia 1 da fila real (1) só vale se o conteúdo for o real; no exemplo o alvo é outro.
  const alvoReal = 1;
  assert.notEqual(alvoReal, alvoExemplo);
  const errado = await resultado(handler, { dia: HOJE, jogadas: [{ n: alvoReal }, { n: alvoReal }, { n: alvoReal }], turnstile: 't' });
  assert.equal(errado.corpo.codigo, 'x', 'três erros no conteúdo de ensaio');
  const certo = await resultado(handler, { dia: ONTEM, jogadas: [{ n: ALVOS_EXEMPLO[(esperado + 1) % 3] }], turnstile: 't' });
  assert.equal(certo.statusCode, 200);
  assert.equal(certo.corpo.codigo, '1');
  assert.equal(redis.comandos, 6);
});

test('depois da estreia o ensaio acaba na prévia, e na máquina do dev só com a chave das filas', async () => {
  const chave = gerarChave();
  const previa = montar({ env: envCom('preview', { JOGOS_CHAVE_FILAS: chave }), estreia: '2026-12-01' });
  const rp = await chamar(previa.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(rp.corpo.status, 'ativo');
  assert.equal(rp.corpo.ensaio, null);
  assert.equal(rp.corpo.numero, 5);

  _limparCacheMotor();
  const semChave = montar({ env: envCom(undefined), estreia: '2026-12-01' });
  assert.notEqual((await chamar(semChave.handler, { rota: 'desafio', query: { dia: HOJE } })).corpo.ensaio, null);
  _limparCacheMotor();
  const comChave = montar({ env: envCom(undefined, { JOGOS_CHAVE_FILAS: chave }), estreia: '2026-12-01' });
  assert.equal((await chamar(comChave.handler, { rota: 'desafio', query: { dia: HOJE } })).corpo.ensaio, null);
});

test('o desafio real cifrado só aparece com a chave certa e a fila errada nunca vira ensaio em produção', async () => {
  const chave = gerarChave();
  const jogo = criarJogoFila({ gerada: moduloReal({ cifrado: true, chave }) });
  const certa = montar({ jogo, env: { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: chave }, estreia: '2026-12-01' });
  const ok = await chamar(certa.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(ok.corpo.status, 'ativo');
  assert.equal(ok.corpo.ensaio, null);
  assert.equal(ok.corpo.conteudo.dica, `${MARCA_REAL}-5`);

  _limparCacheConteudo();
  const errada = montar({ jogo, env: { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: gerarChave() }, estreia: '2026-12-01' });
  const ruim = await chamar(errada.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(ruim.corpo.status, 'sem_desafio');
  assert.equal(ruim.corpo.motivo, 'indisponivel');
  assert.equal(ruim.corpo.ensaio, null);
  assert.equal(ruim.texto.includes(MARCA_EXEMPLO) || ruim.texto.includes(MARCA_REAL), false);
  assert.match(ruim.headers['cache-control'], /s-maxage=60$/);
});
