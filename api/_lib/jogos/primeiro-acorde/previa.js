// Prévia do dia no servidor (docs/jogos/primeiro-acorde/PLANO.md, seção 4.5): lê só o campo `preview` de
// api.deezer.com/track/{id} e entrega a URL assinada ao navegador. Nunca baixa áudio.
// Cache em memória e no Redis, por no máximo 10 min (o token do Deezer vale 15 min).
import { reportarErro } from '../../monitoramento.js';
import { URL_API_DEEZER } from '../../../../src/jogos/disco-de-ouro/contrato.js';
import { RE_LINK_PREVIA } from '../../../../src/jogos/primeiro-acorde/contrato.js';

const MARGEM_MS = 5 * 60 * 1000;
const TTL_MAXIMO = 600;
const TTL_MINIMO = 30;
const PADRAO_MS = 10 * 60 * 1000;
const VALIDADE_MAXIMA_MS = 24 * 60 * 60 * 1000;
const FALHA_MS =60 * 1000;
const TIMEOUT_MS = 4000;

/** @type {Map<string, { url: string, expiraEm: string }>} */
const memoria = new Map();
/** @type {Map<string, number>} id → instante (ms) até o qual não se insiste no Deezer */
const falhas = new Map();
/** @type {Map<string, Promise<{ url: string, expiraEm: string } | null>>} */
const emAndamento = new Map();

/** Só para os testes. */
export function _limparCachePrevias() {
  memoria.clear();
  falhas.clear();
  emAndamento.clear();
}

/** @param {{ url?: unknown, expiraEm?: unknown } | null} previa @param {number} agora */
function aindaVale(previa, agora) {
  if (!previa || typeof previa.url !== 'string' || typeof previa.expiraEm !== 'string') return false;
  if (!RE_LINK_PREVIA.test(previa.url)) return false;
  return Date.parse(previa.expiraEm) - agora >= MARGEM_MS;
}

/**
 * @param {{ redis: any, chaves: { prefixo: string }, agora: number, fetchFn: typeof fetch }} ctx
 * @param {number} deezerId
 * @returns {Promise<{ url: string, expiraEm: string } | null>}
 */
export async function obterPrevia(ctx, deezerId) {
  const id = String(deezerId);
  const agora = ctx.agora;
  const guardada = memoria.get(id);
  if (aindaVale(guardada ?? null, agora)) return /** @type {any} */ (guardada);
  if ((falhas.get(id) ?? 0) > agora) return null;

  const chave = `${ctx.chaves.prefixo}:pa:previa:${id}`;
  try {
    const bruto = await ctx.redis.get(chave);
    // O Upstash devolve o JSON já convertido em objeto; o Redis falso dos testes pode devolver texto.
    const previa = typeof bruto === 'string' ? JSON.parse(bruto) : bruto;
    if (aindaVale(previa, agora)) {
      const certa = { url: previa.url, expiraEm: previa.expiraEm };
      memoria.set(id, certa);
      return certa;
    }
  } catch {
    // Falha do Redis aqui não derruba a rota: segue para o Deezer.
  }

  // Várias requisições ao mesmo tempo esperam a mesma chamada ao Deezer.
  let promessa = emAndamento.get(id);
  if (!promessa) {
    promessa = buscarNoDeezer(ctx, id, chave).finally(() => emAndamento.delete(id));
    emAndamento.set(id, promessa);
  }
  return promessa;
}

async function buscarNoDeezer(ctx, id, chave) {
  const agora = ctx.agora;
  const falhar = (motivo) => {
    console.error(`[primeiro-acorde] prévia indisponível (${motivo}).`);
    reportarErro(`O trecho da música do dia não veio do Deezer: ${motivo}.`, { origem: 'jogos:primeiro-acorde', nivel: 'warning' });
    falhas.set(id, agora + FALHA_MS);
    return null;
  };
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), TIMEOUT_MS);
  let dados;
  try {
    const resposta = await ctx.fetchFn(`${URL_API_DEEZER}/track/${id}`, { signal: controlador.signal });
    dados = await resposta.json();
  } catch (erro) {
    return falhar(erro?.name === 'AbortError' ? 'tempo esgotado' : 'falha de rede');
  } finally {
    clearTimeout(timer);
  }
  if (!dados || typeof dados !== 'object' || dados.error) return falhar('o Deezer recusou a faixa');
  if (dados.readable === false) return falhar('faixa não disponível');
  const url = dados.preview;
  if (typeof url !== 'string' || !RE_LINK_PREVIA.test(url)) return falhar('sem prévia');

  const exp = /hdnea=exp=(\d+)/.exec(url);
  // Sem token a validade é presumida; com `exp=` mal formado a URL não é confiável.
  const expiraMs = exp ? Number(exp[1]) * 1000 : url.includes('hdnea=exp=') ? Number.NaN : agora + PADRAO_MS;
  // Só vale uma validade entre 5 min e 24 h à frente; fora disso a URL é tratada como falha.
  if (!Number.isFinite(expiraMs) || expiraMs <= agora + MARGEM_MS || expiraMs > agora + VALIDADE_MAXIMA_MS) {
    return falhar('validade da prévia fora do esperado');
  }
  const previa = { url, expiraEm: new Date(expiraMs).toISOString() };
  memoria.set(id, previa);

  const ttl = Math.min(TTL_MAXIMO, Math.floor((expiraMs - agora) / 1000) - MARGEM_MS / 1000);
  if (ttl >= TTL_MINIMO) {
    try {
      await ctx.redis.set(chave, JSON.stringify(previa), { ex: ttl });
    } catch {
      // O cache em memória basta.
    }
  }
  return previa;
}
