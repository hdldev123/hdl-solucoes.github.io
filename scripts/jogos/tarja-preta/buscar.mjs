// Busca na Wikipédia em português para a curadoria da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, TP-11 e TP-12).
// Um pedido por vez, com intervalo e `maxlag`, identificado pelo User-Agent. O terminal mostra só contagens; as mensagens
// (com o número da linha, sem conteúdo) vão para o relatório da busca.

export const USER_AGENT = 'HDL-Jogos-Curadoria/1.0 (+https://www.hdlsolucoes.dev.br/jogos/)';
export const ENDPOINT = 'https://pt.wikipedia.org/w/api.php';
export const INTERVALO_MS = 500;
export const MAXLAG = 5;
export const DIAS_DE_VISITAS = 60;
const TENTATIVAS = 3;
const TIMEOUT_MS = 30000;
const ESPERA_PADRAO_MS = 5000;
const ESPERA_MAXIMA_MS = 30000;

/** Chave de uma página em artigos.json: espaço e `_` iguais, sem espaço repetido nem nas pontas. @param {string} pagina */
export const chaveDeBusca = (pagina) => String(pagina).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

/** @param {string} titulo */
export function urlDaBusca(titulo) {
  const p = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    redirects: '1',
    maxlag: String(MAXLAG),
    titles: titulo,
    prop: 'extracts|revisions|info|pageprops|pageviews',
    exintro: '1',
    explaintext: '1',
    exlimit: '1',
    rvprop: 'ids|timestamp',
    ppprop: 'disambiguation',
    pvipdays: String(DIAS_DE_VISITAS),
  });
  return `${ENDPOINT}?${p.toString()}`;
}

/**
 * Média de visitas por mês, a partir das visitas diárias dos últimos dias (null se não vieram).
 * @param {unknown} visitasPorDia objeto { 'AAAA-MM-DD': número | null }
 * @returns {number | null}
 */
export function visitasPorMes(visitasPorDia) {
  if (typeof visitasPorDia !== 'object' || visitasPorDia === null) return null;
  const valores = Object.values(visitasPorDia).filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (valores.length === 0) return null;
  const soma = valores.reduce((a, b) => a + b, 0);
  return Math.round((soma / valores.length) * 30);
}

/**
 * Lê a resposta da API. Devolve o artigo ou um motivo curto (sem conteúdo).
 * @param {any} json
 * @param {string} agora ISO
 * @returns {{ ok: true, artigo: Record<string, unknown> } | { ok: false, motivo: string }}
 */
export function lerResposta(json, agora) {
  const pagina = json?.query?.pages?.[0];
  if (!pagina || typeof pagina !== 'object') return { ok: false, motivo: 'resposta sem página' };
  if (pagina.missing || pagina.invalid) return { ok: false, motivo: 'página inexistente' };
  if (pagina.ns !== undefined && pagina.ns !== 0) return { ok: false, motivo: 'página fora do espaço de artigos' };
  if (pagina.pageprops && 'disambiguation' in pagina.pageprops) return { ok: false, motivo: 'página de desambiguação' };
  const rev = pagina.revisions?.[0];
  if (typeof pagina.title !== 'string' || !Number.isInteger(pagina.pageid)) return { ok: false, motivo: 'resposta sem título' };
  if (!rev || !Number.isInteger(rev.revid) || typeof rev.timestamp !== 'string') return { ok: false, motivo: 'resposta sem revisão' };
  if (typeof pagina.extract !== 'string' || pagina.extract.trim() === '') return { ok: false, motivo: 'página sem introdução' };
  return {
    ok: true,
    artigo: {
      titulo: pagina.title,
      pageid: pagina.pageid,
      revid: rev.revid,
      dataRevisao: rev.timestamp.slice(0, 10),
      extrato: pagina.extract,
      visitas: visitasPorMes(pagina.pageviews),
      buscadoEm: agora,
    },
  };
}

