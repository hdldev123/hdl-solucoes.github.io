// O envio é conferido de ponta a ponta: um servidor local faz o papel do Sentry.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { ErroHttp, criarHandler } from '../_lib/http.js';
import { _reiniciar, reportarErro } from '../_lib/monitoramento.js';
import { encerrar } from '../../scripts/caderno/encerrar.mjs';

const recebidos = [];
let servidor;
let env;

before(async () => {
  servidor = createServer((req, res) => {
    const partes = [];
    req.on('data', (p) => partes.push(p));
    req.on('end', () => {
      const bruto = Buffer.concat(partes);
      const texto = (req.headers['content-encoding'] === 'gzip' ? gunzipSync(bruto) : bruto).toString('utf8');
      recebidos.push({ texto, evento: JSON.parse(texto.split('\n')[2]) });
      res.end('{}');
    });
  });
  await new Promise((r) => { servidor.listen(0, '127.0.0.1', r); });
  env = { SENTRY_DSN: `http://chave@127.0.0.1:${servidor.address().port}/1`, VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_SHA: 'abc123' };
});
after(() => servidor.close());
beforeEach(() => { _reiniciar(); recebidos.length = 0; });

test('sem SENTRY_DSN não envia', async () => {
  assert.equal(await reportarErro(new Error('x'), { origem: 'cms' }, { env: {} }), false);
  assert.equal(recebidos.length, 0);
});

test('envia tipo, mensagem limpa, pilha, origem e ambiente, sem dados da máquina', async () => {
  const erro = Object.assign(new TypeError('falhou para ana@gmail.com'), { status: 503, code: 'x_y' });
  assert.equal(await reportarErro(erro, { origem: 'cms:rascunho' }, { env }), true);
  const { evento, texto } = recebidos[0];
  assert.equal(evento.environment, 'production');
  assert.equal(evento.release, 'abc123');
  assert.deepEqual(evento.tags, { parte: 'api', origem: 'cms:rascunho', status: '503', code: 'x_y' });
  assert.equal(evento.exception.values[0].type, 'TypeError');
  assert.equal(evento.exception.values[0].value, 'falhou para [e-mail]');
  assert.ok(evento.exception.values[0].stacktrace.frames.length > 0);
  for (const campo of ['server_name', 'user', 'request', 'contexts', 'breadcrumbs', 'extra']) assert.ok(!(campo in evento), campo);
  assert.ok(!texto.includes('ana@gmail.com'));
});

test('sigiloso omite a mensagem e a causa, mas mantém tipo, status e pilha', async () => {
  const erro = Object.assign(new RangeError('contato da Maria', { cause: new Error('causa da Maria') }), { status: 400 });
  await reportarErro(erro, { origem: 'caderno:newsletter-confirmar', sigiloso: true }, { env });
  const { evento, texto } = recebidos[0];
  assert.ok(!texto.includes('Maria'));
  assert.equal(evento.exception.values.length, 1);
  assert.equal(evento.exception.values[0].type, 'RangeError');
  assert.equal(evento.tags.status, '400');
  assert.ok(evento.exception.values[0].stacktrace.frames.length > 0);
});

test('a mesma falha só avisa de novo depois de 10 minutos', async () => {
  const falhar = (agora) => reportarErro(new Error('Redis fora'), { origem: 'cms' }, { env, agora });
  await falhar(0);
  await falhar(60_000);
  assert.equal(recebidos.length, 1);
  await falhar(10 * 60_000);
  assert.equal(recebidos.length, 2);
});

test('Sentry fora do ar não lança erro', async () => {
  const transporte = () => ({ send: () => Promise.reject(new Error('fora')), flush: async () => true });
  await assert.doesNotReject(reportarErro(new Error('x'), { origem: 'cms' }, { env, transporte }));
});

// ---------- robôs ----------
const ACTIONS = { GITHUB_ACTIONS: 'true', GITHUB_RUN_ID: '77', GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'hdl/site' };

test('robô com falha avisa com o link da execução antes de sair', async () => {
  const ordem = [];
  await encerrar('caderno-coleta', 1, undefined, {
    env: ACTIONS,
    relatar: async (erro, opcoes) => { ordem.push([erro.message, opcoes]); },
    sair: (c) => ordem.push(c),
  });
  assert.match(ordem[0][0], /caderno-coleta terminou com falha/);
  assert.deepEqual(ordem[0][1], { origem: 'robo:caderno-coleta', execucao: 'https://github.com/hdl/site/actions/runs/77' });
  assert.equal(ordem[1], 1);
});

test('robô que terminou bem não avisa; exceção que sai com 0 avisa', async () => {
  const avisos = [];
  const saidas = [];
  const deps = { env: {}, relatar: async (erro) => { avisos.push(erro.message); }, sair: (c) => saidas.push(c) };
  await encerrar('instagram-metricas', 0, undefined, deps);
  assert.deepEqual(avisos, []);
  await encerrar('instagram-metricas', 0, new Error('caiu'), deps);
  assert.deepEqual(avisos, ['caiu']);
  assert.deepEqual(saidas, [0, 0]);
});

test('o aviso do robô chega ao Sentry com ambiente e link legível', async () => {
  await encerrar('caderno-coleta', 1, new Error('RSS fora'), {
    env: ACTIONS,
    relatar: (erro, opcoes) => reportarErro(erro, opcoes, { env: { ...ACTIONS, SENTRY_DSN: env.SENTRY_DSN, GITHUB_SHA: 'def' } }),
    sair: () => {},
  });
  const { evento } = recebidos[0];
  assert.equal(evento.environment, 'production');
  assert.deepEqual(evento.tags, { parte: 'robos', origem: 'robo:caderno-coleta', execucao: 'https://github.com/hdl/site/actions/runs/77' });
});

// ---------- ligação com os handlers ----------
test('falha inesperada na API avisa; erro esperado do visitante não', async () => {
  const chamar = async (processar) => {
    const handler = criarHandler(
      { metodo: 'GET', acao: 'teste', regras: [{ janela: 60, max: 100 }], processar },
      { redis: { incr: async () => 1, expire: async () => 1 } },
    );
    const res = { headers: {}, setHeader() {}, end(corpo) { this.corpo = corpo; } };
    await handler({ method: 'GET', headers: {}, query: {} }, res);
    return res;
  };
  process.env.SENTRY_DSN = env.SENTRY_DSN;
  try {
    assert.equal((await chamar(async () => { throw new ErroHttp(400, 'dado inválido'); })).statusCode, 400);
    const res = await chamar(async () => { throw new Error('Redis fora'); });
    assert.equal(res.statusCode, 500);
    assert.ok(!res.corpo.includes('Redis fora'));
    for (let i = 0; i < 100 && recebidos.length === 0; i += 1) await new Promise((r) => { setTimeout(r, 20); });
  } finally {
    delete process.env.SENTRY_DSN;
  }
  assert.equal(recebidos.length, 1);
  assert.equal(recebidos[0].evento.tags.origem, 'caderno:teste');
  assert.equal(recebidos[0].evento.exception.values[0].value, 'Redis fora');
});
