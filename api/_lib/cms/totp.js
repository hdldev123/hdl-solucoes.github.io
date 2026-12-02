// Verificação em duas etapas (TOTP, RFC 6238 / HOTP RFC 4226) sem dependências.
// Compatível com Google Authenticator, Microsoft Authenticator, 1Password, Authy etc.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const PASSO_S = 30;
const DIGITOS = 6;
const EMISSOR = 'HDL CMS';

export function base32(buf) {
  let bits = 0;
  let valor = 0;
  let saida = '';
  for (const byte of buf) {
    valor = ((valor << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      saida += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) saida += ALFABETO[(valor << (5 - bits)) & 31];
  return saida;
}

export function deBase32(texto) {
  const limpo = String(texto).toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let valor = 0;
  const bytes = [];
  for (const c of limpo) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) throw new Error('base32 inválido');
    valor = ((valor << 5) | i) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bytes.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Segredo novo de 160 bits em base32 (padrão dos apps autenticadores). */
export function gerarSegredo() {
  return base32(randomBytes(20));
}

export function passoDe(agora = Date.now()) {
  return Math.floor(agora / 1000 / PASSO_S);
}

export function codigoDoPasso(segredo, passo) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(passo));
  const hmac = createHmac('sha1', deBase32(segredo)).update(contador).digest();
  const inicio = hmac[hmac.length - 1] & 0x0f;
  const numero = (hmac.readUInt32BE(inicio) & 0x7fffffff) % 10 ** DIGITOS;
  return String(numero).padStart(DIGITOS, '0');
}

export function codigoTotp(segredo, agora = Date.now()) {
  return codigoDoPasso(segredo, passoDe(agora));
}

/**
 * Confere o código aceitando ±1 passo de relógio. Recusa passos já usados (anti-replay).
 * -> número do passo aceito | null
 */
export function conferirTotp(segredo, codigo, agora = Date.now(), ultimoPasso = -1) {
  const c = String(codigo ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const atual = passoDe(agora);
  for (const passo of [atual - 1, atual, atual + 1]) {
    if (passo <= ultimoPasso) continue;
    const esperado = Buffer.from(codigoDoPasso(segredo, passo));
    if (timingSafeEqual(esperado, Buffer.from(c))) return passo;
  }
  return null;
}

export function uriOtpauth(email, segredo) {
  const rotulo = encodeURIComponent(`${EMISSOR}:${email}`);
  const p = new URLSearchParams({ secret: segredo, issuer: EMISSOR, algorithm: 'SHA1', digits: String(DIGITOS), period: String(PASSO_S) });
  return `otpauth://totp/${rotulo}?${p.toString()}`;
}
