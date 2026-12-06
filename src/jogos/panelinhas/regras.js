// @ts-check
// Regras puras da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 4). As mesmas rodam no aparelho e no servidor.
// Vai para o navegador: não importa nada de api/. Só ES2020 (a lib do tsconfig.app.json).
// Não altera o estado recebido: `aplicar` devolve um estado novo.

/** Níveis dos grupos: 1 (fácil) a 4 (difícil). */
export const NIVEIS = Object.freeze([1, 2, 3, 4]);
/** Quatro erros encerram a partida. */
export const MAX_ERROS = 4;
export const TOTAL_PALAVRAS = 16;
export const PALAVRAS_POR_GRUPO = 4;

/**
 * @typedef {{ nivel: number, tema: string, itens: number[] }} GrupoPanelinhas
 * @typedef {{ palavras: string[], grupos: GrupoPanelinhas[] }} ConteudoPanelinhas
 * @typedef {{ achados: number[], erros: number, tentadas: string[] }} EstadoPanelinhas
 */

/** Nível do grupo a que a palavra (índice) pertence, ou 0 se o conteúdo não a traz. @param {ConteudoPanelinhas} conteudo @param {number} indice */
export function nivelDaPalavra(conteudo, indice) {
  for (const g of conteudo.grupos) if (g.itens.includes(indice)) return g.nivel;
  return 0;
}

/** @param {ConteudoPanelinhas} _conteudo @returns {EstadoPanelinhas} */
function estadoInicial(_conteudo) {
  return { achados: [], erros: 0, tentadas: [] };
}

/**
 * Aceita `{ palavras: [a, b, c, d] }` com 4 inteiros distintos de 0 a 15. Devolve os índices em ordem crescente.
 * @param {unknown} bruta
 * @returns {{ palavras: number[] } | null}
 */
function lerJogada(bruta) {
  if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
  const palavras = /** @type {{ palavras?: unknown }} */ (bruta).palavras;
  if (!Array.isArray(palavras) || palavras.length !== PALAVRAS_POR_GRUPO) return null;
  for (const p of palavras) if (!Number.isInteger(p) || p < 0 || p >= TOTAL_PALAVRAS) return null;
  if (new Set(palavras).size !== PALAVRAS_POR_GRUPO) return null;
  return { palavras: [...palavras].sort((a, b) => a - b) };
}

/**
 * @param {object} estadoAtual
 * @param {object} jogadaLida
 * @param {ConteudoPanelinhas} conteudo
 * @returns {import('../diario/contrato.js').ResultadoAplicar}
 */
function aplicar(estadoAtual, jogadaLida, conteudo) {
  const estado = /** @type {EstadoPanelinhas} */ (estadoAtual);
  const { palavras } = /** @type {{ palavras: number[] }} */ (jogadaLida);
  const niveis = palavras.map((p) => nivelDaPalavra(conteudo, p));
  if (niveis.some((n) => estado.achados.includes(n))) return { ok: false, codigo: 'ja_achada' };
  const chave = palavras.join('-');
  if (estado.tentadas.includes(chave)) return { ok: false, codigo: 'repetida' };

  /** @type {Record<number, number>} */
  const porNivel = {};
  for (const n of niveis) porNivel[n] = (porNivel[n] ?? 0) + 1;
  const maior = Math.max(...Object.values(porNivel));

  if (maior === PALAVRAS_POR_GRUPO) {
    const nivel = niveis[0];
    const achados = [...estado.achados, nivel];
    const novo = { ...estado, achados };
    const fim = achados.length === NIVEIS.length ? { codigo: String(estado.erros), valor: estado.erros } : null;
    return { ok: true, estado: novo, fim, ultimaAcao: `achou:${nivel}` };
  }

  const erros = estado.erros + 1;
  const novo = { ...estado, erros, tentadas: [...estado.tentadas, chave] };
  return {
    ok: true,
    estado: novo,
    fim: erros >= MAX_ERROS ? { codigo: 'x' } : null,
    ultimaAcao: maior === PALAVRAS_POR_GRUPO - 1 ? 'quase' : 'errou',
  };
}

/** No máximo 7 jogadas: 3 erros e 4 grupos achados, ou 4 erros e 3 grupos achados (PN-05). */
export const MAX_JOGADAS = 7;

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = Object.freeze({
  versao: 1,
  maxJogadas: MAX_JOGADAS,
  estadoInicial,
  lerJogada,
  aplicar,
});
