// @ts-check
// Ordem das 4 opções no aparelho (PLANO 4.7, PA-D6): mesma semente + mesmo desafio = mesma ordem.
import { CHAVES_LOCAIS } from './contrato.js';
import { embaralhar, novaSemente } from '../disco-de-ouro/embaralhar.js';
import { lerJson, gravarJson } from '../disco-de-ouro/progresso.js';

/** O número do desafio faz o papel do ano. @template T @param {T[]} opcoes @param {number} semente @param {number} numero */
export function ordenarParaAparelho(opcoes, semente, numero) {
  return embaralhar(opcoes, semente, numero);
}

/** @param {Storage | null} [armazenamento] */
export function lerSementePA(armazenamento) {
  const args = armazenamento === undefined ? [] : [armazenamento];
  const atual = lerJson(CHAVES_LOCAIS.semente, ...args);
  if (Number.isInteger(atual) && atual >= 0 && atual <= 0xffffffff) return /** @type {number} */ (atual);
  const nova = novaSemente();
  gravarJson(CHAVES_LOCAIS.semente, nova, ...args);
  return nova;
}
