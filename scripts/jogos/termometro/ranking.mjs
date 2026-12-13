// @ts-check
// Ranking do dia (docs/jogos/termometro/PLANO.md, seção 2.6): similaridade do cosseno entre o vetor da secreta e o de cada
// palavra, em ordem decrescente, empate pelo menor id. A secreta é sempre a posição 1. Roda só no script, fora do site.
import { codificarRanking } from '../../../src/jogos/termometro/regras.js';

/**
 * Normaliza cada linha da matriz (comprimento 1). Linha nula fica nula.
 * @param {Float32Array} matriz @param {number} total @param {number} dims
 */
export function normalizarVetores(matriz, total, dims) {
  for (let i = 0; i < total; i++) {
    let n = 0;
    for (let d = 0; d < dims; d++) n += matriz[i * dims + d] ** 2;
    n = Math.sqrt(n) || 1;
    for (let d = 0; d < dims; d++) matriz[i * dims + d] /= n;
  }
  return matriz;
}

/**
 * @param {Float32Array} vetores matriz normalizada, `total` x `dims`
 * @param {number} total @param {number} dims @param {number} secreta id da palavra secreta
 * @returns {{ posicao: Uint16Array, ordem: Uint32Array, similaridade: Float64Array, ranking: string }}
 *   `posicao[id]` de 1 a total; `ordem[k]` = id da posição k + 1; `ranking` = texto da fila
 */
export function rankingDoDia(vetores, total, dims, secreta) {
  if (!Number.isInteger(secreta) || secreta < 0 || secreta >= total) throw new Error('palavra secreta fora do vocabulário');
  const similaridade = new Float64Array(total);
  const base = secreta * dims;
  for (let i = 0; i < total; i++) {
    let a = 0;
    for (let d = 0; d < dims; d++) a += vetores[base + d] * vetores[i * dims + d];
    similaridade[i] = a;
  }
  similaridade[secreta] = Infinity; // a secreta é sempre a primeira, mesmo com vetor repetido
  const ordem = Uint32Array.from({ length: total }, (_, i) => i).sort((a, b) => similaridade[b] - similaridade[a] || a - b);
  const posicao = new Uint16Array(total);
  ordem.forEach((id, k) => { posicao[id] = k + 1; });
  return { posicao, ordem, similaridade, ranking: codificarRanking(posicao) };
}
