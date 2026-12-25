import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandler } from '../_lib/http.js';
import { criarBrevo, ATRIBUTOS } from '../_lib/brevo.js';
import { gerarToken, lerToken, VALIDADE_MS, VALIDADE_LONGA_MS } from '../_lib/token.js';
import { rota as rotaNewsletter } from '../caderno/newsletter.js';
import { rota as rotaConfirmar } from '../caderno/newsletter-confirmar.js';
import handlerPrefs, { rotaLer, rotaSalvar, mascararEmail } from '../caderno/newsletter-preferencias.js';
import { paraAtributos, normalizarPreferencias, IDS_ASSUNTOS } from '../../src/caderno/relevancia.js';

process.env.SITE_URL = 'https://site.test';
process.env.CADERNO_SALT = 'sal-de-teste';

const V1 = '11111111-1111-4111-8111-111111111111';
const EMAIL = 'ana@exemplo.com';
const AGORA = Date.UTC(2026, 11, 2, 15, 0, 0);

function criarRedisFalso() {
  const kv = new Map();
  return {
    async get(k) { return kv.get(k) ?? null; },
    // Como o @upstash/redis: com { nx: true} só grava se a chave não existe ('OK' ou null).
    async set(k, v, opc = {}) {
      if (opc.nx && kv.has(k)) return null;
      kv.set(k, v);
      return 'OK';
    },
    async incr(k) { const n = (kv.get(k) || 0) + 1; kv.set(k, n); return n; },
    async expire() { return 1; },
  };
}
function reqFalso({ method = 'GET', query = {}, body, headers = {} } = {}) {
  const json = method === 'POST' ? { 'content-type': 'application/json' } : {};
  return { method, url: '/', query, body, headers: { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...json, ...headers } };
}
function resFalso() {
  const r = { headers: {}, statusCode: 200, corpo: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (s) => { r.corpo = s ? JSON.parse(s) : null; };
  return r;
}
async function chamar(rota, req, deps) {
  const res = resFalso();
  await criarHandler(rota, { redis: criarRedisFalso(), agora: AGORA, ...deps })(req, res);
  return res;
}

// Brevo falso em memória (um contato).
function brevoFalso({ contato, configurado = true } = {}) {
  const estado = { contato, atualizacoes: [], removidos: [], garantiu: 0 };
  return {
    estado,
    configurado,
    async obterListaNewsletter() { return 42; },
    async garantirAtributos() { estado.garantiu++; },
    async obterContato() { return estado.contato || null; },
    async atualizarContato(email, atributos) {
      estado.atualizacoes.push({ email, atributos });
      estado.contato = { ...estado.contato, atributos: { ...estado.contato.atributos, ...atributos } };
    },
    async removerContato(email, listId) { estado.removidos.push({ email, listId }); },
    async adicionarContato(email, listId, atributos) { estado.adicionado = { email, listId, atributos }; },
    async enviarTransacional(m) { estado.enviado = m; return 'id'; },
  };
}
const contatoInscrito = (prefs = {}) => ({
  email: EMAIL,
  atributos: paraAtributos(normalizarPreferencias({ nivel: 50, ...prefs })),
  listIds: [42],
  bloqueado: false,
});
const tokenPrefs = () => gerarToken({ email: EMAIL, acao: 'preferencias', agora: AGORA });
const ler = (t, brevo) => chamar(rotaLer, reqFalso({ query: { t } }), { brevo });
const salvar = (body, brevo) => chamar(rotaSalvar, reqFalso({ method: 'POST', body }), { brevo });

// ---------- token ----------
test('token: dados, validade por ação e compatibilidade', () => {
  const t = gerarToken({ email: EMAIL, acao: 'desinteresse', agora: 1000, dados: { c: 'ia' } });
  assert.deepEqual(lerToken(t, 2000), { email: EMAIL, acao: 'desinteresse', dados: { c: 'ia' } });
  const curto = gerarToken({ email: EMAIL, acao: 'assinar', agora: 1000 });
  assert.deepEqual(lerToken(curto, 2000).dados, {});
  assert.deepEqual(lerToken(curto, 1000 + VALIDADE_MS + 1), { expirado: true });
  const longo = gerarToken({ email: EMAIL, acao: 'preferencias', agora: 1000 });
  assert.equal(lerToken(longo, 1000 + VALIDADE_MS + 1).acao, 'preferencias');
  assert.deepEqual(lerToken(longo, 1000 + VALIDADE_LONGA_MS + 1), { expirado: true });
});

// ---------- POST /newsletter ----------
test('assinar leva preferências (compactas) ao token', async () => {
  const brevo = brevoFalso();
  const res = await chamar(rotaNewsletter, reqFalso({
    method: 'POST', headers: { 'x-visitante': V1 },
    body: { email: EMAIL, acao: 'assinar', site: '', tempo: 5000, preferencias: { nivel: 80, assuntos: ['ia', 'nuvem'], mensal: false } },
  }), { brevo });
  assert.equal(res.statusCode, 200);
  assert.ok(!brevo.estado.enviado.texto.includes('resumo diário'));
  const m = brevo.estado.enviado.html.match(/newsletter-confirmar\?t=([^"&]+)/);
  assert.deepEqual(lerToken(decodeURIComponent(m[1]), AGORA).dados, { p: { n: 80, a: 'ia,nuvem', m: 0 } });
});

test('preferencias: envia link de gerenciamento, resposta neutra', async () => {
  const brevo = brevoFalso();
  const res = await chamar(rotaNewsletter, reqFalso({
    method: 'POST', headers: { 'x-visitante': V1 }, body: { email: EMAIL, acao: 'preferencias', site: '', tempo: 5000 },
  }), { brevo });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.ok, true);
  assert.equal(brevo.estado.enviado.assunto, 'Gerencie seus e-mails do Caderno HDL');
  const m = brevo.estado.enviado.texto.match(/https:\/\/site\.test\/caderno\/\?newsletter=preferencias&t=([^\s]+)/);
  assert.ok(m, 'link de preferências');
  assert.equal(lerToken(decodeURIComponent(m[1])).acao, 'preferencias');
  assert.ok(!brevo.estado.enviado.texto.includes('48 horas'));
});

// ---------- GET /newsletter-confirmar ----------
test('confirmar grava atributos e redireciona com token de preferências', async () => {
  const brevo = brevoFalso();
  const t = gerarToken({ email: EMAIL, acao: 'assinar', agora: AGORA, dados: { p: { n: 80, a: 'ia,nuvem', m: 0 } } });
  const res = await chamar(rotaConfirmar, reqFalso({ query: { t } }), { brevo });
  assert.equal(res.statusCode, 302);
  assert.equal(brevo.estado.garantiu, 1);
  assert.equal(brevo.estado.adicionado.listId, 42);
  assert.deepEqual(brevo.estado.adicionado.atributos, {
    CADERNO_NIVEL: 80, CADERNO_ASSUNTOS: 'ia,nuvem', CADERNO_MENSAL: 'nao', CADERNO_PAUSA_ATE: '', CADERNO_DESINTERESSE: '{}',
  });
  const m = res.headers.location.match(/^\/caderno\/\?newsletter=confirmada&t=(.+)$/);
  assert.equal(lerToken(decodeURIComponent(m[1])).acao, 'preferencias');
});
test('confirmar sem preferências no token usa o padrão', async () => {
  const brevo = brevoFalso();
  await chamar(rotaConfirmar, reqFalso({ query: { t: gerarToken({ email: EMAIL, acao: 'assinar', agora: AGORA }) } }), { brevo });
  assert.equal(brevo.estado.adicionado.atributos.CADERNO_NIVEL, 50);
  assert.equal(brevo.estado.adicionado.atributos.CADERNO_ASSUNTOS, IDS_ASSUNTOS.join(','));
});

// ---------- GET preferências ----------
test('GET: inscrito devolve e-mail mascarado e preferências', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito({ nivel: 70, assuntos: ['ia'] }) });
  const res = await ler(tokenPrefs(), brevo);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.email, 'an•••@exemplo.com');
  assert.equal(res.corpo.inscrito, true);
  assert.equal(res.corpo.preferencias.nivel, 70);
  assert.deepEqual(res.corpo.preferencias.assuntos, ['ia']);
});
test('GET: não inscrito (inexistente, bloqueado ou fora da lista)', async () => {
  for (const contato of [undefined, { ...contatoInscrito(), bloqueado: true }, { ...contatoInscrito(), listIds: [7] }]) {
    const res = await ler(tokenPrefs(), brevoFalso({ contato }));
    assert.equal(res.statusCode, 200);
    assert.equal(res.corpo.inscrito, false);
    assert.deepEqual(res.corpo.preferencias, normalizarPreferencias({}));
  }
});
test('GET: inválido 401, expirado 410, ação errada 401, sem Brevo 503', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito() });
  const ruim = await ler('lixo', brevo);
  assert.equal(ruim.statusCode, 401);
  assert.equal(ruim.corpo.erro, 'Link inválido.');
  const velho = gerarToken({ email: EMAIL, acao: 'preferencias', agora: AGORA - VALIDADE_LONGA_MS - 10 });
  const e = await ler(velho, brevo);
  assert.equal(e.statusCode, 410);
  assert.equal(e.corpo.erro, 'Este link expirou. Peça um novo abaixo.');
  assert.equal((await ler(gerarToken({ email: EMAIL, acao: 'assinar', agora: AGORA }), brevo)).statusCode, 401);
  assert.equal((await ler(tokenPrefs(), brevoFalso({ configurado: false }))).statusCode, 503);
});
test('handler: outros métodos dão 405; máscara de e-mail', async () => {
  const res = resFalso();
  await handlerPrefs(reqFalso({ method: 'DELETE' }), res);
  assert.equal(res.statusCode, 405);
  assert.equal(mascararEmail('a@b.co'), 'a•••@b.co');
});

