// @ts-check
// Partida do dia no aparelho (docs/jogos/diario/PLANO.md, D-11): hdl-jogos:<sigla>:partida, só o dia corrente.
// Guarda as jogadas (o estado sai delas, com as regras puras), o fim e o envio do resultado. Falha de armazenamento
// nunca quebra o jogo.
import { chaveLocal } from './contrato.js';
import { diaValido, somarDias } from './dia.js';
import { classificarErroEnvio } from './api.js';
import { lerJson, gravarJson } from '../disco-de-ouro/progresso.js';

export const FORMATO_PARTIDA = 1;

/**
 * `pendente`: o resultado ainda não foi aceito pelo servidor; `enviado`: foi (`registrado` false = já contado antes;
 * `enviadoEm` em ms no relógio do servidor); `descartado`: o servidor não aceita mais (dia passou ou registro recusado).
 * @typedef {{ situacao: 'pendente' } | { situacao: 'enviado', enviadoEm: number, registrado: boolean } | { situacao: 'descartado' }} EnvioLocal
 * @typedef {{ formato: 1, dia: string, regras: number, jogadas: unknown[], fim: import('./contrato.js').FimDePartida | null,
 *   envio: EnvioLocal | null }} PartidaLocal
 */

/** @param {unknown} e @returns {EnvioLocal | null} */
function lerEnvio(e) {
  if (!e || typeof e !== 'object') return null;
  const x = /** @type {Record<string, unknown>} */ (e);
  if (x.situacao === 'pendente') return { situacao: 'pendente' };
  if (x.situacao === 'descartado') return { situacao: 'descartado' };
  if (x.situacao === 'enviado' && typeof x.enviadoEm === 'number' && Number.isFinite(x.enviadoEm)) {
    return { situacao: 'enviado', enviadoEm: x.enviadoEm, registrado: x.registrado === true };
  }
  return null;
}

/**
 * Partida salva de hoje, ou null: sem partida, de outro dia, de outra versão das regras ou corrompida.
 * @param {string} sigla @param {string} hoje @param {number} versaoRegras @param {Storage | null} [armazenamento]
 * @returns {PartidaLocal | null}
 */
export function lerPartida(sigla, hoje, versaoRegras, armazenamento) {
  const chave = chaveLocal(sigla, 'partida');
  const bruto = armazenamento === undefined ? lerJson(chave) : lerJson(chave, armazenamento);
  if (!bruto || typeof bruto !== 'object' || bruto.formato !== FORMATO_PARTIDA) return null;
  if (!diaValido(bruto.dia) || bruto.dia !== hoje || bruto.regras !== versaoRegras || !Array.isArray(bruto.jogadas)) return null;
  const fim = bruto.fim && typeof bruto.fim.codigo === 'string' && bruto.fim.codigo !== ''
    ? { codigo: bruto.fim.codigo, ...(Number.isFinite(bruto.fim.valor) ? { valor: bruto.fim.valor } : {}) }
    : null;
  return { formato: FORMATO_PARTIDA, dia: bruto.dia, regras: versaoRegras, jogadas: bruto.jogadas, fim, envio: lerEnvio(bruto.envio) };
}

/** @param {string} sigla @param {PartidaLocal} partida @param {Storage | null} [armazenamento] */
export function gravarPartida(sigla, partida, armazenamento) {
  const chave = chaveLocal(sigla, 'partida');
  if (armazenamento === undefined) gravarJson(chave, partida);
  else gravarJson(chave, partida, armazenamento);
}

/** @param {string} dia @param {number} versaoRegras @returns {PartidaLocal} */
export function partidaNova(dia, versaoRegras) {
  return { formato: FORMATO_PARTIDA, dia, regras: versaoRegras, jogadas: [], fim: null, envio: null };
}

// ---------- Envio pendente de ontem ----------
// Passou da meia-noite com o resultado ainda sem envio: a partida de ontem fica guardada à parte (só ela, além da de hoje)
// e é reenviada na próxima abertura, com o dia de ontem (o servidor aceita hoje e ontem). Mais velha que isso, é apagada.

