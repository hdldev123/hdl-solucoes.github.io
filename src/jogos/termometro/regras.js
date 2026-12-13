// @ts-check
// Regras puras do Termômetro (docs/jogos/termometro/PLANO.md, seção 6). As mesmas rodam no aparelho e no servidor.
// Vai para o navegador: não importa nada de api/ e NUNCA importa a lista de palavras (só o total e o SHA-256 de cada versão).
// Só ES2020 e `atob` (global no Node 16+ e nos navegadores). Não altera o estado recebido: `aplicar` devolve um estado novo.
import { codigoDaFaixa } from '../diario/comunidade.js';
import { VOCABULARIOS } from './vocabulario-info.gerado.js';

/** Teto de palpites (TM-10), com as dicas. O milésimo sem acerto encerra a partida. */
export const MAX_PALPITES = 1000;
/** Dicas por dia (TM-Q1, decisão do dev). */
export const MAX_DICAS = 3;
/** `valor` de quem não acertou (desistência ou teto): cai na última faixa, a aberta (TM-11). */
export const VALOR_NAO_ACERTOU = MAX_PALPITES + 1;
/** Jogada que pede uma dica e jogada que desiste (TM-07). */
export const JOGADA_DICA = -1;
export const JOGADA_DESISTIR = -2;
/** Faixas da comunidade, em palpites: 15 faixas, a última aberta ("Não acertou"). */
export const LIMITES = Object.freeze([5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 500, 1000]);
/** Posição máxima de que a dica parte quando ainda não há palpite (e teto da "melhor posição" da dica). */
const REFERENCIA_MAXIMA = 1000;

/**
 * Temperatura pela posição (TM-12): `ate` é a última posição da faixa; a última é aberta.
 * @type {readonly { readonly id: string, readonly ate: number }[]}
 */
export const TEMPERATURAS = Object.freeze([
  Object.freeze({ id: 'acertou', ate: 1 }),
  Object.freeze({ id: 'fervendo', ate: 10 }),
  Object.freeze({ id: 'muito-quente', ate: 100 }),
  Object.freeze({ id: 'quente', ate: 500 }),
  Object.freeze({ id: 'morno', ate: 2000 }),
  Object.freeze({ id: 'frio', ate: 5000 }),
  Object.freeze({ id: 'gelado', ate: Infinity }),
]);

/**
 * @typedef {{ vocab: number, total: number, ranking: string }} ConteudoTermometro
 * @typedef {{ ids: number[], dicas: number, daDica: number[] }} EstadoTermometro
 *   `ids`: tudo o que contou como palpite, na ordem (as dicas também); `daDica`: os ids que vieram de dica
 * @typedef {{ posicao: Uint16Array, ordem: Uint16Array, secreta: number, total: number }} IndiceTermometro
 *   `posicao[id]` = posição de 1 a total; `ordem[posição - 1]` = id
 */

/**
 * Decodifica o ranking (posição de cada id em Uint16 little-endian, em base64) e confere que é uma permutação de 1 a `total`.
 * @param {unknown} ranking
 * @param {number} total
 * @returns {Uint16Array | null} `posicao` (id → posição), ou null se for inválido
 */