// ---------- POST preferências ----------
test('POST salvar: mescla, mantém pausa e desinteresse, e permite zerar assunto', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito({ pausaAte: '2026-12-10', desinteresse: { ia: 2, hardware: 1 } }) });
  const res = await salvar({ t: tokenPrefs(), acao: 'salvar', preferencias: { nivel: 90, assuntos: ['ia', 'mobile'], pausaAte: '2030-01-01' } }, brevo);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.preferencias.nivel, 90);
  assert.deepEqual(res.corpo.preferencias.assuntos, ['ia', 'mobile']);
  assert.equal(res.corpo.preferencias.pausaAte, '2026-12-10');
  assert.deepEqual(res.corpo.preferencias.desinteresse, { ia: 2, hardware: 1 });
  assert.equal(brevo.estado.garantiu, 1);
  assert.equal(brevo.estado.atualizacoes[0].atributos.CADERNO_NIVEL, 90);

  const zera = await salvar({ t: tokenPrefs(), acao: 'salvar', preferencias: { desinteresse: { ia: 0 } } }, brevo);
  assert.deepEqual(zera.corpo.preferencias.desinteresse, { hardware: 1 });
});
test('POST salvar: contato não inscrito dá 409', async () => {
  const res = await salvar({ t: tokenPrefs(), acao: 'salvar', preferencias: {} }, brevoFalso());
  assert.equal(res.statusCode, 409);
  assert.equal(res.corpo.erro, 'Este e-mail não está inscrito.');
});
test('POST pausar e retomar', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito() });
  const p = await salvar({ t: tokenPrefs(), acao: 'pausar' }, brevo);
  assert.equal(p.corpo.pausaAte, '2026-12-15'); // 2 dez + 13 dias (BRT)
  assert.equal(p.corpo.preferencias.pausaAte, '2026-12-15');
  assert.equal(brevo.estado.contato.atributos.CADERNO_PAUSA_ATE, '2026-12-15');
  const r = await salvar({ t: tokenPrefs(), acao: 'retomar' }, brevo);
  assert.equal(r.corpo.preferencias.pausaAte, '');
  assert.equal(brevo.estado.contato.atributos.CADERNO_PAUSA_ATE, '');
});
test('POST cancelar remove da lista', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito() });
  const res = await salvar({ t: tokenPrefs(), acao: 'cancelar' }, brevo);
  assert.deepEqual(res.corpo, { ok: true, cancelado: true });
  assert.deepEqual(brevo.estado.removidos, [{ email: EMAIL, listId: 42 }]);
});
test('POST desinteresse: 3º clique remove o assunto e devolve novo token', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito() });
  const td = () => gerarToken({ email: EMAIL, acao: 'desinteresse', agora: AGORA, dados: { c: 'ia' } });
  const a = await salvar({ t: td(), acao: 'desinteresse' }, brevo);
  assert.equal(a.corpo.removeu, false);
  assert.equal(a.corpo.assunto, 'ia');
  assert.equal(lerToken(a.corpo.t, AGORA).acao, 'preferencias');
  await salvar({ t: td(), acao: 'desinteresse' }, brevo);
  const c = await salvar({ t: td(), acao: 'desinteresse' }, brevo);
  assert.equal(c.corpo.removeu, true);
  assert.ok(!c.corpo.preferencias.assuntos.includes('ia'));
  assert.equal(c.corpo.preferencias.desinteresse.ia, 3);
});
test('POST: token de ação errada 401, ação inválida 400, expirado 410', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito() });
  const tDes = gerarToken({ email: EMAIL, acao: 'desinteresse', agora: AGORA, dados: { c: 'ia' } });
  assert.equal((await salvar({ t: tDes, acao: 'salvar' }, brevo)).statusCode, 401);
  assert.equal((await salvar({ t: tokenPrefs(), acao: 'desinteresse' }, brevo)).statusCode, 401);
  assert.equal((await salvar({ t: tokenPrefs(), acao: 'x' }, brevo)).statusCode, 400);
  const velho = gerarToken({ email: EMAIL, acao: 'preferencias', agora: AGORA - VALIDADE_LONGA_MS - 10 });
  assert.equal((await salvar({ t: velho, acao: 'salvar' }, brevo)).statusCode, 410);
  assert.equal(brevo.estado.atualizacoes.length, 0);
});

