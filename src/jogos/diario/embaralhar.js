// @ts-check
// Ordem de itens no aparelho nos jogos diários: mesma semente + mesmo número do desafio = mesma ordem.
// Reaproveita o embaralhamento do Disco de Ouro; a semente é por jogo (hdl-jogos:<sigla>:semente).
import { chaveLocal } from './contrato.js';
import { lerJson, gravarJson } from '../disco-de-ouro/progresso.js';
import { novaSemente } from '../disco-de-ouro/embaralhar.js';

export { embaralhar } from '../disco-de-ouro/embaralhar.js';

/** Semente do aparelho para o jogo; cria e guarda uma na primeira vez. @param {string} sigla @param {Storage | null} [armazenamento] */
export function lerSementeDoJogo(sigla, armazenamento) {
  const chave = chaveLocal(sigla, 'semente');
  const args = armazenamento === undefined ? [] : [armazenamento];
  const atual = lerJson(chave, ...args);
  if (Number.isInteger(atual) && atual >= 0 && atual <= 0xffffffff) return /** @type {number} */ (atual);
  const nova = novaSemente();
  gravarJson(chave, nova, ...args);
  return nova;
}
