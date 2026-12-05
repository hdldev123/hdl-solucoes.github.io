// CSV da fila da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 6). Uma linha por dia; reserva é a linha com `dia` vazio.
// As mensagens citam linha e coluna, nunca o conteúdo da célula (D-28).
import { lerCsv } from '../disco-de-ouro/csv.mjs';
import { MAX_PALAVRA, MAX_TEMA, MIN_DIAS_FINAL, normalizar } from '../../../api/_lib/jogos/panelinhas/validar-fila.js';

export const COLUNAS = [
  'id', 'dia', 'tecnologia', 'tema_1', 'tema_2', 'tema_3', 'tema_4',
  'palavras_1', 'palavras_2', 'palavras_3', 'palavras_4', 'revisado', 'nota',
];
export const AVISO_TEMA = 50;
export const MAX_DIA = 400;
const RE_PALAVRA = /^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$/u;

/** @param {string} t */
const nfc = (t) => String(t ?? '').normalize('NFC');
/** @param {string} t */
const tamanho = (t) => [...t].length;

/**
 * @typedef {{
 *   numero: number, id: number, dia: number | null, tecnologia: number, temas: string[], palavras: string[][], revisado: boolean,
 * }} LinhaPanelinhas
 */

/**
 * Lê o CSV e confere cada célula. Devolve as linhas boas e os erros (sem conteúdo).
 * @param {string} texto
 * @returns {{ linhas: LinhaPanelinhas[], erros: string[] }}
 */
export function lerLinhasFila(texto) {
  /** @type {string[]} */
  const erros = [];
  /** @type {ReturnType<typeof lerCsv>} */
  let csv;
  try {
    csv = lerCsv(texto);
  } catch (erro) {
    return { linhas: [], erros: [`CSV inválido: ${/** @type {Error} */ (erro).message.replace(/^CSV: /, '')}`] };
  }
  const faltam = COLUNAS.filter((c) => c !== 'nota' && !csv.cabecalho.includes(c));
  if (faltam.length) return { linhas: [], erros: faltam.map((c) => `linha 1, coluna ${c}: coluna ausente no cabeçalho`) };

  /** @type {LinhaPanelinhas[]} */
  const linhas = [];
  const ids = new Map();
  const dias = new Map();
  for (const { numero, valores } of csv.linhas) {
    const antes = erros.length;
    /** @param {string} coluna @param {string} msg */
    const erro = (coluna, msg) => erros.push(`linha ${numero}, coluna ${coluna}: ${msg}`);
    const id = /^\d+$/.test(valores.id.trim()) ? Number(valores.id.trim()) : 0;
    if (id < 1) erro('id', 'esperado inteiro maior ou igual a 1');
    else if (ids.has(id)) erro('id', `id igual ao da linha ${ids.get(id)}`);
    else ids.set(id, numero);

    const diaTxt = valores.dia.trim();
    /** @type {number | null} */
    let dia = null;
    if (diaTxt !== '') {
      dia = /^\d+$/.test(diaTxt) ? Number(diaTxt) : 0;
      if (dia < 1 || dia > MAX_DIA) {
        erro('dia', `esperado vazio (reserva) ou inteiro de 1 a ${MAX_DIA}`);
        dia = null;
      } else if (dias.has(dia)) erro('dia', `dia igual ao da linha ${dias.get(dia)}`);
      else dias.set(dia, numero);
    }

    const tec = /^[1-4]$/.test(valores.tecnologia.trim()) ? Number(valores.tecnologia.trim()) : 0;
    if (!tec) erro('tecnologia', 'esperado nível de 1 a 4');

    const temas = [];
    const palavras = [];
    for (let n = 1; n <= 4; n++) {
      const tema = nfc(valores[`tema_${n}`]).trim();
      if (tamanho(tema) < 1 || tamanho(tema) > MAX_TEMA || /[\r\n]/.test(tema)) erro(`tema_${n}`, `esperado de 1 a ${MAX_TEMA} caracteres, sem quebra de linha`);
      temas.push(tema);
      const itens = nfc(valores[`palavras_${n}`]).split('|').map((p) => p.trim());
      if (itens.length !== 4) erro(`palavras_${n}`, `esperadas 4 palavras separadas por "|", vieram ${itens.length}`);
      else {
        itens.forEach((p, k) => {
          if (tamanho(p) < 1 || tamanho(p) > MAX_PALAVRA) erro(`palavras_${n}`, `palavra ${k + 1} deve ter de 1 a ${MAX_PALAVRA} caracteres`);
          else if (!RE_PALAVRA.test(p)) erro(`palavras_${n}`, `palavra ${k + 1} tem caractere não aceito`);
        });
      }
      palavras.push(itens);
    }
    const rev = valores.revisado.trim().toLowerCase();
    if (rev !== 'sim' && rev !== 'nao') erro('revisado', 'esperado "sim" ou "nao"');
    if (erros.length === antes) linhas.push({ numero, id, dia, tecnologia: tec, temas, palavras, revisado: rev === 'sim' });
  }
  return { linhas, erros };
}

