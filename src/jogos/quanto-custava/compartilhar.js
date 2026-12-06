// @ts-check
// Texto de compartilhar do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, QC-12): uma frase e uma linha de setas.
// Sem spoiler: não leva preço, enunciado nem valor chutado.
import { dicaDoChute } from './regras.js';

const SINAL = { acertou: '✅', mais_caro: '⬆️', mais_barato: '⬇️' };

/**
 * @param {{ chutes: readonly number[], preco: number, fim: { codigo: string } | null }} p
 * @returns {string[]}
 */
export function linhasDoCompartilhar({ chutes, preco, fim }) {
  const acertou = fim !== null && fim.codigo !== 'x';
  const frase = acertou ? `Acertei no ${chutes.length}º chute` : `Não acertei em ${chutes.length} chutes`;
  return [frase, chutes.map((c) => SINAL[dicaDoChute(c, preco)]).join('')];
}
