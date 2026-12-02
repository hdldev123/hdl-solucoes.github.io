// Hash de senha com scrypt (node:crypto). Formato: scrypt$N$r$p$salHex$hashHex
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const N = 16384;
const R = 8;
const P = 1;
const TAM = 64;

function derivar(senha, sal, n, r, p, tam) {
  return new Promise((resolve, reject) => {
    scrypt(String(senha), sal, tam, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, chave) => (e ? reject(e) : resolve(chave)));
  });
}

export async function gerarHashSenha(senha) {
  const sal = randomBytes(16);
  const hash = await derivar(senha, sal, N, R, P, TAM);
  return `scrypt$${N}$${R}$${P}$${sal.toString('hex')}$${hash.toString('hex')}`;
}

export async function conferirSenha(senha, armazenado) {
  const partes = String(armazenado || '').split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, n, r, p, salHex, hashHex] = partes;
  const esperado = Buffer.from(hashHex, 'hex');
  if (!esperado.length || !salHex) return false;
  try {
    const obtido = await derivar(senha, Buffer.from(salHex, 'hex'), Number(n), Number(r), Number(p), esperado.length);
    return obtido.length === esperado.length && timingSafeEqual(obtido, esperado);
  } catch {
    return false;
  }
}

// Hash descartável: usado quando o e-mail não existe, só para gastar o mesmo tempo de scrypt.
export const HASH_FALSO = `scrypt$${N}$${R}$${P}$${'00'.repeat(16)}$${'00'.repeat(TAM)}`;
