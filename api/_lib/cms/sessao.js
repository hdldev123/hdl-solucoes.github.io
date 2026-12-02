// Sessões do CMS: token aleatório no cookie HttpOnly; o Redis guarda só o SHA-256.
import { createHash, randomBytes } from 'node:crypto';
import { lerJson } from './registro.js';

export const COOKIE = 'hdl_cms';
export const TTL_SESSAO = 8 * 60 * 60; // 8h sem uso derrubam a sessão (deslizante)
export const DURACAO_MAXIMA_SESSAO = 12 * 60 * 60; // e nenhuma sessão vive mais de 12h, mesmo em uso

const hashDe = (token) => createHash('sha256').update(token).digest('hex');
const chaveSessao = (hash) => `cms:sessao:${hash}`;
const chaveConjunto = (email) => `cms:sessoes:${email}`;

export function lerCookie(req, nome = COOKIE) {
  const bruto = String(req.headers?.cookie || '');
  for (const par of bruto.split(';')) {
    const i = par.indexOf('=');
    if (i < 0) continue;
    if (par.slice(0, i).trim() === nome) return par.slice(i + 1).trim();
  }
  return null;
}

export function cookieSessao(token) {
  return `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/cms; Max-Age=${TTL_SESSAO}`;
}

export function cookieApagar() {
  return `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/api/cms; Max-Age=0`;
}

/** Cria a sessão e devolve o token cru (só vai para o cookie). */
export async function criarSessao(redis, email, agora = Date.now()) {
  const token = randomBytes(32).toString('base64url');
  const hash = hashDe(token);
  await redis.set(chaveSessao(hash), JSON.stringify({ email, criadoEm: new Date(agora).toISOString() }), { ex: TTL_SESSAO });
  await redis.sadd(chaveConjunto(email), hash);
  await redis.expire(chaveConjunto(email), DURACAO_MAXIMA_SESSAO);
  return token;
}

/**
 * Lê a sessão pelo cookie. Renova o TTL. O usuário precisa existir e estar ativo.
 * -> { usuario, hash } | null
 */
export async function lerSessao(redis, req, agora = Date.now()) {
  const token = lerCookie(req);
  if (!token || token.length < 20 || token.length > 100) return null;
  const hash = hashDe(token);
  const dados = lerJson(await redis.get(chaveSessao(hash)));
  if (!dados?.email) return null;
  const criado = Date.parse(dados.criadoEm);
  if (!Number.isFinite(criado) || agora - criado > DURACAO_MAXIMA_SESSAO * 1000) {
    await destruirSessao(redis, hash, dados.email);
    return null;
  }
  const usuario = lerJson(await redis.hget('cms:usuarios', dados.email));
  if (!usuario || usuario.ativo === false) {
    await destruirSessao(redis, hash, dados.email);
    return null;
  }
  await redis.expire(chaveSessao(hash), TTL_SESSAO);
  return { usuario, hash };
}

export async function destruirSessao(redis, hash, email) {
  await redis.del(chaveSessao(hash));
  if (email) await redis.srem(chaveConjunto(email), hash);
}

/** Derruba todas as sessões de um e-mail (opcionalmente preservando uma). */
export async function destruirSessoesDe(redis, email, { exceto } = {}) {
  const hashes = (await redis.smembers(chaveConjunto(email))) || [];
  for (const h of hashes) {
    if (h === exceto) continue;
    await destruirSessao(redis, h, email);
  }
}
