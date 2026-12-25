import test from 'node:test';
import assert from 'node:assert/strict';
import { limparEvento, limparTexto, limparUrl } from './limpar.js';
import { MAX_POR_PAGINA, deveIgnorar, iniciarMonitoramento } from './navegador.js';

// ---------- limpeza ----------
test('limparUrl tira parâmetros e âncora', () => {
  assert.equal(limparUrl('https://hdl.dev/caderno/?newsletter=preferencias&t=abc.def#x'), 'https://hdl.dev/caderno/');
  assert.equal(limparUrl('/admin/#/conteudo'), '/admin/');
  assert.equal(limparUrl(undefined), '');
});

test('limparTexto tira e-mail, token, parâmetros e o comando do Redis', () => {
  const token = `${'a'.repeat(60)}.${'b'.repeat(43)}`;
  const casos = [
    ['falhou para ana.silva+x@gmail.com agora', 'falhou para [e-mail] agora'],
    ['GET /contacts/ana%40gmail.com falhou', /^GET \S*\[e-mail\] falhou$/],
    [`link https://hdl.dev/caderno/?t=${token} ruim`, 'link https://hdl.dev/caderno/ ruim'],
    ['abrir /admin/?acesso=segredo falhou', 'abrir /admin/ falhou'],
    [`token ${token} inválido`, 'token [token] inválido'],
    ['Authorization: Bearer abc123', 'Authorization: Bearer [token]'],
    ['ERR max requests, command was: ["lpush","caderno:comentarios:x","{\\"nome\\":\\"Ana\\"}"]', 'ERR max requests, command was: [conteúdo]'],
    ['Unable to parse response body: {"result":["{\\"nome\\":\\"Maria\\"}"', 'Unable to parse response body: [conteúdo]'],
    ['JSON Parse error: Unexpected identifier "Maria"', 'JSON Parse error: [conteúdo]'],
    ['/caderno/anthropic-lanca-novo-modelo-de-ia-para-empresas/', '/caderno/anthropic-lanca-novo-modelo-de-ia-para-empresas/'],
    ['visitante 3f2b8c1a-9d4e-4f6a-8b2c-1d3e5f7a9b0c', 'visitante [token]'],
    [`chave xkeysib-${'0a1b'.repeat(16)}-Ab3dEf`, 'chave [token]'],
    ['Cannot find module \'/var/task/node_modules/@sentry/node/build/index.js\'', 'Cannot find module \'/var/task/node_modules/@sentry/node/build/index.js\''],
    ['abrir /admin/notícia?acesso=segredo falhou', 'abrir /admin/notícia falhou'],
    ['Unexpected token \'M\', "Maria mora"... is not valid JSON', /^(?!.*Maria).*is not valid JSON$/],
    ['Unexpected token \'M\', ..."nome Maria S"... is not valid JSON', /^(?!.*Maria).*is not valid JSON$/],
    ['Cannot read properties of undefined (reading \'titulo\')', 'Cannot read properties of undefined (reading \'titulo\')'],
    ['GitHub respondeu 401 ao disparar caderno-hdl.yml: Bad credentials', 'GitHub respondeu 401 ao disparar caderno-hdl.yml: Bad credentials'],
  ];
  for (const [entrada, esperado] of casos) {
    if (esperado instanceof RegExp) assert.match(limparTexto(entrada), esperado);
    else assert.equal(limparTexto(entrada), esperado);
  }
});

test('limparTexto continua rápido com mensagem enorme', () => {
  const inicio = performance.now();
  for (const c of ['"', '/', 'a', 'a@a.', ' ']) limparTexto(c.repeat(64_000));
  assert.ok(performance.now() - inicio < 1000);
});

test('limparEvento só deixa passar os campos permitidos', () => {
  const limpo = limparEvento({
    event_id: '1', level: 'error', platform: 'javascript', server_name: 'maquina', user: { ip_address: '1.2.3.4' },
    request: { url: 'https://hdl.dev/?t=x', headers: { Cookie: 'c' } }, breadcrumbs: [{ message: 'clique' }], extra: { corpo: 'x' },
    contexts: { x: {} }, tags: { origem: 'cms', dono: 'ana@hdl.dev' }, debug_meta: { images: [] },
    exception: { values: [{
      type: 'Error', value: 'ana@hdl.dev', mechanism: { type: 'site', handled: false, data: { a: 1 } },
      stacktrace: { frames: [{ filename: 'https://hdl.dev/?t=x', lineno: 1, vars: { senha: '1' }, context_line: 'x' }] },
    }] },
  });
  for (const campo of ['server_name', 'user', 'request', 'breadcrumbs', 'extra', 'contexts']) assert.ok(!(campo in limpo), campo);
  assert.deepEqual(limpo.tags, { origem: 'cms', dono: '[e-mail]' });
  const [x] = limpo.exception.values;
  assert.equal(x.value, '[e-mail]');
  assert.deepEqual(x.mechanism, { type: 'site', handled: false });
  assert.equal(x.stacktrace.frames[0].filename, 'https://hdl.dev/');
  assert.ok(!('vars' in x.stacktrace.frames[0]) && !('context_line' in x.stacktrace.frames[0]));
  assert.deepEqual(limpo.debug_meta, { images: [] });
});

