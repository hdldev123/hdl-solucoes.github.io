// @ts-check
// Letras e pontos de Colmeia (docs/jogos/colmeia/PLANO.md, seção 6.1). Puro, só ES2020: o aparelho, o gerador do servidor
// e o script do dicionário usam as mesmas funções. Vai para o navegador: nunca importe aqui nada de api/.

/** Letras que ficam de fora do jogo, nas letras do dia e nas palavras (CM-04). */
export const LETRAS_PROIBIDAS = 'kwy';
/** Palavra mínima, em letras da chave. */
export const MIN_LETRAS = 4;
/** Letras da colmeia. */
export const TOTAL_LETRAS = 7;
/** Pontos a mais do pangrama (CM-09). */
export const BONUS_PANGRAMA = 7;

/**
 * Chave da palavra (CM-03): NFD, sem marcas (acento, cedilha, til), minúsculas e sem espaços nas pontas. É = e, ç = c.
 * @param {string} texto
 * @returns {string}
 */
export function chaveDe(texto) {
  return String(texto).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/**
 * Máscara de 26 bits, um por letra de a a z (a = bit 0). Caractere fora de a a z não conta.
 * @param {string} chave
 * @returns {number}
 */
export function mascaraDe(chave) {
  let m = 0;
  for (let i = 0; i < chave.length; i++) {
    const c = chave.charCodeAt(i) - 97;
    if (c >= 0 && c < 26) m |= 1 << c;
  }
  return m;
}

/** Quantas letras distintas tem a máscara. @param {number} mascara */
export function contarBits(mascara) {
  let n = 0;
  for (let m = mascara; m; m &= m - 1) n++;
  return n;
}

/**
 * Pontos de uma palavra (CM-09): 4 letras valem 1; de 5 em diante, 1 por letra; o pangrama (usa as 7 letras do dia) vale 7 a mais.
 * @param {string} chave chave da palavra (`chaveDe`)
 * @param {number} mascaraDoDia máscara das 7 letras do dia
 * @returns {number}
 */
export function pontosDe(chave, mascaraDoDia) {
  if (chave.length < MIN_LETRAS) return 0;
  const base = chave.length === MIN_LETRAS ? 1 : chave.length;
  return base + (mascaraDe(chave) === mascaraDoDia ? BONUS_PANGRAMA : 0);
}