/**
 * Um pedido, com nova tentativa quando o servidor pede calma (maxlag, 429, 503). 403 e 401 são fatais: o script para.
 * @param {string} titulo
 * @param {{ fetchFn: typeof fetch, esperar: (ms: number) => Promise<void>, agora: () => string }} deps
 * @returns {Promise<{ ok: true, artigo: Record<string, unknown> } | { ok: false, motivo: string, fatal?: boolean }>}
 */
export async function buscarPagina(titulo, { fetchFn, esperar, agora }) {
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    let resposta;
    try {
      resposta = await fetchFn(urlDaBusca(titulo), { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      return { ok: false, motivo: 'falha de rede' };
    }
    if (resposta.status === 403 || resposta.status === 401) return { ok: false, motivo: `recusada pela Wikipédia (HTTP ${resposta.status})`, fatal: true };
    let json = null;
    if (resposta.ok) {
      try {
        json = await resposta.json();
      } catch {
        return { ok: false, motivo: 'resposta que não é JSON' };
      }
    }
    const pedeCalma = resposta.status === 429 || resposta.status === 503 || json?.error?.code === 'maxlag';
    if (pedeCalma) {
      if (tentativa === TENTATIVAS) return { ok: false, motivo: 'Wikipédia ocupada; tente mais tarde', fatal: true };
      const segundos = Number(resposta.headers?.get?.('retry-after'));
      await esperar(Number.isFinite(segundos) && segundos > 0 ? Math.min(segundos * 1000, ESPERA_MAXIMA_MS) : ESPERA_PADRAO_MS);
      continue;
    }
    if (!resposta.ok) return { ok: false, motivo: `erro HTTP ${resposta.status}` };
    return lerResposta(json, agora());
  }
  return { ok: false, motivo: 'Wikipédia ocupada; tente mais tarde', fatal: true };
}

/**
 * Busca, uma de cada vez, as páginas que faltam em `artigos` (ou todas as `refazer`). Não grava nada: devolve o novo
 * conjunto e as contagens.
 * @param {{
 *   linhas: { numero: number, pagina: string }[],
 *   artigos: Record<string, any>,
 *   refazer?: (linha: any) => boolean,
 *   fetchFn: typeof fetch,
 *   esperar: (ms: number) => Promise<void>,
 *   agora: () => string,
 * }} p
 * @returns {Promise<{ artigos: Record<string, any>, novas: number, jaTinham: number, comProblema: number, problemas: string[], mudaram: string[], interrompida: boolean }>}
 */
export async function buscarArtigos({ linhas, artigos, refazer = () => false, fetchFn, esperar, agora }) {
  const resultado = { artigos: { ...artigos }, novas: 0, jaTinham: 0, comProblema: 0, /** @type {string[]} */ problemas: [], /** @type {string[]} */ mudaram: [], interrompida: false };
  /** @type {Set<string>} */
  const vistas = new Set();
  let primeiro = true;
  for (const linha of linhas) {
    const chave = chaveDeBusca(linha.pagina);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    if (resultado.artigos[chave] && !refazer(linha)) {
      resultado.jaTinham += 1;
      continue;
    }
    if (!primeiro) await esperar(INTERVALO_MS);
    primeiro = false;
    const r = await buscarPagina(chave, { fetchFn, esperar, agora });
    if (r.ok) {
      const antigo = resultado.artigos[chave];
      const mudou = Boolean(antigo) && antigo.revid !== r.artigo.revid;
      if (mudou) resultado.mudaram.push(`linha ${linha.numero}: a revisão mudou; leia de novo e marque revisado`);
      resultado.artigos[chave] = mudou || antigo?.mudouRevisao ? { ...r.artigo, mudouRevisao: true } : r.artigo;
      resultado.novas += 1;
      continue;
    }
    resultado.comProblema += 1;
    resultado.problemas.push(`linha ${linha.numero}, coluna pagina: ${r.motivo}`);
    if (r.fatal) {
      resultado.interrompida = true;
      break;
    }
  }
  return resultado;
}
