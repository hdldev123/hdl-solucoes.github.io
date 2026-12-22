import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerCms } from '../_lib/cms/rotas.js';
import { gerarHashSenha, conferirSenha } from '../_lib/cms/senha.js';
import { PADRAO } from '../../src/cms/esquema.js';
import { codigoTotp } from '../_lib/cms/totp.js';

// ---- Redis falso em memória (estende o do caderno) ----
function criarRedisFalso() {
  const kv = new Map();
  const conj = (k) => (kv.has(k) ? kv.get(k) : kv.set(k, new Set()).get(k));
  const lista = (k) => (kv.has(k) ? kv.get(k) : kv.set(k, []).get(k));
  const hash = (k) => (kv.has(k) ? kv.get(k) : kv.set(k, new Map()).get(k));
  const ttls = new Map();
  return {
    kv,
    ttls,
    async get(k) { return kv.get(k) ?? null; },
    async set(k, v, opcoes) { kv.set(k, v); if (opcoes?.ex) ttls.set(k, opcoes.ex); return 'OK'; },
    async del(...ks) { let n = 0; for (const k of ks) if (kv.delete(k)) n++; return n; },
    async exists(k) { return kv.has(k) ? 1 : 0; },
    async incr(k) { const n = (kv.get(k) || 0) + 1; kv.set(k, n); return n; },
    async expire(k, s) { ttls.set(k, s); return 1; },
    async sadd(k, ...m) { const s = conj(k); let n = 0; for (const x of m) if (!s.has(x)) { s.add(x); n++; } return n; },
    async srem(k, ...m) { const s = conj(k); let n = 0; for (const x of m) if (s.delete(x)) n++; return n; },
    async smembers(k) { return [...conj(k)]; },
    async lpush(k, ...v) { const l = lista(k); l.unshift(...v); return l.length; },
    async ltrim(k, a, b) { kv.set(k, lista(k).slice(a, b + 1)); return 'OK'; },
    async lrange(k, a, b) { const l = lista(k); return l.slice(a, b === -1 ? undefined : b + 1); },
    async lrem(k, c, v) { const l = lista(k); const i = l.indexOf(v); if (i < 0) return 0; l.splice(i, 1); return 1; },
    async llen(k) { return lista(k).length; },
    async hset(k, obj) { const h = hash(k); for (const [c, v] of Object.entries(obj)) h.set(c, v); return Object.keys(obj).length; },
    async hget(k, c) { return hash(k).get(c) ?? null; },
    async hgetall(k) { const h = hash(k); return h.size ? Object.fromEntries(h) : null; },
    async hdel(k, ...cs) { let n = 0; for (const c of cs) if (hash(k).delete(c)) n++; return n; },
    async hlen(k) { return hash(k).size; },
  };
}

// ---- Blob falso ----
function criarBlobFalso() {
  const enviados = [];
  const removidos = [];
  const leituras = [];
  const privados = new Map();
  return {
    enviados,
    removidos,
    leituras,
    async put(caminho, buf, op) {
      enviados.push({ caminho, tamanho: buf.length, op });
      const pathname = caminho.replace(/(\.[a-z0-9]+)?$/, '-abc123$1');
      return { url: `https://blob.test/${pathname}`, pathname };
    },
    async del(url) { removidos.push(url); },
    privados,
    async get(pathname, op) {
      leituras.push({ pathname, op });
      const b = privados.get(pathname);
      if (!b) return null;
      return { statusCode: 200, stream: new Blob([b]).stream(), headers: new Headers(), blob: {} };
    },
  };
}

function reqFalso({ method = 'GET', rota, query = {}, body, headers = {}, json = true } = {}) {
  const ct = method === 'POST' && json ? { 'content-type': 'application/json' } : {};
  return {
    method,
    url: `/api/cms/${rota}`,
    query: { rota, ...query },
    body,
    headers: { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...ct, ...headers },
  };
}
function resFalso() {
  const r = { headers: {}, statusCode: 200, corpo: null };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (s) => { if (Buffer.isBuffer(s)) { r.bytes = s; return; } r.corpo = s ? JSON.parse(s) : null; };
  return r;
}

const SENHA = 'senha-bem-grande-1';
const TOKEN = 'token-de-instalacao';

function ambiente({ blob = true } = {}) {
  const redis = criarRedisFalso();
  const blobFalso = criarBlobFalso();
  const relogio = { t: Date.parse('2026-12-01T12:00:00Z') };
  const env = { CMS_SETUP_TOKEN: TOKEN, CADERNO_SALT: 'sal-teste', CMS_EMAILS_PERMITIDOS: '@hdl.test' };
  if (blob) env.BLOB_READ_WRITE_TOKEN = 'token-blob';
  const deps = { redis, env, agora: () => relogio.t, blob: blobFalso };
  const handler = criarHandlerCms(deps);
  const chamar = async (req) => {
    const res = resFalso();
    await handler(req, res);
    return res;
  };
  return { redis, blob: blobFalso, relogio, env, deps, chamar, segredos: new Map() };
}

// Conclui a 2ª etapa (TOTP) a partir da resposta de `entrar`/`instalar`. Avança o relógio 30 s
// antes de gerar o código, porque o mesmo passo não pode ser usado duas vezes (anti-replay).
async function concluirTotp(amb, etapa, email, headers = {}) {
  if (etapa.corpo.etapa === 'cadastrar-totp') amb.segredos.set(email, etapa.corpo.segredo);
  amb.relogio.t += 30 * 1000;
  const codigo = codigoTotp(amb.segredos.get(email), amb.relogio.t);
  return amb.chamar(reqFalso({ method: 'POST', rota: 'entrar-totp', body: { desafio: etapa.corpo.desafio, codigo }, headers }));
}

// Login completo (senha + código). Devolve a resposta final (com Set-Cookie quando dá certo).
async function logar(amb, email, senha = SENHA, headers = {}) {
  const e = await amb.chamar(reqFalso({ method: 'POST', rota: 'entrar', body: { email, senha }, headers }));
  if (e.statusCode !== 200) return e;
  return concluirTotp(amb, e, email.trim().toLowerCase(), headers);
}

const cookieDe = (res) => String(res.headers['set-cookie']).split(';')[0];

// Cria o admin pela instalação e devolve o cookie.
async function instalar(amb, extra = {}) {
  const r = await amb.chamar(reqFalso({
    method: 'POST', rota: 'instalar',
    body: { token: TOKEN, nome: 'Ana Admin', email: 'ana@hdl.test', senha: SENHA, ...extra },
  }));
  assert.equal(r.statusCode, 201);
  assert.equal(r.corpo.etapa, 'cadastrar-totp');
  const t = await concluirTotp(amb, r, extra.email || 'ana@hdl.test');
  assert.equal(t.statusCode, 200);
  return cookieDe(t);
}

