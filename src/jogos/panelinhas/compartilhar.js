// @ts-check
// Texto de compartilhar da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 8): a grade de cores das tentativas,
// sem palavra nem tema. A casca acrescenta o título, o número e o link.
import { nivelDaPalavra } from './regras.js';
import { NIVEIS_VISUAIS, TEXTOS } from './textos.js';

/** @param {unknown} jogada @returns {number[] | null} os índices na ordem do toque */
function palavrasDaJogada(jogada) {
  const p = jogada && typeof jogada === 'object' ? /** @type {{ palavras?: unknown }} */ (jogada).palavras : null;
  return Array.isArray(p) ? p.filter((x) => Number.isInteger(x)) : null;
}

/**
 * Níveis das 4 palavras de uma jogada, na ordem do toque.
 * @param {import('./regras.js').ConteudoPanelinhas} conteudo
 * @param {unknown} jogada
 * @returns {number[]}
 */
export function niveisDaJogada(conteudo, jogada) {
  return (palavrasDaJogada(jogada) ?? []).map((p) => nivelDaPalavra(conteudo, p));
}

/** Uma linha de 4 quadrados, um por palavra, na cor do nível. @param {number[]} niveis */
export const linhaDeQuadrados = (niveis) => niveis.map((n) => NIVEIS_VISUAIS[/** @type {1 | 2 | 3 | 4} */ (n)]?.quadrado ?? '⬜').join('');

/** Quantos grupos a pessoa achou: jogadas com as 4 palavras do mesmo nível. @param {number[][]} jogadasEmNiveis */
export function gruposAchados(jogadasEmNiveis) {
  return jogadasEmNiveis.filter((n) => n.length === 4 && n.every((x) => x === n[0])).length;
}

/**
 * Linhas do compartilhar.
 * @param {{ conteudo: import('./regras.js').ConteudoPanelinhas, jogadas: unknown[], fim: import('../diario/contrato.js').FimDePartida | null }} dados
 * @returns {string[]}
 */
export function linhasDoCompartilhar({ conteudo, jogadas, fim }) {
  const niveis = jogadas.map((j) => niveisDaJogada(conteudo, j));
  const primeira = fim && fim.codigo !== 'x' ? TEXTOS.compartilhar.venceu(fim.valor ?? Number(fim.codigo)) : TEXTOS.compartilhar.perdeu(gruposAchados(niveis));
  return [primeira, ...niveis.map(linhaDeQuadrados)];
}

/**
 * Descrição falada de uma tentativa, para o leitor de tela: "3 palavras do nível 1 e 1 do nível 2".
 * @param {number[]} niveis
 */
export function resumoDaTentativa(niveis) {
  /** @type {Map<number, number>} */
  const contagem = new Map();
  for (const n of niveis) contagem.set(n, (contagem.get(n) ?? 0) + 1);
  const grupos = [...contagem.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return TEXTOS.fim.resumoDaTentativa(grupos);
}
