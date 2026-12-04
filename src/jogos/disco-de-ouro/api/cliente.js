// @ts-check
// Cliente da API dos jogos (C2). Erros viram ErroApi com status e código; falha de rede tem status 0.
import { JOGO, URL_API } from '../contrato.js';

export class ErroApi extends Error {
  /** @param {number} status @param {string | undefined} codigo @param {string} mensagem */
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

/**
 * @param {string} metodo @param {string} rota
 * @param {{ query?: Record<string, string>, corpo?: unknown }} [opcoes]
 * @param {typeof fetch} [fetchFn]
 */
async function pedir(metodo, rota, { query = {}, corpo } = {}, fetchFn = fetch) {
  const qs = new URLSearchParams({ jogo: JOGO, ...query }).toString();
  let resposta;
  try {
    resposta = await fetchFn(`${URL_API}/${rota}?${qs}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi(0, 'rede', 'Sem conexão com o servidor.');
  }
  if (resposta.status === 204) return null;
  let dados = null;
  try {
    dados = await resposta.json();
  } catch {
    dados = null;
  }
  if (!resposta.ok) throw new ErroApi(resposta.status, dados?.codigo, dados?.erro || 'Falha na comunicação com o servidor.');
  // 200 sem JSON (ex.: só o Vite rodando, que devolve a página): trata como servidor indisponível.
  if (dados === null || typeof dados !== 'object') throw new ErroApi(0, 'rede', 'Resposta inválida do servidor.');
  return dados;
}

/** @param {typeof fetch} [fetchFn] */
export function criarClienteApi(fetchFn = fetch) {
  return {
    /** @returns {Promise<import('../contrato.js').RespostaSessao>} */
    sessao: () => pedir('GET', 'sessao', {}, fetchFn),
    /** @param {number} ano @param {string} musicaId @param {string} [turnstile] @returns {Promise<import('../contrato.js').RespostaVoto>} */
    votar: (ano, musicaId, turnstile) => pedir('POST', 'votos', { corpo: { ano, musicaId, ...(turnstile ? { turnstile } : {}) } }, fetchFn),
    /** @param {number} ano */
    retirarVoto: (ano) => pedir('DELETE', 'votos', { query: { ano: String(ano) } }, fetchFn),
    /** @returns {Promise<import('../contrato.js').RespostaRankings>} */
    rankings: () => pedir('GET', 'rankings', {}, fetchFn),
    /** @param {string} id @param {string} campeaoId @param {number} participantes */
    registrarCampea: (id, campeaoId, participantes) => pedir('POST', 'mata-mata', { corpo: { id, campeaoId, participantes } }, fetchFn),
    /** @returns {Promise<import('../contrato.js').RespostaCampeas>} */
    campeas: (limite = 50) => pedir('GET', 'mata-mata', { query: { limite: String(limite) } }, fetchFn),
  };
}

export const api = criarClienteApi((...args) => fetch(...args));
