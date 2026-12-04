// @ts-check
// Dados do jogo no aparelho (C6). Falha de armazenamento (modo privado, cota) nunca quebra o jogo.
import { CHAVES_LOCAIS } from './contrato.js';
import { novaSemente } from './embaralhar.js';

/** @returns {Storage | null} */
function armazenamentoPadrao() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** @param {string} chave @param {Storage | null} [armazenamento] */
export function lerJson(chave, armazenamento = armazenamentoPadrao()) {
  try {
    const bruto = armazenamento?.getItem(chave);
    return bruto ? JSON.parse(bruto) : null;
  } catch {
    return null;
  }
}

/** @param {string} chave @param {unknown} valor @param {Storage | null} [armazenamento] */
export function gravarJson(chave, valor, armazenamento = armazenamentoPadrao()) {
  try {
    if (valor === null || valor === undefined) armazenamento?.removeItem(chave);
    else armazenamento?.setItem(chave, JSON.stringify(valor));
  } catch {
    // Sem armazenamento, o jogo segue só na memória.
  }
}

/** @param {Storage | null} [armazenamento] */
export function lerSemente(armazenamento = armazenamentoPadrao()) {
  const atual = lerJson(CHAVES_LOCAIS.semente, armazenamento);
  if (Number.isInteger(atual) && atual >= 0 && atual <= 0xffffffff) return atual;
  const nova = novaSemente();
  gravarJson(CHAVES_LOCAIS.semente, nova, armazenamento);
  return nova;
}

/**
 * pendentes: anos votados sem servidor, que ainda precisam ser enviados (decisão do dev, 2026-12-03).
 * @typedef {{ versao: 1, escolhas: Record<string, string>, somenteAparelho: boolean, pendentes: string[] }} ProgressoLocal
 * @param {Storage | null} [armazenamento] @returns {ProgressoLocal}
 */
export function lerProgresso(armazenamento = armazenamentoPadrao()) {
  const p = lerJson(CHAVES_LOCAIS.progresso, armazenamento);
  /** @type {Record<string, string>} */
  const escolhas = {};
  if (p && p.versao === 1 && p.escolhas && typeof p.escolhas === 'object') {
    for (const [ano, id] of Object.entries(p.escolhas)) {
      if (/^\d{4}$/.test(ano) && typeof id === 'string') escolhas[ano] = id;
    }
  }
  const pendentes = Array.isArray(p?.pendentes)
    ? [...new Set(p.pendentes.filter((/** @type {unknown} */ a) => typeof a === 'string' && a in escolhas))]
    : [];
  return { versao: 1, escolhas, somenteAparelho: Boolean(p?.somenteAparelho), pendentes };
}

/** @param {ProgressoLocal} progresso @param {Storage | null} [armazenamento] */
export function gravarProgresso(progresso, armazenamento = armazenamentoPadrao()) {
  gravarJson(CHAVES_LOCAIS.progresso, progresso, armazenamento);
}

/** @param {Storage | null} [armazenamento] */
export function lerVolume(armazenamento = armazenamentoPadrao()) {
  const v = lerJson(CHAVES_LOCAIS.volume, armazenamento);
  return Number.isFinite(v) && v >= 0 && v <= 100 ? v : 80;
}

/** @param {number} volume @param {Storage | null} [armazenamento] */
export function gravarVolume(volume, armazenamento = armazenamentoPadrao()) {
  gravarJson(CHAVES_LOCAIS.volume, Math.round(Math.min(100, Math.max(0, volume))), armazenamento);
}

/** @param {Storage | null} [armazenamento] */
export function lerModoRapido(armazenamento = armazenamentoPadrao()) {
  return lerJson(CHAVES_LOCAIS.modoRapido, armazenamento) === true;
}

/** @param {boolean} ligado @param {Storage | null} [armazenamento] */
export function gravarModoRapido(ligado, armazenamento = armazenamentoPadrao()) {
  gravarJson(CHAVES_LOCAIS.modoRapido, Boolean(ligado), armazenamento);
}
