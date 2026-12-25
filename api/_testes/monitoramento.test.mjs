// O envio é conferido de ponta a ponta: um servidor local faz o papel do Sentry.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { ErroHttp, criarHandler } from '../_lib/http.js';
import { _reiniciar, reportarErro } from '../_lib/monitoramento.js';
import { acompanharLog, encerrar } from '../../scripts/caderno/encerrar.mjs';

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

test('envia mensagem limpa e em português, pilha, origem e ambiente, sem dados da máquina', async () => {
  const erro = Object.assign(new TypeError('falhou para ana@gmail.com'), { status: 503, code: 'x_y' });
  assert.equal(await reportarErro(erro, { origem: 'cms:rascunho' }, { env }), true);
  const { evento, texto } = recebidos[0];
  assert.equal(evento.environment, 'production');
  assert.equal(evento.release, 'abc123');
  assert.deepEqual(evento.tags, {
    parte: 'api', origem: 'cms:rascunho', status: '503', code: 'x_y', area: 'Painel de edição', tipo_tecnico: 'TypeError',
  });
  assert.equal(evento.level, 'error');
  assert.equal(evento.exception.values[0].type, '[API] Painel de edição');
  assert.equal(evento.exception.values[0].value, 'falhou para [e-mail]');
  assert.ok(evento.exception.values[0].stacktrace.frames.length > 0);
  for (const campo of ['server_name', 'user', 'request', 'breadcrumbs', 'extra']) assert.ok(!(campo in evento), campo);
  assert.deepEqual(Object.keys(evento.contexts), ['Resumo']);
  assert.ok(!texto.includes('ana@gmail.com'));
});

