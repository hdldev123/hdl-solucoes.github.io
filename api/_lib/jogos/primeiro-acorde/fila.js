// Fila do Primeiro Acorde no servidor (docs/jogos/primeiro-acorde/PLANO.md, seções 4.4 e PA-D18).
// A fila vem de fila.gerada.js (cifrada, chave PRIMEIRO_ACORDE_CHAVE) ou, fora de produção, de fila.exemplo.js.
// Nada daqui vai para o navegador.
import {
  diaDeBrasilia, numeroDoDesafio,
} from '../../../../src/jogos/primeiro-acorde/contrato.js';
import { emMaquinaLocal, emProducao } from '../sessao.js';
import { chaveValida, decifrar } from './cifra.js';
import exemplo from './fila.exemplo.js';
import gerada from './fila.gerada.js';
import { validarFila, validarModuloFila } from './validar-fila.js';
import { reportarErro } from '../../monitoramento.js';

const RELER_FALHA_MS = 60 * 1000;
/** @type {{ inicio: string | null, fila: any, exemplo: boolean } | null | undefined} */
let cache;
let falhouEm = 0;

const log = (motivo) => {
  console.error(`[primeiro-acorde] fila indisponível: ${motivo}`);
  reportarErro(`Fila indisponível: ${motivo}`, { origem: 'jogos:primeiro-acorde' });
};

/**
 * Prepara o módulo da fila. `null` = sem fila neste ambiente (o servidor registra o motivo no log).
 * @param {unknown} modulo conteúdo de fila.gerada.js
 * @param {Record<string, string | undefined>} [env]
 * @param {number} [agora]
 * @returns {{ inicio: string | null, fila: any, exemplo: boolean } | null}
 */
export function prepararFila(modulo, env = process.env, agora = Date.now()) {
  const producao = emProducao(env);
  const doExemplo = () => ({ inicio: diaDeBrasilia(agora), fila: exemplo.fila, exemplo: true });

  if (modulo === null || modulo === undefined) {
    if (producao) { log('fila vazia em produção.'); return null; }
    return doExemplo();
  }
  if (modulo === exemplo) {
    if (producao) { log('a fila de exemplo não vale em produção.'); return null; }
    return doExemplo();
  }

  const chave = env.PRIMEIRO_ACORDE_CHAVE;
  if (/** @type {any} */ (modulo).formato === 'cifrado' && !chave) {
    if (emMaquinaLocal(env)) return doExemplo();
    log('PRIMEIRO_ACORDE_CHAVE ausente.');
    return null;
  }
  const modulo_ = validarModuloFila(modulo);
  if (!modulo_.ok) { log(`módulo inválido (${modulo_.erros.slice(0, 3).join('; ')}).`); return null; }
  const m = /** @type {any} */ (modulo);

  let fila;
  if (m.formato === 'cifrado') {
    if (!chaveValida(chave)) { log('PRIMEIRO_ACORDE_CHAVE inválida (chave errada?).'); return null; }
    try {
      fila = JSON.parse(decifrar(m.cifra, /** @type {string} */ (chave)));
    } catch {
      log('não foi possível decifrar (chave errada?).');
      return null;
    }
  } else {
    fila = m.fila;
  }
  const v = validarFila(fila, { modo: 'parcial' });
  if (!v.ok) { log(`fila inválida (${v.erros.slice(0, 3).join('; ')}).`); return null; }
  if (fila.rascunho && producao) { log('fila em rascunho não vale em produção.'); return null; }
  return { inicio: m.inicio, fila, exemplo: false };
}

/** Fila em memória; uma falha fica guardada por 1 minuto, para não decifrar e validar a cada requisição. */
export function carregarFila(env = process.env, agora = Date.now()) {
  // A fila de exemplo começa "hoje": o início acompanha o dia atual, não o dia da primeira carga.
  if (cache?.exemplo) return { ...cache, inicio: diaDeBrasilia(agora) };
  if (cache) return cache;
  if (cache === null && falhouEm && agora - falhouEm < RELER_FALHA_MS) return null;
  cache = prepararFila(gerada, env, agora);
  if (!cache) falhouEm = agora;
  return cache?.exemplo ? { ...cache, inicio: diaDeBrasilia(agora) } : cache;
}

/** Só para os testes. */
export function _limparCacheFila() {
  cache = undefined;
  falhouEm = 0;
}

/**
 * O desafio de um dia. `dados` é o resultado de prepararFila (ou null).
 * @param {{ inicio: string | null, fila: any } | null} dados
 * @param {string} dia AAAA-MM-DD (Brasília)
 * @returns {{ tipo: 'sem_desafio', motivo: 'antes_do_inicio' | 'fila_encerrada' | 'indisponivel', comecaEm: string | null }
 *   | { tipo: 'ativo', numero: number, desafio: import('../../../../src/jogos/primeiro-acorde/contrato.js').DiaFila }}
 */
export function desafioDoDia(dados, dia) {
  if (!dados) return { tipo: 'sem_desafio', motivo: 'indisponivel', comecaEm: null };
  if (!dados.inicio) return { tipo: 'sem_desafio', motivo: 'antes_do_inicio', comecaEm: null };
  const numero = numeroDoDesafio(dados.inicio, dia);
  if (numero < 1) return { tipo: 'sem_desafio', motivo: 'antes_do_inicio', comecaEm: dados.inicio };
  const desafio = dados.fila.dias[numero - 1];
  if (!desafio) {
    log('os desafios da fila acabaram.');
    return { tipo: 'sem_desafio', motivo: 'fila_encerrada', comecaEm: null };
  }
  return { tipo: 'ativo', numero, desafio };
}
