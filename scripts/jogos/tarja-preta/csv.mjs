// CSV da fila da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 6). Uma linha por dia; reserva é a linha com `dia` vazio.
// As mensagens citam linha e coluna, nunca o conteúdo da célula (D-28).
import { diasEntre, somarDias } from '../../../src/jogos/diario/dia.js';
import {
  MAX_CARACTERES_DICA, MIN_CARACTERES_DICA, MIN_DIAS_FINAL, MAX_PAGINA, QTD_DICAS, chaveDaPagina, formaDaDica, formaValidaDaDica, pareceLink,
} from '../../../api/_lib/jogos/tarja-preta/validar-fila.js';
import { lerCsv } from '../disco-de-ouro/csv.mjs';
import { chaveDeBusca } from './buscar.mjs';

/** As colunas das dicas (TPD-10): `dica1` a `dica5`. */
export const COLUNAS_DICAS = Array.from({ length: QTD_DICAS }, (_, i) => `dica${i + 1}`);
export const COLUNAS = ['id', 'dia', 'pagina', 'titulo_jogo', 'tema', 'area', 'revisado', 'revid_revisado', 'nota', ...COLUNAS_DICAS, 'dicas_revisadas'];
const COLUNAS_OPCIONAIS = ['titulo_jogo', 'revid_revisado', 'nota', ...COLUNAS_DICAS, 'dicas_revisadas'];
export const TEMAS = ['brasil', 'mundo'];
export const AREAS = ['historia', 'geografia', 'ciencia', 'cultura', 'esporte', 'sociedade', 'natureza'];
export const MAX_DIA = 400;
export const MIN_VISITAS_POR_MES = 3000;
export const MAX_DIAS_DA_REVISAO = 2 * 365;
const RE_PAGINA_RUIM = /[#<>[\]|{}\r\n]/;

/** O título do jogo vale se for o canônico ou um prefixo que termina em fronteira de palavra. @param {string} canonico @param {string} prefixo */
function ehPrefixoDePalavras(canonico, prefixo) {
  if (!canonico.startsWith(prefixo)) return false;
  const resto = canonico.slice(prefixo.length);
  return resto === '' || !/^[\p{L}\p{M}\p{N}]/u.test(resto) || !/[\p{L}\p{M}\p{N}]$/u.test(prefixo);
}

/**
 * Confere uma célula de dica já preenchida (NFC e sem espaço nas pontas). Devolve o tipo do problema ou null.
 * @param {string} dica
 * @returns {'tamanho' | 'espaco' | 'caractere' | 'link' | null}
 */
function problemaDaCelulaDeDica(dica) {
  const tamanho = [...dica].length;
  if (/[\r\n]/.test(dica) || tamanho < MIN_CARACTERES_DICA || tamanho > MAX_CARACTERES_DICA) return 'tamanho';
  if (dica.includes('  ')) return 'espaco';
  if (!formaValidaDaDica(dica)) return 'caractere';
  if (pareceLink(dica)) return 'link';
  return null;
}

/** @param {string} t */
const nfc = (t) => String(t ?? '').normalize('NFC');

/**
 * @typedef {{
 *   numero: number, id: number, dia: number | null, pagina: string, tituloJogo: string,
 *   tema: string, area: string, revisado: boolean, revidRevisado: number | null,
 *   dicas: string[] | null, dicasRevisadas: boolean, levaDicas?: boolean,
 * }} LinhaTarjaPreta
 *   `dicas`: as 5 dicas do CSV ou null; `levaDicas`: preenchido por `validarLinhas` (a dica entra na fila)
 */

/**
 * Lê o CSV e confere cada célula. Devolve as linhas boas e os erros (sem conteúdo).
 * @param {string} texto
 * @returns {{ linhas: LinhaTarjaPreta[], erros: string[] }}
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
  const faltam = COLUNAS.filter((c) => !COLUNAS_OPCIONAIS.includes(c) && !csv.cabecalho.includes(c));
  if (faltam.length) return { linhas: [], erros: faltam.map((c) => `linha 1, coluna ${c}: coluna ausente no cabeçalho`) };

  /** @type {LinhaTarjaPreta[]} */
  const linhas = [];
  const ids = new Map();
  const dias = new Map();
  for (const { numero, valores } of csv.linhas) {
    const antes = erros.length;
    /** @param {string} coluna @param {string} msg */
    const erro = (coluna, msg) => erros.push(`linha ${numero}, coluna ${coluna}: ${msg}`);
    const id = /^\d+$/.test((valores.id ?? '').trim()) ? Number(valores.id.trim()) : 0;
    if (id < 1) erro('id', 'esperado inteiro maior ou igual a 1');
    else if (ids.has(id)) erro('id', `id igual ao da linha ${ids.get(id)}`);
    else ids.set(id, numero);

    const diaTxt = (valores.dia ?? '').trim();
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

    const pagina = nfc(valores.pagina).trim();
    if (pagina === '' || [...pagina].length > MAX_PAGINA || RE_PAGINA_RUIM.test(pagina)) {
      erro('pagina', `esperado de 1 a ${MAX_PAGINA} caracteres, sem # < > [ ] | { } nem quebra de linha`);
    }
    const tituloJogo = nfc(valores.titulo_jogo ?? '').trim();
    if (tituloJogo !== '' && ([...tituloJogo].length > MAX_PAGINA || /[\r\n]/.test(tituloJogo))) erro('titulo_jogo', 'esperado vazio ou texto de uma linha');
    const tema = (valores.tema ?? '').trim().toLowerCase();
    if (!TEMAS.includes(tema)) erro('tema', `esperado ${TEMAS.map((t) => `"${t}"`).join(' ou ')}`);
    const area = (valores.area ?? '').trim().toLowerCase();
    if (!AREAS.includes(area)) erro('area', `esperado uma de: ${AREAS.join(', ')}`);
    const rev = (valores.revisado ?? '').trim().toLowerCase();
    if (rev !== 'sim' && rev !== 'nao') erro('revisado', 'esperado "sim" ou "nao"');
    const revTxt = (valores.revid_revisado ?? '').trim();
    if (revTxt !== '' && !/^\d+$/.test(revTxt)) erro('revid_revisado', 'esperado vazio ou inteiro');

    // ---- Dicas (TPD-10): as 5 ou nenhuma; cada uma na forma da TPD-07 ----
    const celulas = COLUNAS_DICAS.map((c) => nfc(valores[c] ?? '').trim());
    const preenchidas = celulas.filter((c) => c !== '').length;
    if (preenchidas > 0 && preenchidas < QTD_DICAS) {
      erros.push(`linha ${numero}, colunas ${COLUNAS_DICAS[0]} a ${COLUNAS_DICAS[QTD_DICAS - 1]}: preencha as 5 dicas ou nenhuma`);
    }
    celulas.forEach((dica, i) => {
      if (dica === '') return;
      const problema = problemaDaCelulaDeDica(dica);
      if (problema === 'tamanho') erro(COLUNAS_DICAS[i], `esperado de ${MIN_CARACTERES_DICA} a ${MAX_CARACTERES_DICA} caracteres numa linha só`);
      else if (problema === 'espaco') erro(COLUNAS_DICAS[i], 'esperado sem espaço duplo');
      else if (problema === 'caractere') erro(COLUNAS_DICAS[i], 'caractere fora do permitido (sem emoji, HTML nem link)');
      else if (problema === 'link') erro(COLUNAS_DICAS[i], 'parece um link; tire o endereço');
      else {
        const antes = celulas.findIndex((outra, j) => j < i && outra !== '' && formaDaDica(outra) === formaDaDica(dica));
        if (antes >= 0) erro(COLUNAS_DICAS[i], `igual à ${COLUNAS_DICAS[antes]}`);
      }
    });
    const revDicas = (valores.dicas_revisadas ?? '').trim().toLowerCase();
    if (revDicas !== '' && revDicas !== 'sim' && revDicas !== 'nao') erro('dicas_revisadas', 'esperado vazio, "sim" ou "nao"');
    const dicas = preenchidas === QTD_DICAS ? celulas : null;
    if (erros.length === antes) {
      linhas.push({
        numero, id, dia, pagina, tituloJogo, tema, area, revisado: rev === 'sim', revidRevisado: revTxt === '' ? null : Number(revTxt),
        dicas, dicasRevisadas: revDicas === 'sim',
      });
    }
  }
  return { linhas, erros };
}