// ---------- cliente Brevo ----------
function fetchFalso(roteiro = {}) {
  const chamadas = [];
  const fn = async (url, init = {}) => {
    const caminho = url.replace('https://api.brevo.com/v3', '');
    const chave = `${init.method} ${caminho.split('?')[0]}`;
    chamadas.push({ chave, caminho, corpo: init.body ? JSON.parse(init.body) : undefined });
    const r = roteiro[chave] ?? { status: 200, json: {} };
    const x = typeof r === 'function' ? r(chamadas.length) : r;
    return { ok: x.status >= 200 && x.status < 300, status: x.status, json: async () => x.json ?? {} };
  };
  fn.chamadas = chamadas;
  return fn;
}
const clienteCom = (roteiro) => {
  const f = fetchFalso(roteiro);
  return { f, brevo: criarBrevo({ apiKey: 'k', fetch: f, env: {} }) };
};

test('brevo.garantirAtributos: ignora 400, memoiza', async () => {
  const { f, brevo } = clienteCom({ 'POST /contacts/attributes/normal/CADERNO_NIVEL': { status: 400, json: { code: 'invalid_parameter', message: 'Attribute already exists' } } });
  await brevo.garantirAtributos();
  await brevo.garantirAtributos();
  assert.equal(f.chamadas.length, Object.keys(ATRIBUTOS).length);
  assert.deepEqual(f.chamadas[0].corpo, { type: 'float' });
  assert.ok(f.chamadas.some((c) => c.caminho === '/contacts/attributes/normal/CADERNO_ULTIMO_ENVIO'));
});
test('brevo.garantirAtributos: erro não-400 propaga e permite nova tentativa', async () => {
  const { brevo } = clienteCom({ 'POST /contacts/attributes/normal/CADERNO_NIVEL': { status: 500 } });
  await assert.rejects(brevo.garantirAtributos());
  await assert.rejects(brevo.garantirAtributos());
});
test('brevo.obterContato: mapeia campos e 404 vira null', async () => {
  const { f, brevo } = clienteCom({
    'GET /contacts/a%40b.co': { status: 200, json: { attributes: { X: 1 }, listIds: [3], emailBlacklisted: true } },
    'GET /contacts/z%40b.co': { status: 404, json: { code: 'document_not_found' } },
  });
  assert.deepEqual(await brevo.obterContato('a@b.co'), { email: 'a@b.co', atributos: { X: 1 }, listIds: [3], bloqueado: true });
  assert.equal(await brevo.obterContato('z@b.co'), null);
  assert.equal(f.chamadas.length, 2);
});
test('brevo.atualizarContato e adicionarContato com atributos', async () => {
  const { f, brevo } = clienteCom();
  await brevo.atualizarContato('a@b.co', { A: 1 });
  await brevo.adicionarContato('a@b.co', 5, { A: 1 });
  assert.equal(f.chamadas[0].chave, 'PUT /contacts/a%40b.co');
  assert.deepEqual(f.chamadas[0].corpo, { attributes: { A: 1 } });
  assert.deepEqual(f.chamadas[1].corpo.attributes, { A: 1 });
});
test('brevo.listarContatosDaLista: pagina e omite bloqueados', async () => {
  const pagina = (n, bloq) => Array.from({ length: n }, (_, i) => ({ email: `u${i}@x.co`, attributes: { N: i }, emailBlacklisted: bloq && i === 0 }));
  const { f, brevo } = clienteCom({
    'GET /contacts/lists/9/contacts': (n) => ({ status: 200, json: { contacts: n === 1 ? pagina(500, true) : pagina(3) } }),
  });
  const r = await brevo.listarContatosDaLista(9);
  assert.equal(r.length, 499 + 3);
  assert.deepEqual(r[0], { email: 'u1@x.co', atributos: { N: 1 } });
  assert.deepEqual(f.chamadas.map((c) => c.caminho), ['/contacts/lists/9/contacts?limit=500&offset=0', '/contacts/lists/9/contacts?limit=500&offset=500']);
});
test('brevo.atualizarContatosEmLote: blocos de 100 e fallback em 404', async () => {
  const lista = Array.from({ length: 250 }, (_, i) => ({ email: `u${i}@x.co`, atributos: { N: i } }));
  const a = clienteCom();
  await a.brevo.atualizarContatosEmLote(lista);
  assert.deepEqual(a.f.chamadas.map((c) => c.corpo.contacts.length), [100, 100, 50]);
  assert.deepEqual(a.f.chamadas[0].corpo.contacts[1], { email: 'u1@x.co', attributes: { N: 1 } });
  const b = clienteCom({ 'POST /contacts/batch': { status: 404, json: {} } });
  await b.brevo.atualizarContatosEmLote(lista.slice(0, 3));
  assert.deepEqual(b.f.chamadas.map((c) => c.chave), ['POST /contacts/batch', 'PUT /contacts/u0%40x.co', 'PUT /contacts/u1%40x.co', 'PUT /contacts/u2%40x.co']);
});
test('brevo.enviarLote: monta messageVersions em blocos de 1000', async () => {
  const { f, brevo } = clienteCom({ 'POST /smtp/email': { status: 201, json: { messageIds: ['<a>'] } } });
  const versoes = Array.from({ length: 1500 }, (_, i) => ({ para: `u${i}@x.co`, params: { NOME: `U${i}` } }));
  const ids = await brevo.enviarLote({ assunto: 'S', html: '<p>{{ params.NOME }}</p>', texto: 't', versoes, tags: ['n'], headers: { 'List-Unsubscribe': '<x>' } });
  assert.equal(f.chamadas.length, 2);
  assert.equal(f.chamadas[0].corpo.messageVersions.length, 1000);
  assert.equal(f.chamadas[1].corpo.messageVersions.length, 500);
  assert.deepEqual(f.chamadas[0].corpo.messageVersions[0], { to: [{ email: 'u0@x.co' }], params: { NOME: 'U0' } });
  assert.equal(f.chamadas[0].corpo.subject, 'S');
  assert.deepEqual(f.chamadas[0].corpo.headers, { 'List-Unsubscribe': '<x>' });
  assert.deepEqual(ids, [['<a>'], ['<a>']]);
});