export function decodificarRanking(ranking, total) {
  if (typeof ranking !== 'string' || !Number.isInteger(total) || total < 2 || total > 65535) return null;
  if (ranking.length !== Math.ceil((total * 2) / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(ranking)) return null;
  let binario;
  try {
    binario = atob(ranking);
  } catch {
    return null;
  }
  if (binario.length !== total * 2) return null;
  const posicao = new Uint16Array(total);
  const visto = new Uint8Array(total + 1);
  for (let id = 0; id < total; id++) {
    const p = binario.charCodeAt(id * 2) | (binario.charCodeAt(id * 2 + 1) << 8);
    if (p < 1 || p > total || visto[p]) return null;
    visto[p] = 1;
    posicao[id] = p;
  }
  return posicao;
}

/** Codifica `posicao` (id → posição) como o ranking da fila. Roda no script e nos testes. @param {ArrayLike<number>} posicao */
export function codificarRanking(posicao) {
  const bytes = new Uint8Array(posicao.length * 2);
  for (let id = 0; id < posicao.length; id++) {
    bytes[id * 2] = posicao[id] & 255;
    bytes[id * 2 + 1] = posicao[id] >> 8;
  }
  let texto = '';
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(texto);
}

/**
 * Índices já montados, guardados pelo texto do ranking (o servidor monta o conteúdo a cada envio). Até 3 entradas.
 * A chave é o próprio texto, sem concatenar, para o hash do texto já calculado servir nas milhares de consultas de uma partida.
 * @type {Map<string, { vocab: number, indice: IndiceTermometro | null }>}
 */
const INDICES = new Map();
const MAX_INDICES = 3;

/**
 * Índice do conteúdo do dia, ou null se o conteúdo for inválido (versão desconhecida, total errado, ranking que não é permutação).
 * @param {unknown} conteudo
 * @returns {IndiceTermometro | null}
 */
export function indiceDoConteudo(conteudo) {
  if (typeof conteudo !== 'object' || conteudo === null) return null;
  const { vocab, total, ranking } = /** @type {Record<string, unknown>} */ (conteudo);
  if (typeof vocab !== 'number' || !Object.prototype.hasOwnProperty.call(VOCABULARIOS, vocab)) return null;
  if (total !== VOCABULARIOS[vocab].total || typeof ranking !== 'string') return null;
  const guardado = INDICES.get(ranking);
  if (guardado && guardado.vocab === vocab) return guardado.indice;
  const posicao = decodificarRanking(ranking, total);
  /** @type {IndiceTermometro | null} */
  let indice = null;
  if (posicao) {
    const ordem = new Uint16Array(total);
    for (let id = 0; id < total; id++) ordem[posicao[id] - 1] = id;
    indice = { posicao, ordem, secreta: ordem[0], total };
  }
  if (INDICES.size >= MAX_INDICES) INDICES.delete(/** @type {string} */ (INDICES.keys().next().value));
  INDICES.set(ranking, { vocab, indice });
  return indice;
}

/**
 * Id que a dica entrega (TM-08): a primeira palavra ainda não tentada a partir da posição max(2, metade da melhor posição já vista,
 * limitada a 1.000), subindo até a posição anterior à melhor; se não houver, a mais próxima abaixo do ponto de partida, até a 2.
 * Nunca é a secreta (posição 1). Devolve null se não houver posição livre entre 2 e a anterior à melhor.
 * @param {IndiceTermometro} indice
 * @param {readonly number[]} ids
 * @returns {number | null}
 */
export function idDaDica(indice, ids) {
  // Vocabulário com menos de 1.000 palavras (o do exemplo): o teto vira "uma posição depois da última", para a dica sempre cair numa posição que existe.
  let melhor = Math.min(REFERENCIA_MAXIMA, indice.total + 1);
  for (const id of ids) melhor = Math.min(melhor, indice.posicao[id]);
  const tentados = new Set(ids);
  const livre = (/** @type {number} */ p) => !tentados.has(indice.ordem[p - 1]);
  const partida = Math.max(2, Math.floor(melhor / 2));
  for (let p = partida; p < melhor; p++) if (livre(p)) return indice.ordem[p - 1];
  for (let p = partida - 1; p >= 2; p--) if (livre(p)) return indice.ordem[p - 1];
  return null;
}

/** @returns {EstadoTermometro} */
function estadoInicial() {
  return { ids: [], dicas: 0, daDica: [] };
}

/**
 * Jogada bruta: inteiro de 0 a total - 1 é um palpite; -1 é a dica; -2 é desistir. O resto (e conteúdo inválido) devolve null.
 * @param {unknown} bruta
 * @param {unknown} conteudo
 * @returns {{ id: number } | { dica: true } | { desistir: true } | null}
 */
function lerJogada(bruta, conteudo) {
  const indice = indiceDoConteudo(conteudo);
  if (!indice || typeof bruta !== 'number' || !Number.isInteger(bruta)) return null;
  if (bruta === JOGADA_DICA) return { dica: true };
  if (bruta === JOGADA_DESISTIR) return { desistir: true };
  return bruta >= 0 && bruta < indice.total ? { id: bruta } : null;
}

/** Fim de quem não acertou. @param {string} ultimaAcao */
const naoAcertou = (ultimaAcao) => ({ fim: { codigo: codigoDaFaixa(LIMITES, VALOR_NAO_ACERTOU), valor: VALOR_NAO_ACERTOU }, ultimaAcao });

/**
 * @param {object} estadoAtual
 * @param {object} jogadaLida
 * @param {unknown} conteudo
 * @returns {import('../diario/contrato.js').ResultadoAplicar}
 */
function aplicar(estadoAtual, jogadaLida, conteudo) {
  const estado = /** @type {EstadoTermometro} */ (estadoAtual);
  const indice = indiceDoConteudo(conteudo);
  if (!indice) return { ok: false, codigo: 'conteudo_invalido' };
  if ('desistir' in jogadaLida) {
    return { ok: true, estado: { ids: [...estado.ids], dicas: estado.dicas, daDica: [...estado.daDica] }, ...naoAcertou('desistiu') };
  }

  /** @type {number} */
  let id;
  let dica = false;
  if ('dica' in jogadaLida) {
    if (estado.dicas >= MAX_DICAS) return { ok: false, codigo: 'sem_dica' };
    const dada = idDaDica(indice, estado.ids);
    if (dada === null) return { ok: false, codigo: 'sem_dica' };
    id = dada;
    dica = true;
  } else {
    id = /** @type {{ id: number }} */ (jogadaLida).id;
    if (estado.ids.includes(id)) return { ok: false, codigo: 'repetido' };
  }

  const ids = [...estado.ids, id];
  const novo = { ids, dicas: estado.dicas + (dica ? 1 : 0), daDica: dica ? [...estado.daDica, id] : [...estado.daDica] };
  const n = ids.length;
  if (id === indice.secreta) return { ok: true, estado: novo, fim: { codigo: codigoDaFaixa(LIMITES, n), valor: n }, ultimaAcao: 'acertou' };
  if (n >= MAX_PALPITES) return { ok: true, estado: novo, ...naoAcertou('limite') };
  return { ok: true, estado: novo, fim: null, ultimaAcao: dica ? 'dica' : 'palpite' };
}

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = {
  versao: 1,
  maxJogadas: MAX_PALPITES + 1,
  estadoInicial,
  lerJogada,
  aplicar,
};