// Cria outra pessoa (como admin) e devolve o cookie após o login.
async function criarELogar(amb, cookieAdmin, { email, papel, nome = 'Pessoa' }) {
  const c = await amb.chamar(reqFalso({
    method: 'POST', rota: 'usuarios', headers: { cookie: cookieAdmin, 'x-forwarded-for': '5.5.5.5' },
    body: { acao: 'criar', email, nome, papel, senha: SENHA },
  }));
  assert.equal(c.statusCode, 200);
  const l = await logar(amb, email, SENHA, { 'x-forwarded-for': `7.7.7.${email.length}` });
  assert.equal(l.statusCode, 200);
  return cookieDe(l);
}

const get = (amb, rota, cookie, query) => amb.chamar(reqFalso({ rota, query, headers: cookie ? { cookie } : {} }));
const post = (amb, rota, cookie, body, headers = {}) =>
  amb.chamar(reqFalso({ method: 'POST', rota, body, headers: { ...(cookie ? { cookie } : {}), ...headers } }));

const comTitulo = (titulo) => ({ ...PADRAO, site: { ...PADRAO.site, tituloAba: titulo } });

// ---------------------------------------------------------------------------

test('senha: gera e confere hash scrypt no formato esperado', async () => {
  const h = await gerarHashSenha('minha-senha-123');
  assert.match(h, /^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.equal(await conferirSenha('minha-senha-123', h), true);
  assert.equal(await conferirSenha('outra-senha', h), false);
  assert.equal(await conferirSenha('x', 'lixo'), false);
});

test('publico: sem Redis devolve o padrão com cache de CDN de 10 s', async () => {
  const handler = criarHandlerCms({ redis: null, env: {} });
  const res = resFalso();
  await handler(reqFalso({ rota: 'publico' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.revisao, null);
  assert.equal(res.corpo.documento.site.nome, PADRAO.site.nome);
  assert.equal(res.headers['cache-control'], 'public, max-age=0, must-revalidate');
  assert.match(res.headers['vercel-cdn-cache-control'], /^max-age=10,/);
});

test('publico: com conteúdo publicado usa s-maxage=30 e mescla com o padrão', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const p = await post(amb, 'publicar', cookie, { versao: 0, documento: comTitulo('Título novo') });
  assert.equal(p.statusCode, 200);
  const r = await get(amb, 'publico');
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.documento.site.tituloAba, 'Título novo');
  assert.equal(r.corpo.revisao, p.corpo.revisao);
  // Navegador sempre revalida (sem servir versão velha); só o CDN usa cache curto + reserva.
  assert.equal(r.headers['cache-control'], 'public, max-age=0, must-revalidate');
  assert.equal(r.headers['vercel-cdn-cache-control'], 'max-age=30, stale-while-revalidate=86400');
  assert.ok(!/stale-while-revalidate/.test(r.headers['cache-control']));
  assert.equal(r.headers['x-robots-tag'], undefined);
});

test('instalar: sem token no ambiente, token errado, ok e segunda vez', async () => {
  const sem = ambiente();
  delete sem.env.CMS_SETUP_TOKEN;
  const corpo = { token: TOKEN, nome: 'Ana', email: 'ana@hdl.test', senha: SENHA };
  assert.equal((await post(sem, 'instalar', null, corpo)).statusCode, 403);

  const amb = ambiente();
  assert.equal((await post(amb, 'instalar', null, { ...corpo, token: 'errado' })).statusCode, 403);
  const ok = await post(amb, 'instalar', null, corpo);
  assert.equal(ok.statusCode, 201);
  // Instalar não abre sessão: exige cadastrar o app autenticador primeiro.
  assert.equal(ok.headers['set-cookie'], undefined);
  assert.equal(ok.corpo.etapa, 'cadastrar-totp');
  assert.match(ok.corpo.segredo, /^[A-Z2-7]{32}$/);
  assert.match(ok.corpo.otpauth, /^otpauth:\/\/totp\/HDL%20CMS%3Aana%40hdl\.test\?secret=[A-Z2-7]{32}&issuer=HDL\+CMS/);
  assert.equal(ok.headers['cache-control'], 'no-store');
  assert.equal(ok.headers['x-robots-tag'], 'noindex');
  const t = await concluirTotp(amb, ok, 'ana@hdl.test');
  assert.equal(t.statusCode, 200);
  assert.equal(t.corpo.usuario.papel, 'administrador');
  assert.equal(t.corpo.usuario.senhaHash, undefined);
  assert.match(t.headers['set-cookie'], /^hdl_cms=[A-Za-z0-9_-]{43}; HttpOnly; Secure; SameSite=Strict; Path=\/api\/cms; Max-Age=28800$/);
  assert.equal((await post(amb, 'instalar', null, { ...corpo, email: 'outra@hdl.test' })).statusCode, 403);
});

test('instalar: valida senha curta e e-mail inválido', async () => {
  const amb = ambiente();
  assert.equal((await post(amb, 'instalar', null, { token: TOKEN, nome: 'Ana', email: 'ana@hdl.test', senha: 'curta' })).statusCode, 400);
  // E-mail inválido nunca está na lista de sócios.
  assert.equal((await post(amb, 'instalar', null, { token: TOKEN, nome: 'Ana', email: 'invalido', senha: SENHA })).statusCode, 403);
});

test('entrar: ok, senha errada, e-mail inexistente e sessão via cookie', async () => {
  const amb = ambiente();
  await instalar(amb);
  const senhaOk = await post(amb, 'entrar', null, { email: 'ANA@hdl.test ', senha: SENHA });
  assert.equal(senhaOk.statusCode, 200);
  assert.equal(senhaOk.corpo.etapa, 'totp'); // já cadastrou o app na instalação
  assert.equal(senhaOk.headers['set-cookie'], undefined);
  const ok = await concluirTotp(amb, senhaOk, 'ana@hdl.test');
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.usuario.email, 'ana@hdl.test');
  assert.ok(ok.corpo.usuario.permissoes.includes('usuarios.gerenciar'));

  const ruim = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: 'errada-errada' });
  assert.equal(ruim.statusCode, 401);
  assert.equal(ruim.corpo.erro, 'E-mail ou senha inválidos.');
  const nao = await post(amb, 'entrar', null, { email: 'ninguem@hdl.test', senha: 'errada-errada' });
  assert.equal(nao.statusCode, 401);
  assert.deepEqual(nao.corpo, ruim.corpo);

  const s = await get(amb, 'sessao', cookieDe(ok));
  assert.equal(s.statusCode, 200);
  assert.equal(s.corpo.usuario.nome, 'Ana Admin');
  assert.equal(s.corpo.midia, true);
});

test('sessao: sem cookie devolve 401 com configurado', async () => {
  const amb = ambiente();
  let r = await get(amb, 'sessao');
  assert.equal(r.statusCode, 401);
  assert.equal(r.corpo.configurado, false);
  await instalar(amb);
  r = await get(amb, 'sessao');
  assert.equal(r.statusCode, 401);
  assert.equal(r.corpo.configurado, true);
});

