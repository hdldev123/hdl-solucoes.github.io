// @ts-check
// Validação da estrutura do módulo gerado e da fila (docs/jogos/primeiro-acorde/PLANO.md, seção 4.4.3).
// Roda no script que gera a fila e no servidor, que recusa arquivo corrompido em vez de quebrar ou vazar.
import { chaveTituloArtista, RE_CAPA } from '../../../../src/jogos/disco-de-ouro/contrato.js';
import {
  ANO_MINIMO, DIAS_FILA_LANCAMENTO, INICIO_MAXIMO, JOGO, OPCOES_POR_DIA, VERSAO_FILA,
} from '../../../../src/jogos/primeiro-acorde/contrato.js';
import { validarModuloFila } from '../diario/modulo-fila.js';

// A validação do módulo é comum aos jogos diários (mesmas regras e mensagens).
export { validarModuloFila };

const MAX_TEXTO = 120;
const MAX_DIAS = 400;
const ANO_MAXIMO = 2100;

/** @param {unknown} v */
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v */
const textoValido = (v) => typeof v === 'string' && v.trim() === v && v.length >= 1 && v.length <= MAX_TEXTO;
/** @param {unknown} v */
const dataIso = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;

/**
 * @param {unknown} fila
 * @param {{ modo: 'final' | 'parcial' }} opcoes
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarFila(fila, { modo }) {
  /** @type {string[]} */
  const erros = [];
  if (!objeto(fila)) return { ok: false, erros: ['fila deve ser um objeto'] };
  const f = /** @type {Record<string, any>} */ (fila);
  if (f.versao !== VERSAO_FILA) erros.push(`versao deve ser ${VERSAO_FILA}`);
  if (f.jogo !== JOGO) erros.push(`jogo deve ser '${JOGO}'`);
  if (!dataIso(f.geradoEm)) erros.push('geradoEm deve ser data ISO');
  if (typeof f.rascunho !== 'boolean') erros.push('rascunho deve ser booleano');
  if (!Array.isArray(f.dias) || f.dias.length < 1 || f.dias.length > MAX_DIAS) {
    erros.push(`dias deve ter de 1 a ${MAX_DIAS} itens`);
    return { ok: false, erros };
  }
  const ids = new Map();
  const pares = new Map();
  f.dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const onde = `dia ${i + 1}`;
    if (!objeto(d)) { erros.push(`${onde}: deve ser um objeto`); return; }
    if (d.dia !== i + 1) erros.push(`${onde}: dia deve ser ${i + 1} (sem lacuna nem repetição)`);
    const opcoesDia = Array.isArray(d.opcoes) ? d.opcoes : null;
    if (!opcoesDia || opcoesDia.length !== OPCOES_POR_DIA) erros.push(`${onde}: opcoes deve ter ${OPCOES_POR_DIA} itens`);
    else {
      const vistas = new Set();
      opcoesDia.forEach((/** @type {any} */ o, /** @type {number} */ j) => {
        if (!objeto(o) || !textoValido(o.titulo) || !textoValido(o.artista)) {
          erros.push(`${onde}: opcao ${j} precisa de titulo e artista de 1 a ${MAX_TEXTO} caracteres, sem espaço nas pontas`);
          return;
        }
        const par = chaveTituloArtista(o.titulo, o.artista);
        if (vistas.has(par)) erros.push(`${onde}: opcao ${j} repete outra opção do dia`);
        vistas.add(par);
      });
    }
    const correta = d.correta;
    if (!Number.isInteger(correta) || correta < 0 || correta >= OPCOES_POR_DIA) {
      erros.push(`${onde}: correta deve ser inteiro de 0 a ${OPCOES_POR_DIA - 1}`);
    }
    const r = d.resposta;
    if (!objeto(r)) { erros.push(`${onde}: resposta deve ser um objeto`); return; }
    const certa = opcoesDia && Number.isInteger(correta) ? opcoesDia[correta] : null;
    if (objeto(certa) && (r.titulo !== certa.titulo || r.artista !== certa.artista)) {
      erros.push(`${onde}: resposta deve ter o mesmo titulo e artista de opcoes[correta]`);
    }
    if (!textoValido(r.titulo) || !textoValido(r.artista)) erros.push(`${onde}: resposta com titulo ou artista inválido`);
    if (!Number.isInteger(r.ano) || r.ano < ANO_MINIMO || r.ano > ANO_MAXIMO) {
      erros.push(`${onde}: ano deve ser inteiro de ${ANO_MINIMO} a ${ANO_MAXIMO}`);
    }
    if (!Number.isSafeInteger(r.deezerId) || r.deezerId <= 0) erros.push(`${onde}: deezerId deve ser inteiro seguro > 0`);
    if (r.capa !== null && (typeof r.capa !== 'string' || !RE_CAPA.test(r.capa))) {
      erros.push(`${onde}: capa deve ser null ou URL de capa do Deezer`);
    }
    if (typeof r.inicio !== 'number' || !Number.isFinite(r.inicio) || r.inicio < 0 || r.inicio > INICIO_MAXIMO
      || Math.abs(r.inicio * 10 - Math.round(r.inicio * 10)) >= 1e-9) {
      erros.push(`${onde}: inicio deve ser de 0 a ${INICIO_MAXIMO}, com no máximo 1 casa decimal`);
    }
    if (Number.isSafeInteger(r.deezerId)) {
      if (ids.has(r.deezerId)) erros.push(`${onde}: deezerId repetido do ${ids.get(r.deezerId)}`);
      else ids.set(r.deezerId, onde);
    }
    if (textoValido(r.titulo) && textoValido(r.artista)) {
      const par = chaveTituloArtista(r.titulo, r.artista);
      if (pares.has(par)) erros.push(`${onde}: resposta repetida do ${pares.get(par)}`);
      else pares.set(par, onde);
    }
  });
  if (modo === 'final') {
    if (f.rascunho !== false) erros.push('modo final: rascunho deve ser false');
    if (f.dias.length < DIAS_FILA_LANCAMENTO) erros.push(`modo final: precisa de pelo menos ${DIAS_FILA_LANCAMENTO} dias`);
  }
  return { ok: erros.length === 0, erros };
}
