// @ts-check
// Pistas de um palpite em relação à cidade do dia (docs/jogos/rumo-certo/PLANO.md, RC-06 e RC-07). Puro; roda só no aparelho.
import { distanciaKm, numeroDaRegiao, rumo, setorDoRumo } from './geo.js';

/**
 * @typedef {import('./tabela.js').Municipio} Municipio
 * @typedef {{
 *   acertou: boolean, distancia: number, setor: number, mesmoEstado: boolean, mesmaRegiao: boolean,
 *   populacao: 'mais' | 'menos' | 'igual', litoral: boolean, mesmoLitoral: boolean
 * }} Pistas
 *   `populacao` diz se a cidade do dia tem mais, menos ou a mesma população que o palpite; `litoral` é o do palpite
 */

/**
 * @param {Municipio} palpite
 * @param {Municipio} alvo cidade do dia
 * @returns {Pistas}
 */
export function pistasDoPalpite(palpite, alvo) {
  const acertou = palpite.codigo === alvo.codigo;
  return {
    acertou,
    distancia: acertou ? 0 : distanciaKm(palpite.lat, palpite.lon, alvo.lat, alvo.lon),
    setor: acertou ? 0 : setorDoRumo(rumo(palpite.lat, palpite.lon, alvo.lat, alvo.lon)),
    mesmoEstado: palpite.uf === alvo.uf,
    mesmaRegiao: numeroDaRegiao(palpite.codigo) === numeroDaRegiao(alvo.codigo),
    populacao: alvo.pop > palpite.pop ? 'mais' : alvo.pop < palpite.pop ? 'menos' : 'igual',
    litoral: palpite.litoral,
    mesmoLitoral: palpite.litoral === alvo.litoral,
  };
}