test('entrar: 5 falhas bloqueiam a conta por 15 min (mesmo com a senha certa)', async () => {
  const amb = ambiente();
  await instalar(amb);
  for (let i = 0; i < 5; i++) {
    const r = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: 'errada-errada' }, { 'x-forwarded-for': `9.9.9.${i}` });
    assert.equal(r.statusCode, 401);
  }
  const bloqueada = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA });
  assert.equal(bloqueada.statusCode, 401);
  amb.relogio.t += 16 * 60 * 1000;
  const liberada = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA });
  assert.equal(liberada.statusCode, 200);
});

test('entrar: 11ª tentativa do mesmo IP em 15 min retorna 429 com Retry-After', async () => {
  const amb = ambiente();
  for (let i = 0; i < 10; i++) {
    assert.equal((await post(amb, 'entrar', null, { email: `x${i}@hdl.test`, senha: 'qualquer-coisa' })).statusCode, 401);
  }
  const r = await post(amb, 'entrar', null, { email: 'x@hdl.test', senha: 'qualquer-coisa' });
  assert.equal(r.statusCode, 429);
  assert.ok(Number(r.headers['retry-after']) >= 1);
  // outro IP segue funcionando
  const outro = await post(amb, 'entrar', null, { email: 'x@hdl.test', senha: 'qualquer-coisa' }, { 'x-forwarded-for': '8.8.8.8' });
  assert.equal(outro.statusCode, 401);
});

test('rotas autenticadas: 401 sem cookie e 401 com cookie inválido', async () => {
  const amb = ambiente();
  await instalar(amb);
  assert.equal((await get(amb, 'rascunho')).statusCode, 401);
  assert.equal((await get(amb, 'usuarios', 'hdl_cms=' + 'a'.repeat(43))).statusCode, 401);
  assert.equal((await post(amb, 'sair', null, {})).statusCode, 401);
});

test('sair apaga o cookie e derruba a sessão', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const r = await post(amb, 'sair', cookie, {});
  assert.equal(r.statusCode, 200);
  assert.match(r.headers['set-cookie'], /Max-Age=0/);
  assert.equal((await get(amb, 'sessao', cookie)).statusCode, 401);
});

test('permissões: redator não publica (403) mas salva rascunho', async () => {
  const amb = ambiente();
  const admin = await instalar(amb);
  const redator = await criarELogar(amb, admin, { email: 'rita@hdl.test', papel: 'redator' });
  const pub = await post(amb, 'publicar', redator, { versao: 0, documento: comTitulo('x') });
  assert.equal(pub.statusCode, 403);
  const rasc = await post(amb, 'rascunho', redator, { versao: 0, documento: comTitulo('Rascunho da Rita') });
  assert.equal(rasc.statusCode, 200);
  assert.equal((await get(amb, 'usuarios', redator)).statusCode, 403);
  assert.equal((await get(amb, 'registro', redator)).statusCode, 403);
});

test('fluxo: rascunho -> 409 versão velha -> 422 inválido -> publicar -> publico reflete', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);

  let r = await get(amb, 'rascunho', cookie);
  assert.equal(r.corpo.versao, 0);
  assert.equal(r.corpo.temRascunho, false);
  assert.equal(r.corpo.publicado, null);

  r = await post(amb, 'rascunho', cookie, { versao: 0, documento: comTitulo('Primeiro'), mensagem: 'Ajuste do título' });
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.versao, 1);
  assert.match(r.corpo.revisao, /^r_[A-Za-z0-9_-]{12}$/);

  r = await post(amb, 'rascunho', cookie, { versao: 0, documento: comTitulo('Velho') });
  assert.equal(r.statusCode, 409);
  assert.equal(r.corpo.versaoAtual, 1);

  const invalido = { ...PADRAO, site: { ...PADRAO.site, tituloAba: 'x'.repeat(5000) } };
  r = await post(amb, 'rascunho', cookie, { versao: 1, documento: invalido });
  assert.equal(r.statusCode, 422);
  assert.ok(r.corpo.erros.length > 0);

  r = await get(amb, 'rascunho', cookie);
  assert.equal(r.corpo.temRascunho, true);
  assert.equal(r.corpo.documento.site.tituloAba, 'Primeiro');
  assert.equal(r.corpo.atualizadoPor, 'ana@hdl.test');

  // o site ainda não vê o rascunho
  assert.equal((await get(amb, 'publico')).corpo.documento.site.tituloAba, PADRAO.site.tituloAba);

  assert.equal((await post(amb, 'publicar', cookie, { versao: 0 })).statusCode, 409);
  r = await post(amb, 'publicar', cookie, { versao: 1, mensagem: 'No ar' });
  assert.equal(r.statusCode, 200);

  const pub = await get(amb, 'publico');
  assert.equal(pub.corpo.documento.site.tituloAba, 'Primeiro');
  assert.equal(pub.corpo.revisao, r.corpo.revisao);

  // rascunho apagado: o documento = publicado e a versão NÃO volta a 0 (contador monotônico)
  r = await get(amb, 'rascunho', cookie);
  assert.equal(r.corpo.versao, 2);
  assert.equal(r.corpo.temRascunho, false);
  assert.equal(r.corpo.publicado.revisao, pub.corpo.revisao);
});

test('publicar: 400 sem rascunho nem documento; 422 com documento inválido', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  assert.equal((await post(amb, 'publicar', cookie, { versao: 0 })).statusCode, 400);
  const invalido = { ...PADRAO, site: { ...PADRAO.site, tituloAba: 'x'.repeat(5000) } };
  assert.equal((await post(amb, 'publicar', cookie, { versao: 0, documento: invalido })).statusCode, 422);
});

test('mensagem de revisão acima de 300 caracteres é recusada', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const r = await post(amb, 'rascunho', cookie, { versao: 0, documento: PADRAO, mensagem: 'm'.repeat(301) });
  assert.equal(r.statusCode, 400);
});

