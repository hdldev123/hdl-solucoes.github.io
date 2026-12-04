// Sessão anônima dos jogos (docs/jogos/PLANO.md §5, C2): cookie hdl_jogos = <sid>.<hmac>.
// O sid é pseudônimo (128 bits aleatórios); nada de dado pessoal.
// Sem o segredo, a API recusa em produção e em prévia; só a máquina do dev usa o segredo de desenvolvimento (D21).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const NOME_COOKIE = 'hdl_jogos';
export const VALIDADE_SEGUNDOS = 180 * 24 * 60 * 60; // 180 dias
const SEGREDO_DEV = 'segredo-de-desenvolvimento-dos-jogos';
const RE_SID = /^[A-Za-z0-9_-]{22}$/;
let avisou = false;

export function emProducao(env = process.env) {
  return env.VERCEL_ENV === 'production';
}

/** Máquina do dev: sem VERCEL_ENV (npm run dev, testes) ou `vercel dev`. Só aí valem segredos e chaves de teste. */
export function emMaquinaLocal(env = process.env) {
  return !env.VERCEL_ENV || env.VERCEL_ENV === 'development';
}

/** Prefixo das chaves no Redis: produção usa "jogos"; os outros ambientes ficam separados (jogos-preview, jogos-local…). */
export function prefixoDoAmbiente(env = process.env) {
  return emProducao(env) ? 'jogos' : `jogos-${env.VERCEL_ENV || 'local'}`;
}

/** Segredo de assinatura; null fora da máquina do dev quando não configurado. */
export function segredoDaSessao(env = process.env) {
  if (env.JOGOS_SEGREDO_SESSAO) return env.JOGOS_SEGREDO_SESSAO;
  if (!emMaquinaLocal(env)) return null;
  if (!avisou) {
    avisou = true;
    console.warn('[jogos] JOGOS_SEGREDO_SESSAO ausente: usando segredo de desenvolvimento (configure na Vercel).');
  }
  return SEGREDO_DEV;
}

function assinar(sid, segredo) {
  return createHmac('sha256', segredo).update(`jogos:${sid}`).digest('base64url');
}

/** Lê os cookies do cabeçalho. @returns {Record<string, string>} */
export function lerCookies(req) {
  const bruto = String(req.headers?.cookie || '');
  const cookies = {};
  for (const parte of bruto.split(';')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    const nome = parte.slice(0, i).trim();
    if (nome && !(nome in cookies)) cookies[nome] = parte.slice(i + 1).trim();
  }
  return cookies;
}

/** sid do cookie, se a assinatura confere; senão null. */
export function lerSid(req, segredo) {
  const valor = lerCookies(req)[NOME_COOKIE];
  if (!valor || !segredo) return null;
  const [sid, assinatura, sobra] = valor.split('.');
  if (sobra !== undefined || !RE_SID.test(sid || '') || !assinatura) return null;
  const esperado = Buffer.from(assinar(sid, segredo));
  const recebido = Buffer.from(assinatura);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido) ? sid : null;
}

/** Cookie da sessão; reenviado a cada voto para vencer junto com os dados (180 dias após o último voto). */
export function cookieDaSessao(sid, segredo) {
  return `${NOME_COOKIE}=${sid}.${assinar(sid, segredo)}; Path=/api/jogos; Max-Age=${VALIDADE_SEGUNDOS}; HttpOnly; Secure; SameSite=Lax`;
}

/** Nova sessão: { sid, cookie } (o cookie vai no Set-Cookie). */
export function novaSessao(segredo, gerar = () => randomBytes(16).toString('base64url')) {
  const sid = gerar();
  return { sid, cookie: cookieDaSessao(sid, segredo) };
}

/** Chaves do Redis (C3) no prefixo do ambiente. */
export function criarChaves(prefixo = 'jogos') {
  return {
    prefixo,
    sessao: (sid) => `${prefixo}:ddo:s:${sid}`,
    escolhas: (sid) => `${prefixo}:ddo:s:${sid}:v`,
    votos: `${prefixo}:ddo:votos`,
    campeaDaSessao: (sid) => `${prefixo}:ddo:mm:s:${sid}`,
    vitorias: `${prefixo}:ddo:mm:vitorias`,
    totalMataMata: `${prefixo}:ddo:mm:total`,
  };
}
