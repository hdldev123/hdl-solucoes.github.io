// @ts-check
// Dia do desafio dos jogos diários (docs/jogos/diario/PLANO.md, seção 4.1): Brasília, UTC-3 fixo, sem horário de verão.
// Movido sem mudança de src/jogos/primeiro-acorde/contrato.js, que reexporta daqui.
// Vai para o navegador: nunca importe aqui nada de api/.

export const FUSO_BRASILIA_MIN = -180;
const MINUTO_MS = 60 * 1000;
const DIA_MS = 24 * 60 * MINUTO_MS;
export const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;

/** @param {unknown} dia @returns {dia is string} */
export function diaValido(dia) {
  if (typeof dia !== 'string' || !RE_DIA.test(dia)) return false;
  const t = Date.parse(`${dia}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === dia;
}

/** Dia do desafio (AAAA-MM-DD) no horário de Brasília. @param {number} agoraMs */
export function diaDeBrasilia(agoraMs) {
  return new Date(agoraMs + FUSO_BRASILIA_MIN * MINUTO_MS).toISOString().slice(0, 10);
}

/** @param {string} dia @param {number} n */
export function somarDias(dia, n) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
}

/** Dias de `de` até `ate` (negativo se `ate` vem antes). @param {string} de @param {string} ate */
export function diasEntre(de, ate) {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / DIA_MS);
}

/** Instante (ms) da próxima meia-noite de Brasília. @param {number} agoraMs */
export function proximaVirada(agoraMs) {
  return Date.parse(`${somarDias(diaDeBrasilia(agoraMs), 1)}T00:00:00Z`) - FUSO_BRASILIA_MIN * MINUTO_MS;
}

/** Número do desafio: 1 no dia de início. @param {string} inicio @param {string} dia */
export function numeroDoDesafio(inicio, dia) {
  return diasEntre(inicio, dia) + 1;
}
