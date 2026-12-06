// @ts-check
// Texto de compartilhar do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, RC-16): "N/6" ou "X/6" e uma linha por palpite, com a seta
// da direção e a distância. O acerto vira 🎯. Sem spoiler: não leva nome de município.
import { MAX_PALPITES } from './regras.js';
import { formatarKm } from './textos.js';

const SETAS = ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️'];

/**
 * @param {{ palpites: readonly import('./pistas.js').Pistas[], fim: { codigo: string } | null }} p
 * @returns {string[]}
 */
export function linhasDoCompartilhar({ palpites, fim }) {
  const acertou = fim !== null && fim.codigo !== 'x';
  // O placar sai do código de fim (1 a 6 ou x), não da quantidade de linhas.
  const placar = `${acertou ? fim.codigo : 'X'}/${MAX_PALPITES}`;
  return [placar, ...palpites.map((p) => (p.acertou ? '🎯' : `${SETAS[p.setor] ?? ''} ${formatarKm(p.distancia)}`))];
}
