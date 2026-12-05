// @ts-check
// Modo do dia dos jogos diários (docs/jogos/diario/PLANO.md, D-08, D-09 e tabela da seção 4.3).
// Falha fechada: `VERCEL_ENV` ausente, vazio ou diferente de `preview` e `development` vale produção e nunca entra em ensaio.
import { diasEntre, numeroDoDesafio } from '../../../../src/jogos/diario/dia.js';
import { chaveDasFilas } from './chaves.js';

/** Dia de referência do número no ensaio (seção 4.3). */
export const BASE_ENSAIO = '2026-01-01';

/** @typedef {'pausado' | 'antes' | 'ensaio' | 'real'} ModoDoDia */

/**
 * Ambiente da requisição. Só `development` é a máquina do dev e só `preview` é prévia; `VERCEL_ENV` ausente,
 * vazio ou desconhecido é produção (falha fechada). Testes e simulações passam `VERCEL_ENV: 'development'`.
 * @param {Record<string, string | undefined>} [env]
 * @returns {'producao' | 'previa' | 'local'}
 */
export function ambienteDoServidor(env = process.env) {
  const v = env.VERCEL_ENV;
  if (v === 'development') return 'local';
  if (v === 'preview') return 'previa';
  return 'producao';
}

/**
 * Slugs pausados em `JOGOS_PAUSADOS` (separados por vírgula).
 * @param {Record<string, string | undefined>} [env]
 * @returns {string[]}
 */
export function jogosPausados(env = process.env) {
  return String(env.JOGOS_PAUSADOS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Decide o modo do dia (tabela da seção 4.3).
 * @param {{
 *   env?: Record<string, string | undefined>, dia: string, estreia: string | null,
 *   inicioDoModulo?: string | null, slug: string,
 * }} p `inicioDoModulo` (quando não é null) vale só para este jogo e vence a estreia conjunta
 * @returns {{ modo: ModoDoDia, inicio: string | null, comecaEm: string | null }}
 *   `inicio` = dia 1 do jogo (ou null); `comecaEm` = quando começa, para o modo `antes`
 */
export function modoDoDia({ env = process.env, dia, estreia, inicioDoModulo = null, slug }) {
  const inicio = inicioDoModulo ?? estreia ?? null;
  const comecaEm = inicio;
  if (jogosPausados(env).includes(slug)) return { modo: 'pausado', inicio, comecaEm };
  const antes = inicio === null || dia < inicio;
  const ambiente = ambienteDoServidor(env);
  if (ambiente === 'producao') return { modo: antes ? 'antes' : 'real', inicio, comecaEm };
  if (antes) return { modo: 'ensaio', inicio, comecaEm };
  if (ambiente === 'previa') return { modo: 'real', inicio, comecaEm };
  // Máquina do dev, depois da estreia: fila real só com a chave; sem ela, o exemplo (como o PA).
  return { modo: chaveDasFilas(env) ? 'real' : 'ensaio', inicio, comecaEm };
}

/**
 * Número do desafio. Real: dias desde o início + 1. Ensaio de fila de exemplo com `diasExemplo` dias:
 * (dias desde 2026-01-01 mod diasExemplo) + 1. Ensaio gerado (`diasExemplo` null): dias desde 2026-01-01 + 1.
 * @param {{ modo: ModoDoDia, inicio: string | null, dia: string, diasExemplo?: number | null }} p
 * @returns {number}
 */
export function numeroNoModo({ modo, inicio, dia, diasExemplo = null }) {
  if (modo === 'real' && inicio) return numeroDoDesafio(inicio, dia);
  const desde = diasEntre(BASE_ENSAIO, dia);
  if (diasExemplo && diasExemplo > 0) return (((desde % diasExemplo) + diasExemplo) % diasExemplo) + 1;
  return desde + 1;
}
