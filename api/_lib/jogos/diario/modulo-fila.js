// @ts-check
// Validação genérica do módulo gerado e do envelope da fila dos jogos diários (docs/jogos/diario/PLANO.md, seção 4.8).
// O módulo é conferido pelo script que gera a fila e pelo servidor, que recusa arquivo corrompido em vez de quebrar ou vazar.
// As regras e as mensagens do módulo são as do Primeiro Acorde; o `validarFila` de cada jogo confere os campos do dia.
import { diaValido } from '../../../../src/jogos/diario/dia.js';
import { RE_BASE64 } from './cifra.js';

const MAX_DIAS = 400;

/** @param {unknown} v */
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v */
const dataIso = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
/** @param {unknown} v @param {number} bytes */
const base64De = (v, bytes) => typeof v === 'string' && RE_BASE64.test(v) && Buffer.from(v, 'base64').length === bytes;

/**
 * @param {unknown} modulo
 * @param {{ jogo?: string }} [opcoes] com `jogo`, o módulo também precisa trazer o mesmo `jogo`
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarModuloFila(modulo, opcoes = {}) {
  /** @type {string[]} */
  const erros = [];
  if (!objeto(modulo)) return { ok: false, erros: ['módulo deve ser um objeto'] };
  const m = /** @type {Record<string, any>} */ (modulo);
  if (m.versao !== 1) erros.push('versao deve ser 1');
  if (opcoes.jogo !== undefined && m.jogo !== opcoes.jogo) erros.push(`jogo deve ser '${opcoes.jogo}'`);
  if (m.formato !== 'cifrado' && m.formato !== 'aberto') erros.push("formato deve ser 'cifrado' ou 'aberto'");
  if (m.inicio !== null && !diaValido(m.inicio)) erros.push('inicio deve ser null ou AAAA-MM-DD válido');
  if (m.formato === 'cifrado') {
    if (!dataIso(m.geradoEm)) erros.push('geradoEm deve ser data ISO');
    if (!Number.isInteger(m.totalDias) || m.totalDias < 1) erros.push('totalDias deve ser inteiro >= 1');
    const c = m.cifra;
    if (!objeto(c)) erros.push('cifra deve ser um objeto');
    else {
      if (!base64De(c.iv, 12)) erros.push('cifra.iv deve ser base64 de 12 bytes');
      if (!base64De(c.tag, 16)) erros.push('cifra.tag deve ser base64 de 16 bytes');
      if (typeof c.dados !== 'string' || c.dados === '' || !RE_BASE64.test(c.dados)) {
        erros.push('cifra.dados deve ser base64 não vazio');
      }
    }
  } else if (m.formato === 'aberto' && !objeto(m.fila)) {
    erros.push('fila deve ser um objeto');
  }
  return { ok: erros.length === 0, erros };
}

/**
 * Confere o envelope da fila decifrada: versão, jogo, data, rascunho e dias de 1 a N sem lacuna.
 * Os campos de cada dia ficam com o `validarFila` do jogo.
 * @param {unknown} fila
 * @param {{ jogo: string, modo: 'final' | 'parcial' }} opcoes
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarEnvelopeFila(fila, { jogo, modo }) {
  /** @type {string[]} */
  const erros = [];
  if (!objeto(fila)) return { ok: false, erros: ['fila deve ser um objeto'] };
  const f = /** @type {Record<string, any>} */ (fila);
  if (f.versao !== 1) erros.push('versao deve ser 1');
  if (f.jogo !== jogo) erros.push(`jogo deve ser '${jogo}'`);
  if (!dataIso(f.geradoEm)) erros.push('geradoEm deve ser data ISO');
  if (typeof f.rascunho !== 'boolean') erros.push('rascunho deve ser booleano');
  if (!Array.isArray(f.dias) || f.dias.length < 1 || f.dias.length > MAX_DIAS) {
    erros.push(`dias deve ter de 1 a ${MAX_DIAS} itens`);
    return { ok: false, erros };
  }
  f.dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    if (!objeto(d)) erros.push(`dia ${i + 1}: deve ser um objeto`);
    else if (d.dia !== i + 1) erros.push(`dia ${i + 1}: dia deve ser ${i + 1} (sem lacuna nem repetição)`);
  });
  if (modo === 'final' && f.rascunho !== false) erros.push('modo final: rascunho deve ser false');
  return { ok: erros.length === 0, erros };
}
