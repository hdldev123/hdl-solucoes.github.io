// @ts-check
// Histórico e sequência no aparelho (PLANO 4.7, PA-D16). Falha de armazenamento nunca quebra o jogo.
import { CHAVES_LOCAIS, RESULTADOS, diaValido, somarDias, diasEntre } from './contrato.js';
import { lerJson, gravarJson } from '../disco-de-ouro/progresso.js';

export const MAX_DIAS_HISTORICO = 400;
const RE_MARCAS = /^[aep]{0,4}$/;

/**
 * @typedef {import('./contrato.js').Resultado} Resultado
 * @typedef {{ numero: number, resultado: Resultado, historico: string }} RegistroDia
 * @typedef {{ versao: 1, dias: Record<string, RegistroDia>, melhor: number }} HistoricoLocal
 * @typedef {{ atual: number, melhor: number, jogados: number, acertos: number, distribuicao: Record<Resultado, number> }} ResumoSequencia
 */

/** @returns {HistoricoLocal} */
function vazio() {
  return { versao: 1, dias: {}, melhor: 0 };
}

/** @param {unknown} r @returns {r is RegistroDia} */
function registroValido(r) {
  if (!r || typeof r !== 'object') return false;
  const x = /** @type {Record<string, unknown>} */ (r);
  return (
    Number.isInteger(x.numero) &&
    /** @type {number} */ (x.numero) >= 1 &&
    typeof x.resultado === 'string' &&
    RESULTADOS.includes(x.resultado) &&
    typeof x.historico === 'string' &&
    RE_MARCAS.test(x.historico)
  );
}

/** @param {Storage | null} [armazenamento] @returns {HistoricoLocal} */
export function lerHistorico(armazenamento) {
  const bruto = armazenamento === undefined ? lerJson(CHAVES_LOCAIS.historico) : lerJson(CHAVES_LOCAIS.historico, armazenamento);
  if (!bruto || bruto.versao !== 1 || !bruto.dias || typeof bruto.dias !== 'object' || Array.isArray(bruto.dias)) return vazio();
  /** @type {Record<string, RegistroDia>} */
  const dias = {};
  for (const [dia, r] of Object.entries(bruto.dias)) {
    if (diaValido(dia) && registroValido(r)) dias[dia] = { numero: r.numero, resultado: r.resultado, historico: r.historico };
  }
  const melhor = Number.isInteger(bruto.melhor) && bruto.melhor > 0 ? bruto.melhor : 0;
  return { versao: 1, dias, melhor };
}

/** @param {HistoricoLocal} historico @param {Storage | null} [armazenamento] */
export function gravarHistorico(historico, armazenamento) {
  if (armazenamento === undefined) gravarJson(CHAVES_LOCAIS.historico, historico);
  else gravarJson(CHAVES_LOCAIS.historico, historico, armazenamento);
}

/** Maior sequência de dias seguidos sem `x`. @param {Record<string, RegistroDia>} dias */
function maiorSequencia(dias) {
  const ordenados = Object.keys(dias).filter((d) => dias[d].resultado !== 'x').sort();
  let maior = 0;
  let corrente = 0;
  /** @type {string | null} */
  let anterior = null;
  for (const d of ordenados) {
    corrente = anterior !== null && diasEntre(anterior, d) === 1 ? corrente + 1 : 1;
    if (corrente > maior) maior = corrente;
    anterior = d;
  }
  return maior;
}

/**
 * Devolve um histórico novo. Dia que já existe não muda (PA-D16).
 * @param {HistoricoLocal} historico @param {string} dia @param {RegistroDia} registro @returns {HistoricoLocal}
 */
export function registrarResultado(historico, dia, registro) {
  if (!diaValido(dia) || !registroValido(registro) || historico.dias[dia]) return historico;
  const dias = { ...historico.dias, [dia]: { numero: registro.numero, resultado: registro.resultado, historico: registro.historico } };
  const melhor = Math.max(historico.melhor, maiorSequencia(dias));
  const recentes = Object.keys(dias).sort().slice(-MAX_DIAS_HISTORICO);
  /** @type {Record<string, RegistroDia>} */
  const podado = {};
  for (const d of recentes) podado[d] = dias[d];
  return { versao: 1, dias: podado, melhor };
}

/** @param {HistoricoLocal} historico @param {string} hoje @returns {ResumoSequencia} */
export function calcularSequencia(historico, hoje) {
  const { dias } = historico;
  let atual = 0;
  let dia = dias[hoje] ? hoje : somarDias(hoje, -1);
  while (dias[dia] && dias[dia].resultado !== 'x') {
    atual++;
    dia = somarDias(dia, -1);
  }
  /** @type {Record<Resultado, number>} */
  const distribuicao = { 1: 0, 2: 0, 4: 0, 8: 0, x: 0 };
  const registros = Object.values(dias);
  for (const r of registros) distribuicao[r.resultado]++;
  return {
    atual,
    melhor: Math.max(historico.melhor, maiorSequencia(dias), atual),
    jogados: registros.length,
    acertos: registros.filter((r) => r.resultado !== 'x').length,
    distribuicao,
  };
}
