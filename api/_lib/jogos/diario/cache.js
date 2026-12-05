// Cabeçalhos de cache dos jogos diários (docs/jogos/diario/PLANO.md, D-13 e D-16).
// Nunca stale-while-revalidate. O s-maxage só existe em resposta 200; o chamador escolhe.
import { CACHE_COMUNIDADE_S } from '../../../../src/jogos/diario/contrato.js';
import { proximaVirada } from '../../../../src/jogos/diario/dia.js';

const SEM_CACHE = Object.freeze({ 'Cache-Control': 'no-store' });

/** Sem cache (erros, resultado, 409). */
export const semCache = () => ({ ...SEM_CACHE });

/**
 * Cache da CDN até a virada do dia de Brasília: s-maxage = segundos inteiros que faltam menos 1, de modo que a
 * entrada vence antes da meia-noite. Com menos de 1 segundo, no-store.
 * @param {number} agoraMs
 */
export function cacheAteAVirada(agoraMs) {
  const n = Math.floor((proximaVirada(agoraMs) - agoraMs) / 1000) - 1;
  return n >= 1 ? { 'Cache-Control': `public, max-age=0, s-maxage=${n}` } : semCache();
}

/** Cache da comunidade (D-16). */
export const cacheComunidade = () => ({ 'Cache-Control': `public, max-age=0, s-maxage=${CACHE_COMUNIDADE_S}` });
