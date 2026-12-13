// @ts-check
// Texto de compartilhar do Termômetro (docs/jogos/termometro/PLANO.md, TM-16): o resultado e a contagem de palpites por temperatura,
// sem nenhuma palavra. A casca acrescenta o título do jogo, o número e o link.
import { EMOJIS, temperaturaDa } from './temperatura.js';
import { TEXTOS } from './textos.js';

/** Ordem das temperaturas no texto, da mais quente à mais fria (o acerto não entra). */
const ORDEM = /** @type {const} */ (['fervendo', 'muito-quente', 'quente', 'morno', 'frio', 'gelado']);

/**
 * Quantos palpites caíram em cada temperatura, sem contar o acerto.
 * @param {readonly number[]} ids @param {(id: number) => number} posicaoDe
 * @returns {Record<string, number>}
 */
export function contarPorTemperatura(ids, posicaoDe) {
  /** @type {Record<string, number>} */
  const contagem = Object.fromEntries(ORDEM.map((t) => [t, 0]));
  for (const id of ids) {
    const t = temperaturaDa(posicaoDe(id));
    if (t !== 'acertou') contagem[t] += 1;
  }
  return contagem;
}

/**
 * @param {{ ids: readonly number[], dicas: number, venceu: boolean, posicaoDe: (id: number) => number }} p
 * @returns {string[]}
 */
export function linhasDoCompartilhar({ ids, dicas, venceu, posicaoDe }) {
  const contagem = contarPorTemperatura(ids, posicaoDe);
  const faixas = ORDEM.filter((t) => contagem[t] > 0).map((t) => `${EMOJIS[t]} ${contagem[t]}`);
  const resultado = venceu ? TEXTOS.compartilhar.venceu(ids.length, dicas) : TEXTOS.compartilhar.perdeu(ids.length);
  return faixas.length > 0 ? [resultado, faixas.join(' · ')] : [resultado];
}
