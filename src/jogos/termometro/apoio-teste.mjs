// Apoio dos testes do Termômetro. Não é um teste (o nome não termina em .test.mjs). Só dados inventados: o ranking é uma
// permutação sorteada e não tem relação com nenhum modelo nem com a fila real. O vocabulário só empresta o total do arquivo
// de informações (13.641 na versão 1, 72 na versão 0 do exemplo).
import { VOCABULARIOS } from './vocabulario-info.gerado.js';
import { codificarRanking } from './regras.js';
import { mulberry32 } from '../disco-de-ouro/embaralhar.js';

/**
 * Conteúdo inventado de um dia: `posicao[id]` é uma permutação sorteada de 1 a `total`.
 * @param {number} semente @param {number} [vocab]
 */
export function conteudoSorteado(semente, vocab = 1) {
  const total = VOCABULARIOS[vocab].total;
  const sorteio = mulberry32(semente);
  const ordem = Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
  }
  const posicao = new Uint16Array(total);
  ordem.forEach((id, k) => { posicao[id] = k + 1; });
  return { vocab, total, ranking: codificarRanking(posicao), ordem, posicao };
}
