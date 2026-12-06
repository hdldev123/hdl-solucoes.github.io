// @ts-check
// Texto da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, TP-01 e TP-02): normalização e divisão em palavras.
// A divisão é feita uma vez, no script da fila; o aparelho e o servidor só leem `partes` e usam `normalizar`.
// Vai para o navegador: não importa nada de api/. Só ES2020.

/** Palavra: sequência máxima de letras, marcas e dígitos Unicode. */
export const RE_PALAVRA_GLOBAL = /[\p{L}\p{M}\p{N}]+/gu;
/** Palavra normalizada que o jogo aceita (TP-02). */
export const RE_NORMALIZADA = /^[a-z0-9]{1,24}$/;
export const MAX_LETRAS = 24;

/**
 * Forma de comparação: NFKD, sem marcas, minúsculas. "Ação" e "acao" são a mesma forma; plural e flexão não se juntam.
 * @param {string} palavra
 */
export function normalizar(palavra) {
  return String(palavra).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Divide o texto em `partes` que alternam separador e palavra. Começa e termina com separador (que pode ser vazio),
 * então o tamanho é sempre ímpar: os índices pares são separadores e os ímpares, palavras.
 * @param {string} texto
 * @returns {string[]}
 */
export function dividir(texto) {
  const t = String(texto);
  /** @type {string[]} */
  const partes = [];
  let ultimo = 0;
  for (const m of t.matchAll(RE_PALAVRA_GLOBAL)) {
    const inicio = /** @type {number} */ (m.index);
    partes.push(t.slice(ultimo, inicio), m[0]);
    ultimo = inicio + m[0].length;
  }
  partes.push(t.slice(ultimo));
  return partes;
}

/** Palavras (índices ímpares) de uma lista de partes. @param {readonly string[]} partes */
export const palavrasDe = (partes) => partes.filter((_, i) => i % 2 === 1);

/** Quantas letras e dígitos tem a palavra (conta pontos de código, não unidades UTF-16). @param {string} palavra */
export const tamanhoDaPalavra = (palavra) => [...palavra].length;
