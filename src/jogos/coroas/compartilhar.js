// @ts-check
// Texto de compartilhar de Coroas (docs/jogos/coroas/PLANO.md, CR-16): "👑 9×9 em 2:14", sem tabuleiro. A casca
// acrescenta o título, o número e o link.
import { TEXTOS } from './textos.js';

/**
 * @param {{ n: number }} conteudo
 * @param {import('../diario/contrato.js').FimDePartida | null} fim `valor` = segundos
 * @returns {string[]}
 */
export function linhasDoCompartilhar(conteudo, fim) {
  if (!fim || typeof fim.valor !== 'number') return [];
  return [TEXTOS.compartilhar(conteudo.n, fim.valor * 1000)];
}
