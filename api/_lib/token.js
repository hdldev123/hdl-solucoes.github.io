// Tokens assinados (HMAC-SHA256) para confirmar/cancelar a newsletter e gerenciar preferências.
import { createHmac, timingSafeEqual } from 'node:crypto';

const PREFIXO = 'newsletter:v1:';
export const VALIDADE_MS = 48 * 60 * 60 * 1000; // assinar/cancelar
export const VALIDADE_LONGA_MS = 400 * 24 * 60 * 60 * 1000; // preferencias/desinteresse (vão em cada e-mail)
const ACOES = ['assinar', 'cancelar', 'preferencias', 'desinteresse'];
const ACOES_LONGAS = ['preferencias', 'desinteresse'];

function chave(env) {
  return env.CADERNO_SALT || 'hdl-caderno-sal-padrao';
}

function assinar(payloadB64, env) {
  return createHmac('sha256', chave(env)).update(PREFIXO + payloadB64).digest('base64url');
}

// `dados`: objeto pequeno opcional (ex.: { c: 'ia' } ou { p: {...} }), vai no payload como `d`.
export function gerarToken({ email, acao, agora = Date.now(), env = process.env, dados }) {
  const validade = ACOES_LONGAS.includes(acao) ? VALIDADE_LONGA_MS : VALIDADE_MS;
  const corpo = { e: email, a: acao, x: agora + validade };
  if (dados && typeof dados === 'object') corpo.d = dados;
  const payload = Buffer.from(JSON.stringify(corpo)).toString('base64url');
  return `${payload}.${assinar(payload, env)}`;
}

// -> { email, acao, dados } | { expirado: true } | null (inválido)
export function lerToken(token, agora = Date.now(), env = process.env) {
  if (typeof token !== 'string' || token.length > 1024) return null;
  const partes = token.split('.');
  if (partes.length !== 2) return null;
  const [payload, sig] = partes;
  const esperado = Buffer.from(assinar(payload, env));
  const recebido = Buffer.from(sig);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return null;
  let corpo;
  try {
    corpo = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!corpo || typeof corpo.e !== 'string' || !ACOES.includes(corpo.a) || typeof corpo.x !== 'number') return null;
  if (agora > corpo.x) return { expirado: true };
  const dados = corpo.d && typeof corpo.d === 'object' && !Array.isArray(corpo.d) ? corpo.d : {};
  return { email: corpo.e, acao: corpo.a, dados };
}
