// @ts-check
// Histórico e sequência no aparelho dos jogos diários (docs/jogos/diario/PLANO.md, PA-D16): hdl-jogos:<sigla>:historico,
// até 400 dias. O primeiro resultado do dia vale. A sequência conta dias seguidos com vitória (o jogo diz o que é vitória).
// O hub lê `dias[hoje]` para o selo "Jogado hoje". Falha de armazenamento nunca quebra o jogo.
import { chaveLocal } from './contrato.js';
import { diaValido, somarDias, diasEntre } from './dia.js';
import { lerJson, gravarJson } from '../disco-de-ouro/progresso.js';

export const MAX_DIAS_HISTORICO = 400;

/**
 * @typedef {{ numero: number, codigo: string, vitoria: boolean }} RegistroDia
 * @typedef {{ versao: 1, dias: Record<string, RegistroDia>, melhor: number }} HistoricoLocal
 * @typedef {{ atual: number, melhor: number, jogados: number, vitorias: number }} ResumoSequencia
 */

/** @returns {HistoricoLocal} */
function vazio() {
  return { versao: 1, dias: {}, melhor: 0 };
}

/** @param {unknown} r @returns {r is RegistroDia} */
function registroValido(r) {
  if (!r || typeof r !== 'object') return false;
  const x = /** @type {Record<string, unknown>} */ (r);
  return Number.isInteger(x.numero) && /** @type {number} */ (x.numero) >= 1 && typeof x.codigo === 'string' && x.codigo !== '' && typeof x.vitoria === 'boolean';
}

/** @param {string} sigla @param {Storage | null} [armazenamento] @returns {HistoricoLocal} */
export function lerHistorico(sigla, armazenamento) {
  const chave = chaveLocal(sigla, 'historico');
  const bruto = armazenamento === undefined ? lerJson(chave) : lerJson(chave, armazenamento);
  if (!bruto || bruto.versao !== 1 || !bruto.dias || typeof bruto.dias !== 'object' || Array.isArray(bruto.dias)) return vazio();
  /** @type {Record<string, RegistroDia>} */
  const dias = {};
  for (const [dia, r] of Object.entries(bruto.dias)) {
    if (diaValido(dia) && registroValido(r)) dias[dia] = { numero: r.numero, codigo: r.codigo, vitoria: r.vitoria };
  }
  const melhor = Number.isInteger(bruto.melhor) && bruto.melhor > 0 ? bruto.melhor : 0;
  return { versao: 1, dias, melhor };
}

/** @param {string} sigla @param {HistoricoLocal} historico @param {Storage | null} [armazenamento] */
export function gravarHistorico(sigla, historico, armazenamento) {
  const chave = chaveLocal(sigla, 'historico');
  if (armazenamento === undefined) gravarJson(chave, historico);
  else gravarJson(chave, historico, armazenamento);
}

/** Maior sequência de dias seguidos com vitória. @param {Record<string, RegistroDia>} dias */
function maiorSequencia(dias) {
  const ordenados = Object.keys(dias).filter((d) => dias[d].vitoria).sort();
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
  const dias = { ...historico.dias, [dia]: { numero: registro.numero, codigo: registro.codigo, vitoria: registro.vitoria } };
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
  while (dias[dia]?.vitoria) {
    atual++;
    dia = somarDias(dia, -1);
  }
  const registros = Object.values(dias);
  return {
    atual,
    melhor: Math.max(historico.melhor, maiorSequencia(dias), atual),
    jogados: registros.length,
    vitorias: registros.filter((r) => r.vitoria).length,
  };
}
