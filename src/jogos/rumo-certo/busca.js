// @ts-check
// Autocompletar do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, RC-10). Funções puras.

/**
 * Texto para comparar: minúsculas, sem acento, apóstrofo apagado, hífen e outra pontuação viram espaço, espaços juntos.
 * "Vila-Nova Água" → "vila nova agua"; "Vila D'Água" → "vila dagua".
 * @param {string} texto
 */
export function normalizarNome(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Sugestões para o texto digitado. Ordem: nomes iguais ao texto, depois os que começam com ele, depois os que têm uma palavra
 * que começa com ele; em cada grupo, a maior população primeiro. Assim o nome inteiro de qualquer município sempre aparece,
 * mesmo com muitos homônimos ou nomes que são prefixo de outros.
 * `lista` já vem ordenada da maior população para a menor (ver tabela.js).
 * @template {{ normal: string }} M
 * @param {readonly M[]} lista
 * @param {string} texto
 * @param {number} [maximo]
 * @returns {M[]}
 */
export function buscar(lista, texto, maximo = 8) {
  const q = normalizarNome(texto);
  if (q === '') return [];
  const chave = ` ${q}`;
  /** @type {M[]} */
  const iguais = [];
  /** @type {M[]} */
  const comecam = [];
  /** @type {M[]} */
  const palavra = [];
  for (const m of lista) {
    if (m.normal === q) {
      if (iguais.length < maximo) iguais.push(m);
    } else if (m.normal.startsWith(q)) {
      if (comecam.length < maximo) comecam.push(m);
    } else if (palavra.length < maximo && ` ${m.normal}`.includes(chave)) {
      palavra.push(m);
    }
  }
  return [...iguais, ...comecam, ...palavra].slice(0, maximo);
}