/**
 * Regras entre colunas, entre linhas e contra os dados buscados na Wikipédia.
 * @param {LinhaTarjaPreta[]} linhas
 * @param {{ modo: 'final' | 'parcial', hoje: string, inicio?: string | null, dicasDesde?: string | null }} ctx
 *   `inicio`: dia 1 da fila; `dicasDesde`: data a partir da qual o dia leva dicas (TPD-09), ou null (nenhuma dica entra)
 * @param {Record<string, any>} artigos conteúdo de artigos.json
 * @returns {{ erros: string[], avisos: string[], linhasOrdenadas: LinhaTarjaPreta[] }}
 */
export function validarLinhas(linhas, { modo, hoje, inicio = null, dicasDesde = null }, artigos) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const avisos = [];
  const canonicas = new Map();

  for (const l of linhas) {
    const artigo = artigos[chaveDeBusca(l.pagina)];
    if (!artigo) erros.push(`linha ${l.numero}, coluna pagina: sem dados da Wikipédia; rode --buscar`);
    else {
      const canonica = String(artigo.titulo);
      if (l.tituloJogo !== '' && !ehPrefixoDePalavras(canonica, l.tituloJogo)) {
        erros.push(`linha ${l.numero}, coluna titulo_jogo: precisa ser o título canônico da página ou um prefixo dele`);
      }
      const chave = chaveDaPagina(canonica);
      const outra = canonicas.get(chave);
      if (outra) erros.push(`linha ${l.numero}, coluna pagina: mesma página da linha ${outra}`);
      else canonicas.set(chave, l.numero);
      if (typeof artigo.visitas === 'number' && artigo.visitas < MIN_VISITAS_POR_MES) {
        avisos.push(`linha ${l.numero}, coluna pagina: menos de ${MIN_VISITAS_POR_MES} visitas por mês (artigo pouco conhecido)`);
      }
      if (typeof artigo.dataRevisao === 'string' && diasEntre(artigo.dataRevisao, hoje) > MAX_DIAS_DA_REVISAO) {
        avisos.push(`linha ${l.numero}, coluna pagina: revisão com mais de 2 anos; rode --buscar --atualizar e leia o trecho de novo`);
      }
      if (artigo.mudouRevisao === true && l.revidRevisado !== artigo.revid) {
        erros.push(`linha ${l.numero}, coluna revid_revisado: a revisão mudou; leia de novo e preencha com a revisão lida`);
      } else if (l.revidRevisado !== null && l.revidRevisado !== artigo.revid) {
        erros.push(`linha ${l.numero}, coluna revid_revisado: diferente da revisão buscada; leia de novo`);
      }
    }
    if (modo === 'final' && l.dia !== null && !l.revisado) erros.push(`linha ${l.numero}, coluna revisado: o modo final exige "sim"`);
    if (l.dia === null && !l.revisado) avisos.push(`linha ${l.numero}, coluna revisado: reserva ainda não revisada`);
  }

  // ---- Dias ----
  const fila = linhas.filter((l) => l.dia !== null).sort((a, b) => /** @type {number} */ (a.dia) - /** @type {number} */ (b.dia));
  const reservas = linhas.length - fila.length;
  const lacuna = fila.findIndex((l, i) => l.dia !== i + 1);
  if (lacuna >= 0) erros.push(`linha ${fila[lacuna].numero}, coluna dia: dias de 1 a N sem lacuna (esperado ${lacuna + 1})`);
  if (modo === 'final' && fila.length < MIN_DIAS_FINAL) erros.push(`fila: o modo final exige pelo menos ${MIN_DIAS_FINAL} dias (vieram ${fila.length})`);
  if (fila.length === 0) erros.push('fila: nenhum dia no CSV');
  if (reservas) avisos.push(`${reservas} reserva(s) conferida(s); não entram na fila`);

  // ---- Dicas (TPD-09): a data de cada dia decide se as dicas entram na fila ----
  /** @type {LinhaTarjaPreta[]} */
  const ordenadas = [];
  let antesDaData = 0;
  let semData = 0;
  for (const l of fila) {
    const data = inicio === null ? null : somarDias(inicio, /** @type {number} */ (l.dia) - 1);
    const entra = dicasDesde !== null && data !== null && data >= dicasDesde;
    if (dicasDesde !== null && data === null) semData += 1;
    if (entra) {
      /** @param {string} msg */
      const falta = (msg) => (modo === 'final' ? erros : avisos).push(msg);
      if (l.dicas === null) falta(`linha ${l.numero}, colunas dica1 a dica5: o dia vai ao ar a partir de DICAS_DESDE e precisa das 5 dicas`);
      else if (!l.dicasRevisadas) falta(`linha ${l.numero}, coluna dicas_revisadas: o modo final exige "sim" nos dias com dicas`);
    } else if (l.dicas !== null) {
      if (dicasDesde !== null && data !== null) avisos.push(`linha ${l.numero}: o dia vai ao ar antes de DICAS_DESDE; as dicas desta linha não entram na fila`);
      else antesDaData += 1;
    }
    ordenadas.push({ ...l, levaDicas: entra && l.dicas !== null });
  }
  if (antesDaData) avisos.push(`${antesDaData} linha(s) com dicas, mas DICAS_DESDE não está definida; as dicas não entram na fila`);
  if (semData) erros.push('fila: DICAS_DESDE está definida, mas a fila ainda não tem data de início para dar a data de cada dia');
  // Reservas: só confere quando as dicas estão valendo (DICAS_DESDE definida).
  if (dicasDesde !== null) {
    for (const l of linhas.filter((x) => x.dia === null)) {
      if (l.dicas === null) avisos.push(`linha ${l.numero}, colunas dica1 a dica5: reserva sem as 5 dicas`);
      else if (!l.dicasRevisadas) avisos.push(`linha ${l.numero}, coluna dicas_revisadas: reserva com dicas ainda não revisadas`);
    }
  }

  // ---- Equilíbrio ----
  if (fila.length > 0 && fila.filter((l) => l.tema === 'brasil').length * 2 < fila.length) {
    avisos.push('fila: menos de 50% dos dias com tema "brasil" (a fila precisa de pé no Brasil)');
  }
  for (let i = 2; i < fila.length; i++) {
    if (fila[i].area === fila[i - 1].area && fila[i].area === fila[i - 2].area) {
      avisos.push(`linha ${fila[i].numero}, coluna area: mesma área em 3 dias seguidos`);
    }
  }
  return { erros, avisos, linhasOrdenadas: ordenadas };
}