test('sigiloso omite a mensagem e a causa, mas mantém tipo, status e pilha', async () => {
  const erro = Object.assign(new RangeError('contato da Maria', { cause: new Error('causa da Maria') }), { status: 400 });
  await reportarErro(erro, { origem: 'caderno:newsletter-confirmar', sigiloso: true }, { env });
  const { evento, texto } = recebidos[0];
  assert.ok(!texto.includes('Maria'));
  assert.equal(evento.exception.values.length, 1);
  assert.equal(evento.tags.tipo_tecnico, 'RangeError');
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

test('alerta vai com nível próprio, se repete no máximo a cada hora, e texto puro agrupa por origem', async () => {
  const alertar = (agora) => reportarErro('Falha ao gerar o áudio.', { origem: 'caderno:voz', nivel: 'warning' }, { env, agora });
  await alertar(0);
  await alertar(30 * 60_000);
  assert.equal(recebidos.length, 1);
  assert.equal(recebidos[0].evento.level, 'warning');
  assert.deepEqual(recebidos[0].evento.fingerprint, ['caderno:voz', 'Falha ao gerar o áudio.']);
  await alertar(60 * 60_000);
  assert.equal(recebidos.length, 2);
});

test('Sentry fora do ar não lança erro', async () => {
  const transporte = () => ({ send: () => Promise.reject(new Error('fora')), flush: async () => true });
  await assert.doesNotReject(reportarErro(new Error('x'), { origem: 'cms' }, { env, transporte }));
});

// ---------- robôs ----------
const ACTIONS = { GITHUB_ACTIONS: 'true', GITHUB_RUN_ID: '77', GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'hdl/site' };

const LINK = 'https://github.com/hdl/site/actions/runs/77';

async function rodada({ codigo = 0, erro, log = [], env: envRobo = ACTIONS }) {
  const ordem = [];
  await encerrar('caderno-coleta', codigo, erro, {
    env: envRobo, log, relatar: async (motivo, opcoes) => { ordem.push({ motivo, ...opcoes }); }, sair: (c) => ordem.push(c),
  });
  return ordem;
}

test('robô com falha avisa o motivo do log, com o link da execução, antes de sair', async () => {
  const log = ['início', 'AVISO: Redis lento', 'ERRO: Brevo respondeu 401 ("lista 9")'];
  const [aviso, saida] = await rodada({ codigo: 1, log });
  assert.equal(aviso.motivo, 'Brevo respondeu 401 ("lista 9")');
  assert.equal(aviso.nivel, 'error');
  assert.equal(aviso.execucao, LINK);
  assert.deepEqual(aviso.registro, log);
  assert.equal(saida, 1);
});

test('rodada boa não avisa; com ressalva gera alerta; exceção que sai com 0 é erro', async () => {
  assert.deepEqual(await rodada({ log: ['tudo certo'] }), [0]);
  const [alerta] = await rodada({ log: ['[falha] The Register: HTTP 403', 'fim'] });
  assert.deepEqual([alerta.motivo, alerta.nivel], ['A fonte de notícias The Register não respondeu (HTTP 403).', 'warning']);
  const [queda] = await rodada({ erro: new Error('caiu') });
  assert.deepEqual([queda.motivo.message, queda.nivel], ['caiu', 'error']);
  const [calado] = await rodada({ codigo: 2 });
  assert.match(calado.motivo, /código 2/);
});

test('cada ressalva diferente vira um alerta, e as fontes vêm por último', async () => {
  const log = ['[falha] G1: timeout', 'AVISO: radar não atualizado: x', 'AVISO: radar não atualizado: x'];
  const [a, b, saida] = await rodada({ log });
  assert.deepEqual([a.motivo, b.motivo, saida], ['radar não atualizado: x', 'A fonte de notícias G1 não respondeu (timeout).', 0]);
});

test('a mesma ressalva em outra notícia cai no mesmo item', async () => {
  const [a] = await rodada({ log: ['AVISO: story de "noticia-a" falhou (190)'] });
  const [b] = await rodada({ log: ['AVISO: story de "noticia-b" falhou (4)'] });
  assert.deepEqual(a.grupo, b.grupo);
});

test('segredo que aparece no log não vai no aviso', async () => {
  const [aviso] = await rodada({ codigo: 1, log: ['ERRO: chave abc12345 recusada'], env: { ...ACTIONS, BREVO_API_KEY: 'abc12345' } });
  assert.equal(aviso.motivo, 'chave [segredo] recusada');
  assert.ok(!JSON.stringify(aviso).includes('abc12345'));
});

test('acompanharLog guarda as linhas e continua escrevendo no console', async () => {
  const escrito = [];
  const alvo = { log: (...a) => escrito.push(a), warn: () => {}, error: () => {} };
  acompanharLog(alvo);
  alvo.log('publicadas: %d', 2);
  alvo.error('ERRO: sem cota\n  detalhe');
  assert.deepEqual(escrito, [['publicadas: %d', 2]]);
  let aviso;
  await encerrar('caderno-coleta', 0, undefined, { env: ACTIONS, relatar: async (_, opcoes) => { aviso = opcoes; }, sair: () => {} });
  assert.deepEqual(aviso.registro, ['publicadas: 2', 'ERRO: sem cota', 'detalhe']);
});

test('o aviso do robô chega ao Sentry com ambiente, log e link legível', async () => {
  await encerrar('caderno-coleta', 1, new Error('RSS fora'), {
    env: ACTIONS,
    log: ['buscando fontes'],
    relatar: (erro, opcoes) => reportarErro(erro, opcoes, { env: { ...ACTIONS, SENTRY_DSN: env.SENTRY_DSN, GITHUB_SHA: 'def' } }),
    sair: () => {},
  });
  const { evento } = recebidos[0];
  assert.equal(evento.environment, 'production');
  assert.equal(evento.tags.execucao, LINK);
  assert.equal(evento.exception.values[0].type, '[Robô] Coleta de notícias');
  assert.deepEqual(evento.contexts['Últimas linhas do log'], { 'linha 01': 'buscando fontes' });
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
  assert.match(recebidos[0].evento.exception.values[0].value, /mensagem original: Redis fora/);
});
