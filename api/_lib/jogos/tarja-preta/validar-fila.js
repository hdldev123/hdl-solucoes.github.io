// @ts-check
// Forma da fila da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 5). Roda no servidor e no gancho da fila.
// Confere só a forma; as mensagens citam o dia e o campo, nunca o conteúdo.
import { COMUNS } from '../../../../src/jogos/tarja-preta/comuns.js';
import { RE_NORMALIZADA, normalizar } from '../../../../src/jogos/tarja-preta/texto.js';

export const MIN_DIAS_FINAL = 30;
export const MIN_PALAVRAS_TEXTO = 60;
export const MAX_PALAVRAS_TEXTO = 300;
export const MAX_PALAVRAS_TITULO = 6;
export const MAX_PAGINA = 200;
/** Separador mais longo aceito: o texto já vem limpo do script, então um separador enorme é sinal de defeito. */
export const MAX_SEPARADOR = 80;

const RE_SO_PALAVRA = /^[\p{L}\p{M}\p{N}]+$/u;
const RE_TEM_PALAVRA = /[\p{L}\p{M}\p{N}]/u;
/** Controles (menos a quebra de linha) e caracteres de formato (soft hyphen, zero width, marcas de direção). */
const RE_INVISIVEL = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u;
const RE_PAGINA_RUIM = /[#<>[\]|{}\p{Cc}\p{Cf}]/u;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

/** @param {unknown} v */
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Chave de comparação de uma página: sem acento, minúscula, espaço e `_` iguais. @param {string} pagina */
export const chaveDaPagina = (pagina) => normalizar(pagina).replace(/[\s_]+/g, ' ').trim();

/** @param {string} s */
const dataValida = (s) => {
  if (!RE_DATA.test(s)) return false;
  const data = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === s;
};

/**
 * Confere uma lista de partes (título ou texto): separador nos índices pares, palavra nos ímpares, tamanho ímpar.
 * Devolve as mensagens (sem o rótulo do dia) e a quantidade de palavras.
 * @param {unknown} partes
 * @param {string} nome
 * @returns {{ erros: string[], palavras: string[] }}
 */
export function conferirPartes(partes, nome) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const palavras = [];
  if (!Array.isArray(partes) || partes.length < 3 || partes.length % 2 === 0 || partes.some((p) => typeof p !== 'string')) {
    return { erros: [`${nome} deve ser uma lista de textos que alterna separador e palavra, começa e termina com separador`], palavras };
  }
  let alternancia = 0;
  let alfabeto = 0;
  let separadores = 0;
  partes.forEach((/** @type {string} */ p, /** @type {number} */ i) => {
    if (i % 2 === 0) {
      if (RE_TEM_PALAVRA.test(p) || p.length > MAX_SEPARADOR || RE_INVISIVEL.test(p.replace(/\n/g, ''))) separadores += 1;
    } else if (!RE_SO_PALAVRA.test(p)) alternancia += 1;
    else if (!RE_NORMALIZADA.test(normalizar(p))) alfabeto += 1;
    else palavras.push(p);
  });
  if (alternancia) erros.push(`${nome}: ${alternancia} palavra(s) com caractere que não é letra, marca nem dígito`);
  if (separadores) erros.push(`${nome}: ${separadores} separador(es) com letra, dígito, caractere invisível ou mais de ${MAX_SEPARADOR} caracteres`);
  if (alfabeto) erros.push(`${nome}: ${alfabeto} palavra(s) fora do alfabeto latino ou com mais de 24 letras`);
  return { erros, palavras };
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
  if (!Array.isArray(dias)) return { ok: false, erros: ['fila: dias deve ser uma lista'] };
  if (modo === 'final' && dias.length < MIN_DIAS_FINAL) erros.push(`fila: modo final exige pelo menos ${MIN_DIAS_FINAL} dias`);
  /** @type {Map<string, number>} */
  const paginas = new Map();
  dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const rotulo = `dia ${i + 1}`;
    /** @param {string} m */
    const erro = (m) => erros.push(`${rotulo}: ${m}`);
    if (!objeto(d)) return erro('deve ser um objeto');

    const titulo = conferirPartes(d.titulo, 'titulo');
    titulo.erros.forEach(erro);
    if (titulo.erros.length === 0) {
      if (titulo.palavras.length > MAX_PALAVRAS_TITULO) erro(`titulo deve ter de 1 a ${MAX_PALAVRAS_TITULO} palavras`);
      if (titulo.palavras.every((p) => COMUNS.has(normalizar(p)))) erro('titulo precisa de pelo menos 1 palavra que não seja comum');
    }
    const texto = conferirPartes(d.partes, 'partes');
    texto.erros.forEach(erro);
    if (texto.erros.length === 0 && (texto.palavras.length < MIN_PALAVRAS_TEXTO || texto.palavras.length > MAX_PALAVRAS_TEXTO)) {
      erro(`partes deve ter de ${MIN_PALAVRAS_TEXTO} a ${MAX_PALAVRAS_TEXTO} palavras`);
    }

    if (typeof d.pagina !== 'string' || d.pagina.trim() !== d.pagina || d.pagina.length < 1 || [...d.pagina].length > MAX_PAGINA || RE_PAGINA_RUIM.test(d.pagina)) {
      erro(`pagina deve ter de 1 a ${MAX_PAGINA} caracteres, sem espaço nas pontas, sem quebra de linha e sem # < > [ ] | { }`);
    } else {
      const chave = chaveDaPagina(d.pagina);
      const antes = paginas.get(chave);
      if (antes !== undefined) erro(`pagina repete a do dia ${antes}`);
      else paginas.set(chave, i + 1);
    }
    if (!Number.isInteger(d.revid) || d.revid < 1) erro('revid deve ser inteiro maior ou igual a 1');
    if (typeof d.dataRevisao !== 'string' || !dataValida(d.dataRevisao)) erro('dataRevisao deve ser AAAA-MM-DD');
  });
  return { ok: erros.length === 0, erros };
}

/**
 * Só estes campos vão ao aparelho (PLANO, seção 5): nem `dia` nem nada da curadoria.
 * @param {{ titulo: string[], partes: string[], pagina: string, revid: number, dataRevisao: string }} d
 */
export function paraOAparelho(d) {
  return { titulo: [...d.titulo], partes: [...d.partes], pagina: d.pagina, revid: d.revid, dataRevisao: d.dataRevisao };
}
