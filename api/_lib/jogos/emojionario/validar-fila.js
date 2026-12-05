// @ts-check
// Forma da fila do Emojionário (docs/jogos/emojionario/PLANO.md, seção 5). Confere só a forma: a regra dos emojis
// (versão do Unicode, bandeiras) fica no gancho scripts/jogos/emojionario/fila.mjs (EM-05). As mensagens citam o
// número do dia, nunca o conteúdo. Só ES2020: sem a flag `v` e sem Intl.Segmenter.
import { CATEGORIAS } from '../../../../src/jogos/emojionario/regras.js';

const MIN_DIAS_FINAL = 30;
const CAMPOS_DO_DIA = ['dia', 'categoria', 'emojis', 'extra', 'opcoes', 'certa', 'porque'];

/**
 * Texto sem acento, maiúsculas nem pontuação, com os espaços juntos. Serve para comparar opções e respostas.
 * @param {string} texto
 */
export function normalizar(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** @param {unknown} v */
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Confere uma sequência de emojis: tamanho, sem letra, sem espaço duplo nem espaço que não seja o simples.
 * @param {unknown} v @param {number} max @returns {string | null} motivo ou null
 */
function problemaDeEmojis(v, max) {
  if (typeof v !== 'string' || v.length < 1 || v.length > max) return `deve ter de 1 a ${max} unidades`;
  if (/\p{L}/u.test(v)) return 'não pode ter letra';
  if (/[^\S ]/.test(v) || /  /.test(v) || v !== v.trim()) return 'espaço inválido (só espaço simples entre os emojis)';
  return null;
}

/**
 * @param {unknown} fila
 * @param {{ modo: 'final' | 'parcial' }} opcoes
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarFila(fila, { modo }) {
  /** @type {string[]} */
  const erros = [];
  const dias = objeto(fila) ? /** @type {any} */ (fila).dias : null;
  if (!Array.isArray(dias)) return { ok: false, erros: ['fila sem lista de dias'] };
  if (modo === 'final' && dias.length < MIN_DIAS_FINAL) erros.push(`a fila final precisa de pelo menos ${MIN_DIAS_FINAL} dias`);
  dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const n = i + 1;
    const erro = (/** @type {string} */ m) => erros.push(`dia ${n}: ${m}`);
    if (!objeto(d)) return erro('deve ser um objeto');
    if (Object.keys(d).some((k) => !CAMPOS_DO_DIA.includes(k))) erro('tem campo desconhecido');
    if (d.dia !== n) erro(`dia deve ser ${n}`);
    if (!CATEGORIAS.includes(d.categoria)) erro('categoria inválida');
    const pe = problemaDeEmojis(d.emojis, 128);
    if (pe) erro(`emojis ${pe}`);
    const px = problemaDeEmojis(d.extra, 64);
    if (px) erro(`extra ${px}`);
    if (!Array.isArray(d.opcoes) || d.opcoes.length !== 4 || d.opcoes.some((/** @type {unknown} */ o) => typeof o !== 'string' || o.length < 1 || o.length > 60)) {
      erro('opcoes deve ter 4 textos de 1 a 60 caracteres');
    } else if (new Set(d.opcoes.map(normalizar)).size !== 4) erro('opcoes devem ser distintas depois de normalizar');
    if (!Number.isInteger(d.certa) || d.certa < 0 || d.certa > 3) erro('certa deve ser inteiro de 0 a 3');
    if (typeof d.porque !== 'string' || d.porque.length < 1 || d.porque.length > 300) erro('porque deve ter de 1 a 300 caracteres');
  });
  return { ok: erros.length === 0, erros };
}

/**
 * O dia como vai ao aparelho (EM-01): lista de campos permitidos, sem `dia`.
 * @param {{ emojis: string, extra: string, categoria: string, opcoes: string[], certa: number, porque: string }} d
 */
export function paraOAparelho(d) {
  return { emojis: d.emojis, extra: d.extra, categoria: d.categoria, opcoes: [...d.opcoes], certa: d.certa, porque: d.porque };
}