test('revisoes, revisao e reverter (sem e com publicar)', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const a = await post(amb, 'publicar', cookie, { versao: 0, documento: comTitulo('A'), mensagem: 'versão A' });
  // Cópia antiga (versão 0) não desfaz a publicação de outra pessoa: 409.
  const velha = await post(amb, 'publicar', cookie, { versao: 0, documento: comTitulo('Velha') });
  assert.equal(velha.statusCode, 409);
  assert.equal(velha.corpo.versaoAtual, 1);
  const b = await post(amb, 'publicar', cookie, { versao: 1, documento: comTitulo('B'), mensagem: 'versão B' });
  assert.equal(b.statusCode, 200);

  let r = await get(amb, 'revisoes', cookie, { limite: '50' });
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.revisoes.length, 2);
  assert.equal(r.corpo.revisoes[0].id, b.corpo.revisao);
  assert.equal(r.corpo.revisoes[0].estado, 'publicada');
  assert.deepEqual(r.corpo.revisoes[0].secoes, ['site']);
  assert.equal(r.corpo.revisoes[0].documento, undefined);
  assert.equal(r.corpo.publicada, b.corpo.revisao);

  r = await get(amb, 'revisao', cookie, { id: a.corpo.revisao });
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.revisao.documento.site.tituloAba, 'A');
  assert.equal((await get(amb, 'revisao', cookie, { id: 'r_naoexiste000' })).statusCode, 404);
  assert.equal((await get(amb, 'revisao', cookie, { id: '../x' })).statusCode, 404);

  // reverter para rascunho
  r = await post(amb, 'reverter', cookie, { id: a.corpo.revisao });
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.versao, 3);
  assert.equal((await get(amb, 'rascunho', cookie)).corpo.documento.site.tituloAba, 'A');
  assert.equal((await get(amb, 'publico')).corpo.documento.site.tituloAba, 'B');

  // reverter e publicar direto
  r = await post(amb, 'reverter', cookie, { id: a.corpo.revisao, publicar: true });
  assert.equal(r.statusCode, 200);
  assert.ok(r.corpo.revisao && r.corpo.publicadoEm);
  assert.equal((await get(amb, 'publico')).corpo.documento.site.tituloAba, 'A');
  const lista = await get(amb, 'revisoes', cookie);
  assert.equal(lista.corpo.revisoes[0].estado, 'revertida');
  assert.equal(lista.corpo.revisoes[0].mensagem, `Revertido para ${a.corpo.revisao}`);
  assert.equal((await get(amb, 'rascunho', cookie)).corpo.temRascunho, false);

  assert.equal((await post(amb, 'reverter', cookie, { id: 'r_naoexiste000' })).statusCode, 404);
});

test('revisões são aparadas em 200 e as órfãs são apagadas', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  for (let i = 0; i < 203; i++) {
    const v = (await get(amb, 'rascunho', cookie)).corpo.versao;
    amb.relogio.t += 1000;
    const r = await post(amb, 'rascunho', cookie, { versao: v, documento: comTitulo(`t${i}`) }, { 'x-forwarded-for': `10.0.${Math.floor(i / 250)}.${i % 250}` });
    assert.equal(r.statusCode, 200);
  }
  assert.equal(await amb.redis.llen('cms:revisoes'), 200);
  const chavesRevisao = [...amb.redis.kv.keys()].filter((k) => k.startsWith('cms:revisao:'));
  assert.equal(chavesRevisao.length, 200);
});

test('descartar: 409 com versão errada e ok com a certa', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  await post(amb, 'rascunho', cookie, { versao: 0, documento: comTitulo('Descartável') });
  assert.equal((await post(amb, 'descartar', cookie, { versao: 0 })).statusCode, 409);
  assert.equal((await post(amb, 'descartar', cookie, { versao: 1 })).statusCode, 200);
  assert.equal((await get(amb, 'rascunho', cookie)).corpo.temRascunho, false);
});

test('usuarios: criar, listar sem dados sensíveis, não desativar o último admin nem a si mesmo', async () => {
  const amb = ambiente();
  const admin = await instalar(amb);
  const criado = await post(amb, 'usuarios', admin, { acao: 'criar', email: 'Edu@HDL.test', nome: 'Edu', papel: 'editor', senha: SENHA });
  assert.equal(criado.statusCode, 200);
  assert.equal(criado.corpo.usuario.email, 'edu@hdl.test');
  assert.equal(criado.corpo.usuario.senhaHash, undefined);
  assert.equal((await post(amb, 'usuarios', admin, { acao: 'criar', email: 'edu@hdl.test', nome: 'Edu', papel: 'editor', senha: SENHA })).statusCode, 409);
  assert.equal((await post(amb, 'usuarios', admin, { acao: 'criar', email: 'z@hdl.test', nome: 'Z', papel: 'dono', senha: SENHA })).statusCode, 400);
  assert.equal((await post(amb, 'usuarios', admin, { acao: 'criar', email: 'z@hdl.test', nome: 'Z', papel: 'editor', senha: 'curta' })).statusCode, 400);

  const lista = await get(amb, 'usuarios', admin);
  assert.equal(lista.statusCode, 200);
  assert.equal(lista.corpo.usuarios.length, 2);
  assert.ok(lista.corpo.papeis.administrador);
  const texto = JSON.stringify(lista.corpo);
  assert.ok(!texto.includes('senhaHash') && !texto.includes('scrypt$') && !texto.includes('falhas'));

  // a si mesmo / último admin ativo
  assert.equal((await post(amb, 'usuarios', admin, { acao: 'desativar', email: 'ana@hdl.test' })).statusCode, 400);
  assert.equal((await post(amb, 'usuarios', admin, { acao: 'atualizar', email: 'ana@hdl.test', papel: 'editor' })).statusCode, 400);
  assert.equal((await post(amb, 'usuarios', admin, { acao: 'atualizar', email: 'ninguem@hdl.test', nome: 'X' })).statusCode, 404);

  // com um segundo admin, é possível rebaixar o primeiro
  await post(amb, 'usuarios', admin, { acao: 'atualizar', email: 'edu@hdl.test', papel: 'administrador' });
  assert.equal((await post(amb, 'usuarios', admin, { acao: 'atualizar', email: 'ana@hdl.test', papel: 'editor' })).statusCode, 200);
});

test('usuarios: desativar derruba a sessão e impede o login; ativar libera', async () => {
  const amb = ambiente();
  const admin = await instalar(amb);
  const edu = await criarELogar(amb, admin, { email: 'edu@hdl.test', papel: 'editor' });
  assert.equal((await get(amb, 'sessao', edu)).statusCode, 200);

  assert.equal((await post(amb, 'usuarios', admin, { acao: 'desativar', email: 'edu@hdl.test' })).statusCode, 200);
  assert.equal((await get(amb, 'sessao', edu)).statusCode, 401);
  assert.equal((await post(amb, 'entrar', null, { email: 'edu@hdl.test', senha: SENHA })).statusCode, 401);

  assert.equal((await post(amb, 'usuarios', admin, { acao: 'ativar', email: 'edu@hdl.test' })).statusCode, 200);
  assert.equal((await post(amb, 'entrar', null, { email: 'edu@hdl.test', senha: SENHA })).statusCode, 200);
});