/** @param {string} sigla */
const chavePendente = (sigla) => chaveLocal(sigla, 'pendente');

/** @param {string} chave @param {unknown} valor @param {Storage | null} [armazenamento] */
function gravarOuApagar(chave, valor, armazenamento) {
  if (armazenamento === undefined) gravarJson(chave, valor);
  else gravarJson(chave, valor, armazenamento);
}

/**
 * Chame ao abrir o jogo, antes de ler a partida de hoje. Se a partida guardada é de ontem, terminou e ainda não foi
 * enviada, passa para a chave de pendentes; qualquer outra partida de outro dia é apagada. A de hoje não é tocada.
 * @param {string} sigla @param {string} hoje @param {Storage | null} [armazenamento]
 */
export function rotacionarPartida(sigla, hoje, armazenamento) {
  const lerChave = (/** @type {string} */ c) => (armazenamento === undefined ? lerJson(c) : lerJson(c, armazenamento));
  const chave = chaveLocal(sigla, 'partida');
  const bruto = lerChave(chave);
  if (bruto && typeof bruto === 'object' && bruto.dia !== hoje) {
    const pendente = bruto.formato === FORMATO_PARTIDA && bruto.dia === somarDias(hoje, -1) && Array.isArray(bruto.jogadas)
      && typeof bruto.fim?.codigo === 'string' && bruto.envio?.situacao === 'pendente';
    if (pendente) {
      gravarOuApagar(chavePendente(sigla), { formato: FORMATO_PARTIDA, dia: bruto.dia, regras: bruto.regras, jogadas: bruto.jogadas, fim: bruto.fim, envio: { situacao: 'pendente' } }, armazenamento);
    }
    gravarOuApagar(chave, null, armazenamento);
  }
  lerPendenteAnterior(sigla, hoje, armazenamento);
}

/**
 * Partida de ontem com envio pendente, ou null. Pendente de anteontem para trás (ou ilegível) é apagado aqui.
 * @param {string} sigla @param {string} hoje @param {Storage | null} [armazenamento]
 * @returns {{ dia: string, jogadas: unknown[] } | null}
 */
export function lerPendenteAnterior(sigla, hoje, armazenamento) {
  const chave = chavePendente(sigla);
  const bruto = armazenamento === undefined ? lerJson(chave) : lerJson(chave, armazenamento);
  if (!bruto) return null;
  if (typeof bruto === 'object' && bruto.dia === somarDias(hoje, -1) && Array.isArray(bruto.jogadas)) return { dia: bruto.dia, jogadas: bruto.jogadas };
  gravarOuApagar(chave, null, armazenamento);
  return null;
}

/**
 * Tenta enviar o resultado pendente de ontem. Enviado, recusado pelo servidor (dia ou registro) ou vencido: apaga.
 * Falha de rede ou do servidor: mantém para a próxima abertura. Sem Turnstile aqui: quem chama só usa com o aparelho verificado.
 * @param {string} sigla @param {string} hoje
 * @param {(corpo: { dia: string, jogadas: unknown[] }) => Promise<unknown>} enviar @param {Storage | null} [armazenamento]
 * @returns {Promise<'nenhum' | 'enviado' | 'descartado' | 'pendente'>}
 */
export async function reenviarPendenteAnterior(sigla, hoje, enviar, armazenamento) {
  const pendente = lerPendenteAnterior(sigla, hoje, armazenamento);
  if (!pendente) return 'nenhum';
  try {
    await enviar({ dia: pendente.dia, jogadas: pendente.jogadas });
  } catch (erro) {
    const tipo = classificarErroEnvio(erro);
    if (tipo !== 'dia' && tipo !== 'invalido') return 'pendente';
    gravarOuApagar(chavePendente(sigla), null, armazenamento);
    return 'descartado';
  }
  gravarOuApagar(chavePendente(sigla), null, armazenamento);
  return 'enviado';
}
