// @ts-check
// Chave única das filas e semente secreta dos jogos gerados (docs/jogos/diario/PLANO.md, D-06, D-07 e seção 4.8).
// Uma chave (JOGOS_CHAVE_FILAS) serve a todos os jogos; o rótulo de cada jogo separa os usos por AAD e por HKDF.
import { createHash, createHmac, hkdfSync } from 'node:crypto';
import { diaValido } from '../../../../src/jogos/diario/dia.js';
import { chaveValida } from './cifra.js';

export const VARIAVEL_CHAVE_FILAS = 'JOGOS_CHAVE_FILAS';

/**
 * Chave de ensaio: pública e fixa, só para o conteúdo de ensaio e a máquina do dev sem chave.
 * A produção nunca a usa para conteúdo real.
 */
export const CHAVE_ENSAIO = createHash('sha256').update('hdl-jogos:chave-de-ensaio:publica:v1').digest('base64');

/** Dados autenticados da fila de um jogo (D-06). @param {string} slug */
export function aadDaFila(slug) {
  if (typeof slug !== 'string' || slug === '') throw new Error('slug obrigatório.');
  return `${slug}:fila:v1`;
}

/**
 * A chave das filas no ambiente, ou null se ausente. Não confere o formato: use `chaveValida`.
 * @param {Record<string, string | undefined>} [env]
 * @returns {string | null}
 */
export function chaveDasFilas(env = process.env) {
  const v = env[VARIAVEL_CHAVE_FILAS];
  return typeof v === 'string' && v !== '' ? v : null;
}

/**
 * Semente secreta do dia de um jogo gerado (D-07):
 * HMAC-SHA256(HKDF-SHA256(chave, info = "hdl-jogos:semente:<slug>:<real|ensaio>:v1"), "<dia>"), 32 bytes.
 * No ensaio a chave informada é ignorada e vale `CHAVE_ENSAIO`.
 * @param {{ chave?: string | null, slug: string, dia: string, ensaio: boolean }} p
 * @returns {Buffer}
 */
export function sementeDoDia({ chave, slug, dia, ensaio }) {
  if (typeof slug !== 'string' || slug === '') throw new Error('slug obrigatório.');
  if (!diaValido(dia)) throw new Error('dia inválido.');
  const usada = ensaio ? CHAVE_ENSAIO : chave;
  if (!chaveValida(usada)) throw new Error('Chave inválida: use base64 de 32 bytes.');
  const info = `hdl-jogos:semente:${slug}:${ensaio ? 'ensaio' : 'real'}:v1`;
  const subchave = Buffer.from(hkdfSync('sha256', Buffer.from(/** @type {string} */ (usada), 'base64'), Buffer.alloc(0), info, 32));
  return createHmac('sha256', subchave).update(dia, 'utf8').digest();
}