test('usuarios: trocar senha (admin) derruba as sessões da pessoa', async () => {
  const amb = ambiente();
  const admin = await instalar(amb);
  const edu = await criarELogar(amb, admin, { email: 'edu@hdl.test', papel: 'editor' });
  const r = await post(amb, 'usuarios', admin, { acao: 'senha', email: 'edu@hdl.test', senha: 'outra-senha-grande' });
  assert.equal(r.statusCode, 200);
  assert.equal((await get(amb, 'sessao', edu)).statusCode, 401);
  assert.equal((await post(amb, 'entrar', null, { email: 'edu@hdl.test', senha: 'outra-senha-grande' })).statusCode, 200);
});

test('senha: troca a própria senha exigindo a atual', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  assert.equal((await post(amb, 'senha', cookie, { senhaAtual: 'errada-errada', novaSenha: 'nova-senha-grande' })).statusCode, 400);
  assert.equal((await post(amb, 'senha', cookie, { senhaAtual: SENHA, novaSenha: 'curta' })).statusCode, 400);
  assert.equal((await post(amb, 'senha', cookie, { senhaAtual: SENHA, novaSenha: 'nova-senha-grande' })).statusCode, 200);
  assert.equal((await get(amb, 'sessao', cookie)).statusCode, 200); // a sessão atual continua
  assert.equal((await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA })).statusCode, 401);
  assert.equal((await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: 'nova-senha-grande' }, { 'x-forwarded-for': '6.6.6.6' })).statusCode, 200);
});

test('registro: lista as ações registradas, sem IP cru nem senha', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: 'errada-errada' });
  await post(amb, 'rascunho', cookie, { versao: 0, documento: comTitulo('R') });
  await post(amb, 'publicar', cookie, { versao: 1 });
  const r = await get(amb, 'registro', cookie, { limite: '100' });
  assert.equal(r.statusCode, 200);
  const acoes = r.corpo.itens.map((i) => i.acao);
  assert.deepEqual(acoes, ['publicar', 'rascunho', 'entrar-falha', 'entrar', '2fa-cadastrar', 'instalar']);
  assert.equal(r.corpo.itens.find((i) => i.acao === 'entrar-falha').detalhe, 'ana@hdl.test');
  const texto = JSON.stringify(r.corpo);
  assert.ok(!texto.includes('1.2.3.4') && !texto.includes('errada-errada') && !texto.includes('ipHash'));
  const limitado = await get(amb, 'registro', cookie, { limite: '2' });
  assert.equal(limitado.corpo.itens.length, 2);
});

test('Origin de outro host em POST retorna 403; mesmo host passa', async () => {
  const amb = ambiente();
  await instalar(amb);
  const corpo = { email: 'ana@hdl.test', senha: SENHA };
  assert.equal((await post(amb, 'entrar', null, corpo, { origin: 'https://evil.test' })).statusCode, 403);
  assert.equal((await post(amb, 'entrar', null, corpo, { origin: 'null' })).statusCode, 403);
  assert.equal((await post(amb, 'entrar', null, corpo, { origin: 'https://site.test' })).statusCode, 200);
});

test('Content-Type diferente de JSON em POST retorna 415', async () => {
  const amb = ambiente();
  const r = await amb.chamar(reqFalso({ method: 'POST', rota: 'entrar', body: '{}', headers: { 'content-type': 'text/plain' } }));
  assert.equal(r.statusCode, 415);
  const r2 = await amb.chamar(reqFalso({ method: 'POST', rota: 'entrar', body: '{}', json: false }));
  assert.equal(r2.statusCode, 415);
});

test('método errado retorna 405 com Allow; rota desconhecida 404; Redis ausente 503', async () => {
  const amb = ambiente();
  const m = await amb.chamar(reqFalso({ method: 'POST', rota: 'publico', body: {} }));
  assert.equal(m.statusCode, 405);
  assert.equal(m.headers.allow, 'GET');
  const u = await amb.chamar(reqFalso({ method: 'DELETE', rota: 'usuarios' }));
  assert.equal(u.statusCode, 405);
  assert.equal(u.headers.allow, 'GET, POST');
  assert.equal((await get(amb, 'nao-existe')).statusCode, 404);
  assert.equal((await get(amb, 'constructor')).statusCode, 404);

  const semRedis = criarHandlerCms({ redis: null, env: {} });
  const res = resFalso();
  await semRedis(reqFalso({ rota: 'sessao' }), res);
  assert.equal(res.statusCode, 503);
});

test('rota é lida do path quando req.query.rota não existe', async () => {
  const amb = ambiente();
  const r = await amb.chamar({ method: 'GET', url: '/api/cms/publico?x=1', headers: { host: 'site.test' } });
  assert.equal(r.statusCode, 200);
});

test('corpo JSON acima de 256 KB retorna 413', async () => {
  const amb = ambiente();
  const r = await post(amb, 'entrar', null, { email: 'a@b.cc', senha: 'x'.repeat(300 * 1024) });
  assert.equal(r.statusCode, 413);
});

test('erro inesperado vira 500 genérico', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  amb.redis.lrange = async () => { throw new Error('segredo interno'); };
  const r = await get(amb, 'revisoes', cookie);
  assert.equal(r.statusCode, 500);
  assert.ok(!JSON.stringify(r.corpo).includes('segredo'));
});

// ---- Mídia ----
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(16)]);
const AVIF = Buffer.concat([Buffer.alloc(4), Buffer.from('ftypavif'), Buffer.alloc(8)]);

const enviar = (amb, cookie, buf, { tipo = 'image/png', nome = 'Minha Foto Ção.PNG', cms = '1' } = {}) =>
  amb.chamar(reqFalso({
    method: 'POST', rota: 'midia', body: buf, json: false,
    headers: { cookie, 'content-type': tipo, ...(cms ? { 'x-cms': cms } : {}), 'x-nome-arquivo': encodeURIComponent(nome) },
  }));

test('midia: indisponível sem BLOB_READ_WRITE_TOKEN', async () => {
  const amb = ambiente({ blob: false });
  const cookie = await instalar(amb);
  const lista = await get(amb, 'midia', cookie);
  assert.equal(lista.statusCode, 200);
  assert.equal(lista.corpo.disponivel, false);
  assert.deepEqual(lista.corpo.itens, []);
  assert.equal((await enviar(amb, cookie, PNG)).statusCode, 503);
  assert.equal((await get(amb, 'sessao', cookie)).corpo.midia, false);
});

test('midia: recusa assinatura falsa, SVG, tipo fora da lista, sem X-CMS e acima de 4 MB', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  assert.equal((await enviar(amb, cookie, Buffer.from('MZ-um-exe-disfarcado'))).statusCode, 400);
  assert.equal((await enviar(amb, cookie, JPEG, { tipo: 'image/png' })).statusCode, 400);
  assert.equal((await enviar(amb, cookie, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), { tipo: 'image/svg+xml' })).statusCode, 415);
  assert.equal((await enviar(amb, cookie, PNG, { tipo: 'image/bmp' })).statusCode, 415);
  assert.equal((await enviar(amb, cookie, PNG, { cms: '' })).statusCode, 403);
  const grande = Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024)]);
  assert.equal((await enviar(amb, cookie, grande)).statusCode, 413);
  assert.equal(amb.blob.enviados.length, 0);
});

