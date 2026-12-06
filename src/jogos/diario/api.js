// @ts-check
// Cliente da API comum dos jogos diários (docs/jogos/diario/PLANO.md, 4.6). Erro vira ErroApiJogo com status, código e corpo
// (os 409 trazem `dia` e `agora`). Falha de rede tem status 0.
import { ROTAS_API, URL_API } from './contrato.js';
import { diaDeBrasilia, diaValido } from './dia.js';

export class ErroApiJogo extends Error {
  /**
   * @param {number} status @param {string | undefined} codigo @param {string} mensagem
   * @param {import('./contrato.js').RespostaErroDiario | null} [corpo]
   */
  constructor(status, codigo, mensagem, corpo = null) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.corpo = corpo;
  }
}

/**
 * @param {string} metodo @param {string} url @param {unknown} corpo @param {'omit' | 'same-origin'} credenciais
 * @param {typeof fetch} fetchFn
 */
async function pedir(metodo, url, corpo, credenciais, fetchFn) {
  let resposta;
  try {
    resposta = await fetchFn(url, {
      method: metodo,
      credentials: credenciais,
      headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApiJogo(0, 'rede', 'Sem conexão com o servidor.');
  }
  let dados = null;
  try {
    dados = await resposta.json();
  } catch {
    dados = null;
  }
  if (!resposta.ok) throw new ErroApiJogo(resposta.status, dados?.codigo, dados?.erro || 'Falha na comunicação com o servidor.', dados);
  // 200 sem JSON (ex.: só o Vite rodando, que devolve a página): trata como servidor indisponível.
  if (dados === null || typeof dados !== 'object') throw new ErroApiJogo(0, 'rede', 'Resposta inválida do servidor.');
  return dados;
}

/**
 * `desafio` e `comunidade` são públicos (sem cookie: a CDN pode guardar a resposta); `resultado` leva a sessão.
 * @param {string} slug @param {typeof fetch} [fetchFn]
 */
export function criarClienteDiario(slug, fetchFn = (...args) => fetch(...args)) {
  const jogo = encodeURIComponent(slug);
  return {
    /** @param {string} dia @returns {Promise<import('./contrato.js').RespostaDesafioDiario>} */
    desafio: (dia) => pedir('GET', `${URL_API}/${ROTAS_API.desafio}?jogo=${jogo}&dia=${encodeURIComponent(dia)}`, undefined, 'omit', fetchFn),
    /** @param {import('./contrato.js').CorpoResultado} corpo @returns {Promise<import('./contrato.js').RespostaResultado>} */
    enviarResultado: (corpo) => pedir('POST', `${URL_API}/${ROTAS_API.resultado}?jogo=${jogo}`, corpo, 'same-origin', fetchFn),
    /** @param {string} dia @returns {Promise<import('./contrato.js').RespostaComunidade>} */
    comunidade: (dia) => pedir('GET', `${URL_API}/${ROTAS_API.comunidade}?jogo=${jogo}&dia=${encodeURIComponent(dia)}`, undefined, 'omit', fetchFn),
  };
}

/** @typedef {ReturnType<typeof criarClienteDiario>} ClienteDiario */

const MAX_CORRECOES = 2;

/**
 * Pede o desafio do dia pelo relógio do aparelho (mais o `deslocamento` já conhecido). Se o servidor responde 409
 * `dia_diferente` (relógio adiantado ou atrasado), refaz o pedido com o dia dele e guarda a diferença entre os relógios.
 * @param {ClienteDiario} cliente
 * @param {{ agora?: () => number, deslocamento?: number }} [opcoes] deslocamento = relógio do servidor − relógio do aparelho, em ms
 * @returns {Promise<{ resposta: import('./contrato.js').RespostaDesafioDiario, deslocamento: number }>}
 */
export async function carregarDesafioDoDia(cliente, { agora = Date.now, deslocamento = 0 } = {}) {
  let desloc = deslocamento;
  let dia = diaDeBrasilia(agora() + desloc);
  for (let tentativa = 0; ; tentativa++) {
    try {
      return { resposta: await cliente.desafio(dia), deslocamento: desloc };
    } catch (erro) {
      const corpo = erro instanceof ErroApiJogo && erro.status === 409 && erro.codigo === 'dia_diferente' ? erro.corpo : null;
      if (!corpo || tentativa >= MAX_CORRECOES || !diaValido(corpo.dia) || corpo.dia === dia) throw erro;
      const servidor = Date.parse(corpo.agora ?? '');
      if (Number.isFinite(servidor)) desloc = servidor - agora();
      dia = corpo.dia;
    }
  }
}

/**
 * Como o envio do resultado terminou, para a casca escolher o texto e a ação (D-19).
 * @param {unknown} erro
 * @returns {'rede' | 'verificacao_necessaria' | 'verificacao_falhou' | 'dia' | 'invalido' | 'limite' | 'indisponivel' | 'generico'}
 */
export function classificarErroEnvio(erro) {
  if (!(erro instanceof ErroApiJogo) || erro.status === 0) return 'rede';
  if (erro.codigo === 'verificacao_necessaria') return 'verificacao_necessaria';
  if (erro.codigo === 'verificacao_falhou') return 'verificacao_falhou';
  if (erro.codigo === 'dia_diferente' || erro.codigo === 'sem_desafio') return 'dia';
  if (erro.codigo === 'resultado_invalido' || erro.codigo === 'corpo_invalido') return 'invalido';
  if (erro.status === 413) return 'invalido';
  if (erro.status === 429) return 'limite';
  if (erro.status >= 500) return 'indisponivel';
  return 'generico';
}
