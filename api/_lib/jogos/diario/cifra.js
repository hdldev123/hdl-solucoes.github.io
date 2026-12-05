// @ts-check
// Cifra das filas dos jogos diários (docs/jogos/diario/PLANO.md, seção 4.8): AES-256-GCM com node:crypto.
// O repositório é público; a fila só vai para ele cifrada. O AAD (rótulo do jogo) é obrigatório:
// ele amarra a fila ao jogo, e uma fila de um jogo não decifra com o rótulo de outro.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const BYTES_CHAVE = 32;
const BYTES_IV = 12;
const BYTES_TAG = 16;
/** Base64 estrito (com preenchimento), usado também pela validação do módulo de fila. */
export const RE_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** @typedef {{ iv: string, tag: string, dados: string }} Cifra   base64 */

/** Chave nova: 32 bytes aleatórios em base64. */
export function gerarChave() {
  return randomBytes(BYTES_CHAVE).toString('base64');
}

/** @param {unknown} chaveB64 @returns {boolean} base64 que decodifica em exatamente 32 bytes */
export function chaveValida(chaveB64) {
  if (typeof chaveB64 !== 'string' || !RE_BASE64.test(chaveB64)) return false;
  return Buffer.from(chaveB64, 'base64').length === BYTES_CHAVE;
}

/** @param {string} chaveB64 */
function lerChave(chaveB64) {
  if (!chaveValida(chaveB64)) throw new Error('Chave inválida: use base64 de 32 bytes.');
  return Buffer.from(chaveB64, 'base64');
}

/** @param {unknown} aad */
function lerAad(aad) {
  if (typeof aad !== 'string' || aad === '') throw new Error('AAD obrigatório: informe o rótulo do jogo.');
  return Buffer.from(aad, 'utf8');
}

/**
 * @param {string} texto
 * @param {string} chaveB64
 * @param {string} aad rótulo autenticado (obrigatório)
 * @returns {Cifra}
 */
export function cifrar(texto, chaveB64, aad) {
  const chave = lerChave(chaveB64);
  const rotulo = lerAad(aad);
  const iv = randomBytes(BYTES_IV);
  const cifra = createCipheriv('aes-256-gcm', chave, iv);
  cifra.setAAD(rotulo);
  const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
  return {
    iv: iv.toString('base64'),
    tag: cifra.getAuthTag().toString('base64'),
    dados: dados.toString('base64'),
  };
}

/**
 * Lança se a chave, o AAD ou os dados não conferem.
 * @param {Cifra} cifra
 * @param {string} chaveB64
 * @param {string} aad rótulo autenticado (obrigatório)
 * @returns {string}
 */
export function decifrar(cifra, chaveB64, aad) {
  const chave = lerChave(chaveB64);
  const rotulo = lerAad(aad);
  const iv = Buffer.from(String(cifra?.iv), 'base64');
  const tag = Buffer.from(String(cifra?.tag), 'base64');
  if (iv.length !== BYTES_IV || tag.length !== BYTES_TAG) throw new Error('Cifra inválida: iv ou tag com tamanho errado.');
  const decifra = createDecipheriv('aes-256-gcm', chave, iv);
  decifra.setAAD(rotulo);
  decifra.setAuthTag(tag);
  return Buffer.concat([decifra.update(Buffer.from(String(cifra.dados), 'base64')), decifra.final()]).toString('utf8');
}