test('midia: tipo não-imagem retorna 415 e sem login 401', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const r = await amb.chamar(reqFalso({ method: 'POST', rota: 'midia', body: PNG, json: false, headers: { cookie, 'content-type': 'application/json', 'x-cms': '1' } }));
  assert.equal(r.statusCode, 415);
  assert.equal((await enviar(amb, null, PNG)).statusCode, 401);
});

test('midia: upload aceita png/jpeg/webp/gif/avif, higieniza o nome e lista', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const r = await enviar(amb, cookie, PNG, { nome: '../Minha Foto Ção!.PNG' });
  assert.equal(r.statusCode, 201);
  assert.equal(r.corpo.item.tipo, 'image/png');
  assert.equal(r.corpo.item.tamanho, PNG.length);
  assert.equal(r.corpo.item.nome, 'minha-foto-cao-.png');
  assert.equal(r.corpo.item.enviadoPor, 'ana@hdl.test');
  assert.match(r.corpo.item.url, /^https:\/\/blob\.test\/cms\//);
  const envio = amb.blob.enviados[0];
  assert.match(envio.caminho, /^cms\/\d+-minha-foto-cao-\.png$/);
  assert.deepEqual(envio.op, { access: 'public', contentType: 'image/png', addRandomSuffix: true });

  for (const [buf, tipo] of [[JPEG, 'image/jpeg'], [WEBP, 'image/webp'], [GIF, 'image/gif'], [AVIF, 'image/avif']]) {
    assert.equal((await enviar(amb, cookie, buf, { tipo })).statusCode, 201, tipo);
  }
  const lista = await get(amb, 'midia', cookie);
  assert.equal(lista.corpo.disponivel, true);
  assert.equal(lista.corpo.itens.length, 5);
  assert.ok((await get(amb, 'registro', cookie)).corpo.itens.some((i) => i.acao === 'midia-enviar'));
});

test('midia: upload em stream (sem req.body) também funciona', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const req = reqFalso({ method: 'POST', rota: 'midia', json: false, headers: { cookie, 'content-type': 'image/png', 'x-cms': '1' } });
  req[Symbol.asyncIterator] = async function* () { yield PNG.subarray(0, 10); yield PNG.subarray(10); };
  req.on = () => {};
  const res = resFalso();
  await criarHandlerCms(amb.deps)(req, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.corpo.item.tamanho, PNG.length);
});

test('midia: redator envia mas não remove; remover só aceita URLs da biblioteca', async () => {
  const amb = ambiente();
  const admin = await instalar(amb);
  const redator = await criarELogar(amb, admin, { email: 'rita@hdl.test', papel: 'redator' });
  const up = await enviar(amb, redator, PNG);
  assert.equal(up.statusCode, 201);
  const { url } = up.corpo.item;

  assert.equal((await post(amb, 'midia-remover', redator, { url })).statusCode, 403);
  assert.equal((await post(amb, 'midia-remover', admin, { url: 'https://evil.test/x.png' })).statusCode, 404);
  assert.deepEqual(amb.blob.removidos, []);

  const ok = await post(amb, 'midia-remover', admin, { url });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(amb.blob.removidos, [url]);
  assert.equal((await get(amb, 'midia', admin)).corpo.itens.length, 0);
  assert.equal((await post(amb, 'midia-remover', admin, { url })).statusCode, 404);
  assert.ok((await get(amb, 'registro', admin)).corpo.itens.some((i) => i.acao === 'midia-remover'));
});

// ---------------------------------------------------------------------------
// Segurança: verificação em duas etapas, lista de sócios e porta
// ---------------------------------------------------------------------------

test('totp: vetor oficial da RFC 6238 (SHA1) e base32', async () => {
  const { base32, deBase32, codigoDoPasso, conferirTotp } = await import('../_lib/cms/totp.js');
  const segredo = base32(Buffer.from('12345678901234567890'));
  assert.equal(segredo, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(deBase32(segredo).toString(), '12345678901234567890');
  // RFC 6238, T = 59 s -> 94287082 (8 dígitos); os 6 últimos são 287082.
  assert.equal(codigoDoPasso(segredo, 1), '287082');
  // T = 1111111109 -> 07081804 -> 081804
  assert.equal(codigoDoPasso(segredo, Math.floor(1111111109 / 30)), '081804');
  const agora = 59 * 1000;
  assert.equal(conferirTotp(segredo, '287082', agora), 1);
  assert.equal(conferirTotp(segredo, '287082', agora, 1), null, 'passo já usado (replay)');
  assert.equal(conferirTotp(segredo, '000000', agora), null);
  assert.equal(conferirTotp(segredo, 'abc', agora), null);
});

test('2 etapas: código errado 401, desafio esgota após 5 tentativas (410), replay recusado', async () => {
  const amb = ambiente();
  await instalar(amb);
  const e = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA });
  assert.equal(e.corpo.etapa, 'totp');
  for (let i = 0; i < 5; i++) {
    assert.equal((await post(amb, 'entrar-totp', null, { desafio: e.corpo.desafio, codigo: '000000' })).statusCode, 401);
  }
  amb.relogio.t += 30000;
  const codigoCerto = codigoTotp(amb.segredos.get('ana@hdl.test'), amb.relogio.t);
  assert.equal((await post(amb, 'entrar-totp', null, { desafio: e.corpo.desafio, codigo: codigoCerto })).statusCode, 410);
  assert.equal((await post(amb, 'entrar-totp', null, { desafio: 'inexistente', codigo: codigoCerto })).statusCode, 410);

  // Replay: o mesmo código (mesmo passo) não serve para um segundo login.
  // (outro IP: as tentativas de código também contam no limite de 10 por IP em 15 min)
  const ip = { 'x-forwarded-for': '4.4.4.4' };
  const e2 = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA }, ip);
  assert.equal((await post(amb, 'entrar-totp', null, { desafio: e2.corpo.desafio, codigo: codigoCerto }, ip)).statusCode, 200);
  const e3 = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA }, ip);
  assert.equal((await post(amb, 'entrar-totp', null, { desafio: e3.corpo.desafio, codigo: codigoCerto }, ip)).statusCode, 401);
});

test('2 etapas: desafio vencido (TTL de 5 min) responde 410', async () => {
  const { createHash } = await import('node:crypto');
  const amb = ambiente();
  await instalar(amb);
  const e = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA });
  // O Redis falso não expira chaves sozinho: apagar a chave simula o TTL vencido.
  await amb.redis.del(`cms:desafio:${createHash('sha256').update(e.corpo.desafio).digest('hex')}`);
  amb.relogio.t += 30000;
  const codigo = codigoTotp(amb.segredos.get('ana@hdl.test'), amb.relogio.t);
  assert.equal((await post(amb, 'entrar-totp', null, { desafio: e.corpo.desafio, codigo })).statusCode, 410);
});

