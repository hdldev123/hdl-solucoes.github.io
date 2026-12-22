// Radar de assuntos do Caderno HDL: placar, nível e persistência no Redis. Funções puras + cliente por parâmetro.
import { chaveDoCluster, scoreCluster, jaPublicado } from '../../../scripts/caderno/agrupar.mjs';
import { FONTES } from '../../../scripts/caderno/fontes.mjs';

export const CHAVE_RADAR = 'caderno:radar:atual';
export const LIMIAR_QUENTE = 12;
export const MAX_ASSUNTOS = 10;
const PREFIXO_VISTO = 'caderno:radar:visto:';
const PREFIXO_DIA = 'caderno:radar:dia:';
const TTL_VISTO = 7 * 86400;
const TTL_DIA = 8 * 86400;
const BRT_MS = 3 * 3600 * 1000;

export function nivelDoAssunto({ nVeiculos, placar }) {
  if (nVeiculos >= 3 && placar >= LIMIAR_QUENTE) return 'quente';
  if (nVeiculos >= 2 || placar >= 8) return 'morno';
  return 'frio';
}

export function chaveVisto(chave) {
  return `${PREFIXO_VISTO}${chave}`;
}

export function chaveDoDia(agora) {
  const t = agora instanceof Date ? agora.getTime() : Date.parse(agora);
  return `${PREFIXO_DIA}${new Date(t - BRT_MS).toISOString().slice(0, 10)}`;
}

function pesoDaFonte(fonteId) {
  return FONTES.find((f) => f.id === fonteId)?.peso ?? 1;
}

/** Título do item da fonte de maior peso (empate: o mais recente). */
// O time lê em português: com uma fonte em português no grupo, o título vem dela.
function escolherTitulo(itens) {
  const emPortugues = itens.filter((it) => String(it.idioma || '').toLowerCase().startsWith('pt'));
  const candidatos = emPortugues.length ? emPortugues : itens;
  const melhor = [...candidatos].sort((a, b) => pesoDaFonte(b.fonteId) - pesoDaFonte(a.fonteId) || Date.parse(b.publicadoEm) - Date.parse(a.publicadoEm))[0];
  return melhor?.titulo || '';
}

/** Slug do post do índice que `jaPublicado` considera a mesma história (mesma regra, post a post). */
export function slugDoPublicado(cluster, postsIndex, agora) {
  for (const p of postsIndex || []) {
    if (jaPublicado(cluster, [p], agora)) return p.slug || null;
  }
  return null;
}

function veiculosDoCluster(itens) {
  const vistos = new Set();
  const out = [];
  for (const it of itens) {
    if (vistos.has(it.fonteId)) continue;
    vistos.add(it.fonteId);
    out.push({ nome: it.fonteNome, url: it.url, titulo: it.titulo, publicadoEm: it.publicadoEm, idioma: it.idioma || null });
  }
  return out;
}

// Identidade do assunto entre coletas: os tokens do cluster mudam quando um veículo novo entra,
// mas o item mais antigo do grupo continua o mesmo; o id é um hash curto (FNV-1a) da URL dele.
export function idDoAssunto(itens) {
  const lista = (itens || []).filter((it) => it?.url);
  if (!lista.length) return '';
  const maisAntigo = lista.reduce((a, b) => ((Date.parse(b.publicadoEm) || Infinity) < (Date.parse(a.publicadoEm) || Infinity) ? b : a));
  let h = 0x811c9dc5;
  for (const ch of String(maisAntigo.url)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `a${h.toString(36)}`;
}

/** Monta o radar (10 maiores placares) a partir de clusters já agrupados. `primeiroVisto` é provisório (agora) até `gravarRadar`. */
export function montarRadar(clusters, postsIndex, agora = new Date()) {
  const ms = agora instanceof Date ? agora.getTime() : Date.parse(agora);
  const iso = new Date(ms).toISOString();
  const assuntos = (clusters || []).map((c) => {
    const veiculos = veiculosDoCluster(c.itens);
    const placar = scoreCluster(c.itens, FONTES, ms);
    const nVeiculos = veiculos.length;
    const ultima = Math.max(...c.itens.map((it) => Date.parse(it.publicadoEm)).filter(Number.isFinite));
    return {
      chave: idDoAssunto(c.itens) || textoDaChave(chaveDoCluster(c)),
      titulo: escolherTitulo(c.itens),
      placar,
      nivel: nivelDoAssunto({ nVeiculos, placar }),
      nVeiculos,
      veiculos,
      entidades: [...(c.entidades || [])],
      primeiroVisto: iso,
      ultimaFonteEm: Number.isFinite(ultima) ? new Date(ultima).toISOString() : iso,
      slug: slugDoPublicado(c, postsIndex, ms),
    };
  });
  assuntos.sort((a, b) => b.placar - a.placar);
  return { atualizadoEm: iso, assuntos: assuntos.slice(0, MAX_ASSUNTOS) };
}

function lerJson(bruto) {
  if (bruto == null) return null;
  if (typeof bruto === 'object') return bruto;
  try {
    return JSON.parse(bruto);
  } catch {
    return null;
  }
}

// `chave` do cluster é uma lista de tokens; vira texto estável para compor chaves do Redis.
export function textoDaChave(chave) {
  return Array.isArray(chave) ? chave.join('-') : String(chave);
}

/** Grava o radar atual e o retrato do dia; resolve `primeiroVisto` (SET NX) e atualiza o objeto recebido. */
export async function gravarRadar(redis, radar, agora = new Date()) {
  if (!redis) return radar;
  for (const a of radar.assuntos) {
    const k = chaveVisto(textoDaChave(a.chave));
    const gravou = await redis.set(k, a.primeiroVisto, { nx: true, ex: TTL_VISTO });
    if (!gravou) {
      const anterior = await redis.get(k);
      if (typeof anterior === 'string' && anterior) a.primeiroVisto = anterior;
    }
  }
  const json = JSON.stringify(radar);
  await redis.set(CHAVE_RADAR, json);
  await redis.set(chaveDoDia(agora), json, { ex: TTL_DIA });
  return radar;
}

export async function lerRadar(redis) {
  const vazio = { atualizadoEm: null, assuntos: [] };
  if (!redis) return vazio;
  try {
    const r = lerJson(await redis.get(CHAVE_RADAR));
    if (!r || !Array.isArray(r.assuntos)) return vazio;
    return { atualizadoEm: r.atualizadoEm || null, assuntos: r.assuntos };
  } catch {
    return vazio;
  }
}
