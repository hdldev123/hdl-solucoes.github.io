// @ts-check
// Escolhas do jogador: o servidor manda quando responde; sem servidor, vale o que está no aparelho.
// Votos feitos sem servidor ficam pendentes e são reenviados quando a API volta (decisão do dev, 2026-12-03).
import { ErroApi, api as apiPadrao } from './api/cliente.js';
import { indexarCatalogo } from './contrato.js';
import { gravarProgresso, lerProgresso } from './progresso.js';

/** @typedef {ReturnType<typeof import('./api/cliente.js').criarClienteApi>} ClienteApi */

/**
 * Junta as escolhas: servidor por cima do aparelho, e os anos pendentes do aparelho por cima de tudo.
 * Descarta ids fora do catálogo.
 * @param {import('./contrato.js').Catalogo} catalogo
 * @param {Record<string, string>} local
 * @param {Record<string, string> | null} servidor
 * @param {string[]} [pendentes]
 */
export function juntarEscolhas(catalogo, local, servidor, pendentes = []) {
  const indice = indexarCatalogo(catalogo);
  /** @type {Record<string, string>} */
  const doAparelho = {};
  for (const ano of pendentes) if (local[ano]) doAparelho[ano] = local[ano];
  /** @type {Record<string, string>} */
  const juntas = {};
  for (const [ano, id] of Object.entries({ ...local, ...(servidor || {}), ...doAparelho })) {
    const item = indice.get(id);
    if (item && String(item.ano) === ano) juntas[ano] = id;
  }
  return juntas;
}

/**
 * Envia os votos pendentes, em ordem, até o primeiro que falhar. Devolve os que ainda faltam.
 * Precisa de sessão já verificada (sem token do Turnstile).
 * @param {Record<string, string>} escolhas @param {string[]} pendentes @param {ClienteApi} [api]
 */
export async function enviarPendentes(escolhas, pendentes, api = apiPadrao) {
  const faltam = [...pendentes];
  while (faltam.length) {
    const ano = faltam[0];
    try {
      await api.votar(Number(ano), escolhas[ano]);
      faltam.shift();
    } catch (erro) {
      // Ano ou música que saiu do catálogo não volta a valer: descarta. O resto espera a próxima chance.
      if (erro instanceof ErroApi && (erro.codigo === 'ano_invalido' || erro.codigo === 'opcao_invalida')) faltam.shift();
      else break;
    }
  }
  return faltam;
}

/**
 * @param {import('./contrato.js').Catalogo} catalogo
 * @param {{ api?: ClienteApi }} [opcoes]
 * @returns {Promise<{ escolhas: Record<string, string>, verificado: boolean, somenteAparelho: boolean, pendentes: string[] }>}
 */
export async function carregarEscolhas(catalogo, { api = apiPadrao } = {}) {
  const local = lerProgresso();
  try {
    const sessao = await api.sessao();
    const escolhas = juntarEscolhas(catalogo, local.escolhas, sessao.escolhas, local.pendentes);
    let pendentes = local.pendentes.filter((ano) => escolhas[ano] && sessao.escolhas[ano] !== escolhas[ano]);
    if (pendentes.length && sessao.verificado) pendentes = await enviarPendentes(escolhas, pendentes, api);
    gravarProgresso({ versao: 1, escolhas, somenteAparelho: false, pendentes });
    return { escolhas, verificado: sessao.verificado, somenteAparelho: false, pendentes };
  } catch {
    const escolhas = juntarEscolhas(catalogo, local.escolhas, null);
    return { escolhas, verificado: false, somenteAparelho: true, pendentes: local.pendentes.filter((a) => a in escolhas) };
  }
}

/** @param {Record<string, string>} escolhas @param {boolean} somenteAparelho @param {string[]} pendentes */
export function salvarEscolhas(escolhas, somenteAparelho, pendentes) {
  gravarProgresso({ versao: 1, escolhas, somenteAparelho, pendentes });
}