// ---------- regressões da revisão ----------
test('confirmar: token que não é assinar/cancelar nunca remove o contato', async () => {
  for (const acao of ['preferencias', 'desinteresse']) {
    const brevo = brevoFalso({ contato: contatoInscrito() });
    const t = gerarToken({ email: EMAIL, acao, agora: AGORA });
    const res = await chamar(rotaConfirmar, reqFalso({ query: { t } }), { brevo });
    assert.equal(res.headers.location, '/caderno/?newsletter=erro', acao);
    assert.deepEqual(brevo.estado.removidos, [], acao);
  }
  const brevo = brevoFalso({ contato: contatoInscrito() });
  const res = await chamar(rotaConfirmar, reqFalso({ query: { t: gerarToken({ email: EMAIL, acao: 'cancelar', agora: AGORA }) } }), { brevo });
  assert.equal(res.headers.location, '/caderno/?newsletter=cancelada');
  assert.deepEqual(brevo.estado.removidos, [{ email: EMAIL, listId: 42 }]);
});

test('POST desinteresse com slug: o mesmo link aberto várias vezes conta uma vez só', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito() });
  const redis = criarRedisFalso();
  const tdSlug = (s) => gerarToken({ email: EMAIL, acao: 'desinteresse', agora: AGORA, dados: { c: 'ia', s } });
  const env = (body) => chamar(rotaSalvar, reqFalso({ method: 'POST', body }), { brevo, redis });
  const a = await env({ t: tdSlug('noticia-a'), acao: 'desinteresse' });
  assert.equal(a.corpo.preferencias.desinteresse.ia, 1);
  for (let i = 0; i < 3; i++) {
    const r = await env({ t: tdSlug('noticia-a'), acao: 'desinteresse' });
    assert.equal(r.statusCode, 200);
    assert.equal(r.corpo.removeu, false);
    assert.equal(r.corpo.preferencias.desinteresse.ia, 1);
    assert.equal(lerToken(r.corpo.t, AGORA).acao, 'preferencias');
  }
  assert.equal(brevo.estado.atualizacoes.length, 1);
  // outra notícia da mesma categoria conta; token antigo (sem slug) continua contando
  assert.equal((await env({ t: tdSlug('noticia-b'), acao: 'desinteresse' })).corpo.preferencias.desinteresse.ia, 2);
  const antigo = gerarToken({ email: EMAIL, acao: 'desinteresse', agora: AGORA, dados: { c: 'ia' } });
  const c = await env({ t: antigo, acao: 'desinteresse' });
  assert.equal(c.corpo.removeu, true);
  assert.equal(c.corpo.preferencias.desinteresse.ia, 3);
});

