// @ts-check
// Forma da fila da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 5). Roda no servidor e no gancho da fila.
// Confere só a forma; as mensagens citam o dia e o campo, nunca o conteúdo.

export const TOTAL_PALAVRAS = 16;
export const MIN_DIAS_FINAL = 30;
export const MAX_PALAVRA = 12;
export const MAX_TEMA = 80;

/** Texto sem acento, maiúsculas, espaços nem hífens: a chave de comparação. @param {string} texto */
export function normalizar(texto) {
  return String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[\s-]+/g, '');
}

/** @param {unknown} v */
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v */
const comprimento = (v) => [.../** @type {string} */ (v)].length;

/**
 * @param {unknown} fila
 * @param {{ modo: 'final' | 'parcial' }} opcoes
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarFila(fila, { modo }) {
  /** @type {string[]} */
  const erros = [];
  const dias = objeto(fila) ? /** @type {any} */ (fila).dias : null;
  if (!Array.isArray(dias)) return { ok: false, erros: ['fila: dias deve ser uma lista'] };
  if (modo === 'final' && dias.length < MIN_DIAS_FINAL) erros.push(`fila: modo final exige pelo menos ${MIN_DIAS_FINAL} dias`);
  dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const rotulo = `dia ${i + 1}`;
    /** @param {string} m */
    const erro = (m) => erros.push(`${rotulo}: ${m}`);
    if (!objeto(d)) return erro('deve ser um objeto');
    const palavras = d.palavras;
    if (!Array.isArray(palavras) || palavras.length !== TOTAL_PALAVRAS) erro(`palavras deve ter ${TOTAL_PALAVRAS} textos`);
    else {
      palavras.forEach((/** @type {unknown} */ p, /** @type {number} */ k) => {
        if (typeof p !== 'string' || comprimento(p) < 1 || comprimento(p) > MAX_PALAVRA) erro(`palavras[${k}] deve ter de 1 a ${MAX_PALAVRA} caracteres`);
      });
      if (palavras.every((/** @type {unknown} */ p) => typeof p === 'string')
        && new Set(palavras.map(normalizar)).size !== TOTAL_PALAVRAS) erro('palavras devem ser distintas depois de normalizar');
    }
    if (!Array.isArray(d.grupos) || d.grupos.length !== 4) erro('grupos deve ter 4 itens');
    else {
      /** @type {number[]} */
      const todos = [];
      d.grupos.forEach((/** @type {any} */ g, /** @type {number} */ k) => {
        if (!objeto(g)) return erro(`grupos[${k}] deve ser um objeto`);
        if (g.nivel !== k + 1) erro(`grupos[${k}].nivel deve ser ${k + 1}`);
        if (typeof g.tema !== 'string' || comprimento(g.tema) < 1 || comprimento(g.tema) > MAX_TEMA) erro(`grupos[${k}].tema deve ter de 1 a ${MAX_TEMA} caracteres`);
        const itens = g.itens;
        if (!Array.isArray(itens) || itens.length !== 4 || itens.some((/** @type {unknown} */ x) => !Number.isInteger(x) || /** @type {number} */ (x) < 0 || /** @type {number} */ (x) >= TOTAL_PALAVRAS)
          || new Set(itens).size !== 4) erro(`grupos[${k}].itens deve ter 4 índices distintos de 0 a ${TOTAL_PALAVRAS - 1}`);
        else todos.push(...itens);
      });
      if (todos.length === TOTAL_PALAVRAS && new Set(todos).size !== TOTAL_PALAVRAS) erro('grupos devem cobrir cada palavra uma única vez');
    }
    if (!Number.isInteger(d.tecnologia) || d.tecnologia < 1 || d.tecnologia > 4) erro('tecnologia deve ser um nível de 1 a 4');
  });
  return { ok: erros.length === 0, erros };
}

/**
 * Só os campos permitidos vão ao aparelho: nem `dia` nem `tecnologia` saem (PN-07).
 * @param {{ palavras: string[], grupos: { nivel: number, tema: string, itens: number[] }[] }} d
 */
export function paraOAparelho(d) {
  return {
    palavras: [...d.palavras],
    grupos: d.grupos.map(({ nivel, tema, itens }) => ({ nivel, tema, itens: [...itens] })),
  };
}