test('2 etapas: zerar-2fa obriga a recadastrar e derruba as sessões', async () => {
  const amb = ambiente();
  const admin = await instalar(amb);
  const edu = await criarELogar(amb, admin, { email: 'edu@hdl.test', papel: 'editor' });
  let lista = await get(amb, 'usuarios', admin);
  assert.equal(lista.corpo.usuarios.find((u) => u.email === 'edu@hdl.test').doisFatores, true);
  assert.ok(!JSON.stringify(lista.corpo).includes(amb.segredos.get('edu@hdl.test')), 'segredo nunca sai na API');

  assert.equal((await post(amb, 'usuarios', admin, { acao: 'zerar-2fa', email: 'edu@hdl.test' })).statusCode, 200);
  assert.equal((await get(amb, 'sessao', edu)).statusCode, 401);
  lista = await get(amb, 'usuarios', admin);
  assert.equal(lista.corpo.usuarios.find((u) => u.email === 'edu@hdl.test').doisFatores, false);
  const e = await post(amb, 'entrar', null, { email: 'edu@hdl.test', senha: SENHA }, { 'x-forwarded-for': '3.3.3.3' });
  assert.equal(e.corpo.etapa, 'cadastrar-totp');
});

test('sócios: só e-mails de CMS_EMAILS_PERMITIDOS instalam, são criados, entram e mantêm sessão', async () => {
  const { emailPermitido } = await import('../_lib/cms/porta.js');
  const env = { CMS_EMAILS_PERMITIDOS: 'socio@empresa.com, @hdl.test' };
  assert.equal(emailPermitido('SOCIO@empresa.com', env), true);
  assert.equal(emailPermitido('outro@empresa.com', env), false);
  assert.equal(emailPermitido('qualquer@hdl.test', env), true);
  assert.equal(emailPermitido('x@hdl.test.evil.com', env), false);
  assert.equal(emailPermitido('socio@empresa.com', {}), false, 'sem a variável ninguém entra');

  const amb = ambiente();
  amb.env.CMS_EMAILS_PERMITIDOS = 'ana@hdl.test';
  assert.equal((await post(amb, 'instalar', null, { token: TOKEN, nome: 'Eva', email: 'eva@fora.test', senha: SENHA })).statusCode, 403);
  const admin = await instalar(amb);
  const criar = await post(amb, 'usuarios', admin, { acao: 'criar', email: 'eva@fora.test', nome: 'Eva', papel: 'editor', senha: SENHA });
  assert.equal(criar.statusCode, 400);
  assert.match(criar.corpo.erro, /CMS_EMAILS_PERMITIDOS/);

  // Removida da lista: a sessão aberta deixa de valer e o login responde igual a senha errada.
  amb.env.CMS_EMAILS_PERMITIDOS = 'outra@hdl.test';
  assert.equal((await get(amb, 'sessao', admin)).statusCode, 401);
  const r = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA });
  assert.equal(r.statusCode, 401);
  assert.equal(r.corpo.erro, 'E-mail ou senha inválidos.');
});

test('porta: com CMS_CHAVE_ACESSO, a API responde 404 sem o cookie de porta (exceto publico)', async () => {
  const { gerarPorta, portaValida, chaveConfere, COOKIE_PORTA } = await import('../_lib/cms/porta.js');
  const chave = 'k'.repeat(40);
  assert.equal(await chaveConfere(chave, chave), true);
  assert.equal(await chaveConfere('k'.repeat(39), chave), false);
  const agora = Date.parse('2026-12-01T12:00:00Z');
  const porta = await gerarPorta(chave, agora);
  assert.equal(await portaValida(porta, chave, agora), true);
  assert.equal(await portaValida(porta, 'z'.repeat(40), agora), false, 'outra chave');
  assert.equal(await portaValida(porta, chave, agora + 31 * 24 * 3600 * 1000), false, 'expirada');
  const adulterada = porta.slice(0, -1) + (porta.endsWith('A') ? 'B' : 'A');
  assert.equal(await portaValida(adulterada, chave, agora), false, 'adulterada');

  const amb = ambiente();
  amb.env.CMS_CHAVE_ACESSO = chave;
  assert.equal((await get(amb, 'publico')).statusCode, 200);
  const sem = await get(amb, 'sessao');
  assert.equal(sem.statusCode, 404);
  assert.equal(sem.corpo.erro, 'Rota não encontrada.');
  assert.equal((await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA })).statusCode, 404);
  const com = await get(amb, 'sessao', `${COOKIE_PORTA}=${await gerarPorta(chave, amb.relogio.t)}`);
  assert.equal(com.statusCode, 401);
  assert.equal(com.corpo.configurado, false);
});

test('rota vem só do caminho: ?rota=entrar em /api/cms/publico não troca de rota', async () => {
  const amb = ambiente();
  const res = await amb.chamar({ method: 'GET', url: '/api/cms/publico?rota=sessao', query: { rota: 'sessao' }, headers: { host: 'site.test' } });
  assert.equal(res.statusCode, 200);
  assert.ok(res.corpo.documento, 'respondeu a rota publico, não a sessao');
  const outra = await amb.chamar({ method: 'GET', url: '/api/cms/sessao/extra', query: { rota: 'sessao' }, headers: { host: 'site.test' } });
  assert.equal(outra.statusCode, 404);
});

test('produção sem CMS_CHAVE_ACESSO: API fechada (404), menos publico', async () => {
  const amb = ambiente();
  amb.env.VERCEL_ENV = 'production';
  assert.equal((await get(amb, 'sessao')).statusCode, 404);
  assert.equal((await get(amb, 'publico')).statusCode, 200);
});