// ---------- captura no navegador ----------
const CONFIG = { dsn: 'https://k@o1.ingest.sentry.io/1', ambiente: 'production', versao: 'abc' };

function preparar(config = CONFIG, carregar) {
  const janela = new EventTarget();
  janela.location = { pathname: '/jogos/' };
  const avisos = [];
  let cargas = 0;
  iniciarMonitoramento(config, {
    janela,
    carregar: carregar || (async () => { cargas += 1; return { criarRelator: () => (erro, tags) => avisos.push({ erro, tags }) }; }),
  });
  const disparar = async (tipo, dados) => {
    janela.dispatchEvent(Object.assign(new Event(tipo), dados));
    await new Promise((r) => { setImmediate(r); });
  };
  return { disparar, avisos, cargas: () => cargas };
}

test('sem DSN não escuta nem carrega nada', async () => {
  const p = preparar({ ...CONFIG, dsn: '' });
  await p.disparar('error', { error: new Error('x') });
  assert.equal(p.cargas(), 0);
});

test('o SDK só é carregado no primeiro erro, e uma vez só', async () => {
  const p = preparar();
  assert.equal(p.cargas(), 0);
  await p.disparar('error', { error: new TypeError('quebrou') });
  await p.disparar('unhandledrejection', { reason: new Error('outro') });
  assert.equal(p.cargas(), 1);
  assert.deepEqual(p.avisos.map((a) => a.erro.message), ['quebrou', 'outro']);
  assert.deepEqual(p.avisos[0].tags, { parte: 'navegador', pagina: '/jogos/' });
});

test('não repete o mesmo erro e para no limite por página', async () => {
  const p = preparar();
  for (let i = 0; i < 3; i += 1) await p.disparar('error', { error: new Error('igual') });
  assert.equal(p.avisos.length, 1);
  for (let i = 0; i < 20; i += 1) await p.disparar('error', { error: new Error(`erro ${i}`) });
  assert.equal(p.avisos.length, MAX_POR_PAGINA);
});

test('rejeição com objeto qualquer não envia o conteúdo', async () => {
  const p = preparar();
  await p.disparar('unhandledrejection', { reason: { email: 'ana@hdl.dev' } });
  assert.equal(p.avisos[0].erro.message, 'Promessa rejeitada sem erro (object)');
});

test('se o SDK não carregar, não gera outro erro e tenta de novo depois', async () => {
  let vez = 0;
  const avisos = [];
  const p = preparar(CONFIG, async () => {
    vez += 1;
    if (vez === 1) throw new Error('sem rede');
    return { criarRelator: () => (erro) => avisos.push(erro.message) };
  });
  await p.disparar('error', { error: new Error('a') });
  await p.disparar('error', { error: new Error('b') });
  assert.deepEqual(avisos, ['b']);
});

test('ignora extensão, rede do visitante e cancelamento, mas não parte do site que não carregou', () => {
  const com = (nome, mensagem, stack = '') => ({ name: nome, message: mensagem, stack });
  assert.ok(deveIgnorar(com('AbortError', 'aborted')));
  assert.ok(deveIgnorar(com('TypeError', 'Failed to fetch')));
  assert.ok(deveIgnorar(com('TypeError', 'Failed to fetch (api.x.com)')));
  assert.ok(deveIgnorar(com('TypeError', 'Load failed')));
  assert.ok(deveIgnorar(com('Error', 'x', 'at f (chrome-extension://abc/x.js:1:1)')));
  assert.ok(!deveIgnorar(com('TypeError', 'Failed to fetch dynamically imported module: https://hdl.dev/assets/Jogos-1.js')));
  assert.ok(!deveIgnorar(com('TypeError', 'x is not a function', 'at f (https://hdl.dev/assets/i.js:1:1)')));
});
