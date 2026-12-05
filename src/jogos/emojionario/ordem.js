// @ts-check
// Ordem das 4 opções na tela (EM-04): por aparelho e por desafio. O gerador já sorteou a ordem do conteúdo; aqui o
// aparelho embaralha de novo, para "é a terceira" não circular entre amigos. Puro: recebe a semente.
import { embaralhar } from '../diario/embaralhar.js';

/**
 * Índices 0 a 3 (da ordem do gerador) na ordem em que aparecem na tela.
 * @param {number} semente semente do aparelho (`lerSementeDoJogo('em')`)
 * @param {number} numero número do desafio
 * @returns {number[]}
 */
export function ordemDasOpcoes(semente, numero) {
  return embaralhar([0, 1, 2, 3], semente, numero);
}