/** Chaves de comparação com o exemplo público: tema e palavra, normalizados (PN-11). @param {{ temas: string[], palavras: string[] }} d */
export const chavesDeItens = ({ temas, palavras }) => [...temas.map((t) => `tema:${normalizar(t)}`), ...palavras.map((p) => `palavra:${normalizar(p)}`)];

/**
 * Regras entre colunas e entre linhas.
 * @param {LinhaPanelinhas[]} linhas
 * @param {{ modo: 'final' | 'parcial', chavesExemplo: string[] }} ctx
 * @returns {{ erros: string[], avisos: string[], linhasOrdenadas: LinhaPanelinhas[] }}
 */
export function validarLinhas(linhas, { modo, chavesExemplo }) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const avisos = [];
  const doExemplo = new Set(chavesExemplo);

  // ---- Dentro da linha ----
  for (const l of linhas) {
    const todas = l.palavras.flat().map(normalizar);
    if (new Set(todas).size !== todas.length) erros.push(`linha ${l.numero}, coluna palavras_1 a palavras_4: as 16 palavras devem ser distintas depois de normalizar`);
    l.temas.forEach((tema, i) => {
      const t = normalizar(tema);
      if (l.palavras[i].some((p) => normalizar(p) === t)) erros.push(`linha ${l.numero}, coluna tema_${i + 1}: tema igual a uma palavra do próprio grupo`);
      else if (t && l.palavras[i].some((p) => normalizar(p).includes(t))) avisos.push(`linha ${l.numero}, coluna tema_${i + 1}: tema contido em uma palavra do grupo`);
      if (tamanho(tema) > AVISO_TEMA) avisos.push(`linha ${l.numero}, coluna tema_${i + 1}: tema com mais de ${AVISO_TEMA} caracteres`);
    });
    if (doExemplo.size && chavesDeItens({ temas: l.temas, palavras: l.palavras.flat() }).some((k) => doExemplo.has(k))) {
      erros.push(`linha ${l.numero}, colunas tema_* e palavras_*: repete item da fila de exemplo pública; troque o item`);
    }
    if (modo === 'final' && l.dia !== null && !l.revisado) erros.push(`linha ${l.numero}, coluna revisado: o modo final exige "sim"`);
    if (l.dia === null && !l.revisado) avisos.push(`linha ${l.numero}, coluna revisado: reserva ainda não revisada`);
  }

  // ---- Entre linhas (fila e reservas) ----
  const temas = new Map();
  const grupos = new Map();
  const palavrasVistas = new Map();
  for (const l of linhas) {
    l.temas.forEach((tema, i) => {
      const t = normalizar(tema);
      const antes = temas.get(t);
      if (antes) erros.push(`linha ${l.numero}, coluna tema_${i + 1}: tema igual ao da linha ${antes.numero}, coluna tema_${antes.coluna}`);
      else temas.set(t, { numero: l.numero, coluna: i + 1 });
      const conj = l.palavras[i].map(normalizar).sort().join('|');
      const g = grupos.get(conj);
      if (g) erros.push(`linha ${l.numero}, coluna palavras_${i + 1}: grupo com as mesmas 4 palavras da linha ${g.numero}, coluna palavras_${g.coluna}`);
      else grupos.set(conj, { numero: l.numero, coluna: i + 1 });
      l.palavras[i].forEach((p) => {
        const k = normalizar(p);
        const v = palavrasVistas.get(k);
        if (v && v.numero !== l.numero) avisos.push(`linha ${l.numero}, coluna palavras_${i + 1}: palavra também aparece na linha ${v.numero}, coluna palavras_${v.coluna}`);
        else if (!v) palavrasVistas.set(k, { numero: l.numero, coluna: i + 1 });
      });
    });
  }

  // ---- Dias ----
  const fila = linhas.filter((l) => l.dia !== null).sort((a, b) => /** @type {number} */ (a.dia) - /** @type {number} */ (b.dia));
  const reservas = linhas.length - fila.length;
  const lacuna = fila.findIndex((l, i) => l.dia !== i + 1);
  if (lacuna >= 0) erros.push(`linha ${fila[lacuna].numero}, coluna dia: dias de 1 a N sem lacuna (esperado ${lacuna + 1})`);
  if (modo === 'final' && fila.length < MIN_DIAS_FINAL) erros.push(`fila: o modo final exige pelo menos ${MIN_DIAS_FINAL} dias (vieram ${fila.length})`);
  if (fila.length === 0) erros.push('fila: nenhum dia no CSV');
  if (reservas) avisos.push(`${reservas} reserva(s) conferida(s); não entram na fila`);
  return { erros, avisos, linhasOrdenadas: fila };
}
