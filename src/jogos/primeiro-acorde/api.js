// @ts-check
// Cliente da API do Primeiro Acorde. Erro vira ErroApiPA com status, código e corpo (os 409 trazem `estado` e `dia`).
// Falha de rede tem status 0.
import { JOGO, ROTAS_API, URL_API } from './contrato.js';

export class ErroApiPA extends Error {
  /**
   * @param {number} status @param {string | undefined} codigo @param {string} mensagem
   * @param {import('./contrato.js').RespostaErro | null} [corpo]
   */
  constructor(status, codigo, mensagem, corpo = null) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.corpo = corpo;
  }
}

/**
 * @param {string} metodo @param {string} rota @param {unknown} corpo @param {typeof fetch} fetchFn
 */
async function pedir(metodo, rota, corpo, fetchFn) {
  let resposta;
  try {
    resposta = await fetchFn(`${URL_API}/${rota}?jogo=${JOGO}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApiPA(0, 'rede', 'Sem conexão com o servidor.');
  }
  let dados = null;
  try {
    dados = await resposta.json();
  } catch {
    dados = null;
  }
  if (!resposta.ok) throw new ErroApiPA(resposta.status, dados?.codigo, dados?.erro || 'Falha na comunicação com o servidor.', dados);
  // 200 sem JSON (ex.: só o Vite rodando, que devolve a página): trata como servidor indisponível.
  if (dados === null || typeof dados !== 'object') throw new ErroApiPA(0, 'rede', 'Resposta inválida do servidor.');
  return dados;
}

/** @param {typeof fetch} [fetchFn] */
export function criarClienteApi(fetchFn = (...args) => fetch(...args)) {
  return {
    /** @returns {Promise<import('./contrato.js').RespostaDesafio>} */
    desafio: () => pedir('GET', ROTAS_API.desafio, undefined, fetchFn),
    /** @param {import('./contrato.js').CorpoPalpite} corpo @returns {Promise<import('./contrato.js').RespostaPalpite>} */
    jogar: (corpo) => pedir('POST', ROTAS_API.palpite, corpo, fetchFn),
  };
}

export const api = criarClienteApi();