test('publico: erro do Redis responde 503 sem cache (não troca o site pelo padrão)', async () => {
  const redisQuebrado = new Proxy({}, { get: () => async () => { throw new Error('upstash fora'); } });
  const handler = criarHandlerCms({ redis: redisQuebrado, env: {} });
  const res = resFalso();
  await handler(reqFalso({ rota: 'publico' }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('sessão tem duração máxima de 12h mesmo em uso contínuo', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  for (let h = 0; h < 11; h++) {
    amb.relogio.t += 60 * 60 * 1000;
    assert.equal((await get(amb, 'sessao', cookie)).statusCode, 200, `hora ${h + 1}`);
  }
  amb.relogio.t += 2 * 60 * 60 * 1000;
  assert.equal((await get(amb, 'sessao', cookie)).statusCode, 401);
});

test('2 etapas: 10 códigos errados em 24h bloqueiam a conta, mesmo vindo de IPs diferentes', async () => {
  const amb = ambiente();
  await instalar(amb);
  let ip = 0;
  const tentar = async (codigo) => {
    const h = { 'x-forwarded-for': `10.0.0.${ip++}` };
    const e = await post(amb, 'entrar', null, { email: 'ana@hdl.test', senha: SENHA }, h);
    return post(amb, 'entrar-totp', null, { desafio: e.corpo.desafio, codigo }, h);
  };
  for (let i = 0; i < 10; i++) assert.equal((await tentar('000000')).statusCode, 401);
  amb.relogio.t += 30000;
  const certo = await tentar(codigoTotp(amb.segredos.get('ana@hdl.test'), amb.relogio.t));
  assert.equal(certo.statusCode, 429, 'nem o código certo passa durante o bloqueio');
});

test('porta: link secreto grava o cookie assinado; chave errada recebe o mesmo 303 sem cookie', async () => {
  const chave = 'c'.repeat(48);
  // Sem Redis de propósito: a porta não depende dele.
  const handler = criarHandlerCms({ redis: null, env: { CMS_CHAVE_ACESSO: chave, VERCEL_ENV: 'production' } });
  const chamar = async (url, method = 'GET') => {
    const res = resFalso();
    res.end = () => {};
    await handler({ method, url, query: {}, headers: { host: 'site.test' } }, res);
    return res;
  };
  // A Vercel mantém o caminho original (/admin/...) ao reescrever para a função.
  for (const url of [`/admin/?acesso=${chave}`, `/admin?acesso=${chave}`, `/api/cms/porta?acesso=${chave}`]) {
    const r = await chamar(url);
    assert.equal(r.statusCode, 303, url);
    assert.equal(r.headers.location, '/admin/');
    assert.match(r.headers['set-cookie'], /^hdl_porta=\d+\.[A-Za-z0-9_-]+; HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=2592000$/);
  }
  for (const url of ['/admin/?acesso=errada', '/admin/?acesso=', '/admin/']) {
    const r = await chamar(url);
    assert.equal(r.statusCode, 303, url);
    assert.equal(r.headers['set-cookie'], undefined, url);
  }
  // Sem chave configurada: nunca emite cookie.
  const semChave = criarHandlerCms({ redis: null, env: {} });
  const res = resFalso();
  res.end = () => {};
  await semChave({ method: 'GET', url: `/admin/?acesso=${chave}`, query: {}, headers: { host: 'site.test' } }, res);
  assert.equal(res.headers['set-cookie'], undefined);
});

test('vercel.json: /admin só é servido com o cookie de porta; ?acesso vai para a função', async () => {
  const { readFile } = await import('node:fs/promises');
  const cfg = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const admin = cfg.rewrites.filter((r) => r.source.startsWith('/admin'));
  assert.ok(admin.length >= 4);
  for (const r of admin) {
    const cond = r.has?.[0];
    assert.ok(cond, `${r.source} sem condição: serviria o painel para qualquer um`);
    if (r.destination === '/index.html') assert.deepEqual(cond, { type: 'cookie', key: 'hdl_porta' });
    else assert.deepEqual([r.destination, cond], ['/api/cms/porta', { type: 'query', key: 'acesso' }]);
  }
  // A regra do ?acesso precisa vir antes da do cookie (a primeira que casa vence).
  const ultimaPorta = admin.map((r) => r.destination).lastIndexOf('/api/cms/porta');
  const primeiroPainel = admin.map((r) => r.destination).indexOf('/index.html');
  assert.ok(ultimaPorta < primeiroPainel);
  // Na Vercel, '/admin/:path*' NÃO casa com '/admin/' (barra final, destino do 303 da porta):
  // cada condição precisa das três fontes.
  for (const destino of ['/api/cms/porta', '/index.html']) {
    const fontes = admin.filter((r) => r.destination === destino).map((r) => r.source).sort();
    assert.deepEqual(fontes, ['/admin', '/admin/', '/admin/:path*'], destino);
  }
});

class BlobError extends Error {
  constructor(m) { super(`Vercel Blob: ${m}`); }
}
class BlobAccessError extends BlobError {
  constructor() { super('Access denied, please provide a valid token for this resource.'); }
}

test('midia: acesso negado no Blob vira 502 em português, sem expor o token', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  amb.blob.put = async () => { throw new BlobAccessError(); };
  const r = await enviar(amb, cookie, PNG);
  assert.equal(r.statusCode, 502);
  assert.match(r.corpo.erro, /O Vercel Blob recusou o acesso: confira o BLOB_READ_WRITE_TOKEN/);
  assert.ok(!JSON.stringify(r.corpo).includes('token-blob'));
  assert.equal((await get(amb, 'midia', cookie)).corpo.itens.length, 0);
});

test('midia: erro genérico do Blob vira 502 com o motivo', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  amb.blob.put = async () => { throw new BlobError('Bad request'); };
  const r = await enviar(amb, cookie, PNG);
  assert.equal(r.statusCode, 502);
  assert.equal(r.corpo.erro, 'O Vercel Blob recusou o envio: Bad request');
});

test('midia: loja privada refaz o envio como privado e serve pelo proxy só o que está na lista', async () => {
  const amb = ambiente();
  const cookie = await instalar(amb);
  const tentativas = [];
  amb.blob.put = async (caminho, buf, op) => {
    tentativas.push(op.access);
    if (op.access === 'public') throw new BlobError('Cannot use public access on a private store');
    const pathname = `${caminho}-xyz`;
    amb.blob.privados.set(pathname, buf);
    return { url: `https://blob.test/${pathname}`, pathname };
  };
  const r = await enviar(amb, cookie, PNG, { nome: 'foto.png' });
  assert.equal(r.statusCode, 201);
  assert.deepEqual(tentativas, ['public', 'private']);
  assert.equal(r.corpo.item.acesso, 'privado');
  assert.match(r.corpo.item.url, /^\/api\/cms\/midia-arquivo\?p=cms%2F\d+-foto\.png-xyz$/);

  const url = new URL(r.corpo.item.url, 'http://site.test');
  const ok = await amb.chamar(reqFalso({ rota: 'midia-arquivo', query: { p: url.searchParams.get('p') } }));
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers['content-type'], 'image/png');
  assert.equal(ok.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.deepEqual(ok.bytes, PNG);
  assert.equal(amb.blob.leituras[0].op.access, 'private');

  amb.blob.privados.set('cms/segredo.png', PNG);
  const fora = await amb.chamar(reqFalso({ rota: 'midia-arquivo', query: { p: 'cms/segredo.png' } }));
  assert.equal(fora.statusCode, 404);
  assert.equal((await amb.chamar(reqFalso({ rota: 'midia-arquivo' }))).statusCode, 404);

  const rem = await post(amb, 'midia-remover', cookie, { url: r.corpo.item.url });
  assert.equal(rem.statusCode, 200);
  assert.deepEqual(amb.blob.removidos, [r.corpo.item.pathname]);
});