test('POST salvar: assunto que volta a ser marcado zera o desinteresse', async () => {
  const brevo = brevoFalso({ contato: contatoInscrito({ assuntos: ['mobile', 'nuvem'], desinteresse: { ia: 2, hardware: 1 } }) });
  const res = await salvar({ t: tokenPrefs(), acao: 'salvar', preferencias: { assuntos: ['mobile', 'ia'] } }, brevo);
  assert.deepEqual(res.corpo.preferencias.assuntos, ['ia', 'mobile']);
  assert.deepEqual(res.corpo.preferencias.desinteresse, { hardware: 1 });
  assert.ok(brevo.estado.contato.atributos.CADERNO_DESINTERESSE.includes('hardware'));
  assert.ok(!brevo.estado.contato.atributos.CADERNO_DESINTERESSE.includes('"ia"'));
});

test('brevo.enviarLote: aoEnviarBloco recebe os e-mails de cada bloco enviado com sucesso', async () => {
  let n = 0;
  const { brevo } = clienteCom({ 'POST /smtp/email': () => (++n === 2 ? { status: 400, json: { code: 'invalid_parameter' } } : { status: 201, json: { messageIds: ['<a>'] } }) });
  const versoes = Array.from({ length: 2500 }, (_, i) => ({ para: `u${i}@x.co`, params: {} }));
  const blocos = [];
  await assert.rejects(brevo.enviarLote({ assunto: 'S', html: 'h', versoes, aoEnviarBloco: (e) => blocos.push(e.length) }));
  assert.deepEqual(blocos, [1000], 'o bloco que falhou não é reportado');
});
