// Métricas de desempenho dos posts do Instagram (lidas do Redis, gravadas pelo script de insights).
// Funções puras, sem dependências: usadas pelo painel do CMS e pelos scripts de curadoria.

const OFFSET_BRT_MS = -3 * 3600 * 1000;

export const CHAVE_AUTORAIS = 'caderno:instagram:metricas:autorais';
export const chaveMetricas = (formato, slug) => `caderno:instagram:metricas:${formato}:${slug}`;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const razao = (a, b) => (b > 0 ? a / b : 0);

function agrupar(lista, chave) {
  const mapa = new Map();
  for (const m of lista) {
    const k = chave(m);
    if (k === null || k === undefined) continue;
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(m);
  }
  return mapa;
}

function somar(itens) {
  const medidos = itens.filter((m) => num(m.alcance) > 0);
  const alcance = medidos.reduce((t, m) => t + num(m.alcance), 0);
  const envios = medidos.reduce((t, m) => t + num(m.compartilhamentos), 0);
  const salvos = medidos.reduce((t, m) => t + num(m.salvamentos), 0);
  const engajamento = medidos.reduce((t, m) => t + num(m.curtidas) + num(m.comentarios) + num(m.salvamentos) + num(m.compartilhamentos), 0);
  return {
    posts: itens.length,
    alcanceMedio: medidos.length ? alcance / medidos.length : 0,
    taxaEnvios: razao(envios, alcance),
    taxaSalvamentos: razao(salvos, alcance),
    taxaEngajamento: razao(engajamento, alcance),
  };
}

const FORMATOS_REEL = ['reel', 'reel-autoral'];

function tempoMedioAssistido(itens) {
  const valores = itens.map((m) => m.tempoMedioAssistidoSeg).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
  return valores.length ? valores.reduce((t, v) => t + v, 0) / valores.length : null;
}

function horaDePublicacao(m) {
  const t = Date.parse(m.publicadoEm);
  return Number.isFinite(t) ? new Date(t + OFFSET_BRT_MS).getUTCHours() : null;
}

export function resumirMetricas(lista) {
  const itens = (Array.isArray(lista) ? lista : []).filter((m) => m && typeof m === 'object');
  const porEditoria = [...agrupar(itens, (m) => m.categoria || null)]
    .map(([categoria, grupo]) => ({ categoria, ...somar(grupo) }))
    .sort((a, b) => b.taxaEnvios - a.taxaEnvios);
  const porHora = [...agrupar(itens, horaDePublicacao)]
    .map(([hora, grupo]) => {
      const { posts, alcanceMedio, taxaEnvios } = somar(grupo);
      return { hora, posts, alcanceMedio, taxaEnvios };
    })
    .sort((a, b) => a.hora - b.hora);
  const porFormato = [...agrupar(itens, (m) => m.formato || null)]
    .map(([formato, grupo]) => ({
      formato,
      ...somar(grupo),
      ...(FORMATOS_REEL.includes(formato) ? { tempoMedioAssistidoSeg: tempoMedioAssistido(grupo) } : {}),
    }))
    .sort((a, b) => b.taxaEnvios - a.taxaEnvios);
  const melhores = itens
    .filter((m) => num(m.alcance) > 0)
    .map((m) => ({
      slug: m.slug,
      titulo: m.titulo || m.legenda || null,
      formato: m.formato,
      categoria: m.categoria ?? null,
      publicadoEm: m.publicadoEm,
      alcance: num(m.alcance),
      taxaEnvios: razao(num(m.compartilhamentos), num(m.alcance)),
      ...(m.permalink ? { permalink: m.permalink } : {}),
    }))
    .sort((a, b) => b.taxaEnvios - a.taxaEnvios || b.alcance - a.alcance)
    .slice(0, 5);
  return {
    total: itens.length, porEditoria, porHora, porFormato, melhores,
  };
}

/** Peso por editoria em [0,6; 1,5] para a curadoria; {} com poucos dados. */
export function pesosPorEditoria(lista, { minimoPosts = 5 } = {}) {
  const itens = (Array.isArray(lista) ? lista : []).filter((m) => m && typeof m === 'object');
  if (itens.length < 10) return {};
  const taxa = (grupo) => {
    const medidos = grupo.filter((m) => num(m.alcance) > 0);
    const alcance = medidos.reduce((t, m) => t + num(m.alcance), 0);
    const valor = medidos.reduce((t, m) => t + num(m.compartilhamentos) + num(m.salvamentos), 0);
    return { medidos: medidos.length, taxa: razao(valor, alcance) };
  };
  const geral = taxa(itens).taxa;
  const pesos = {};
  if (geral <= 0) return pesos;
  for (const [categoria, grupo] of agrupar(itens, (m) => m.categoria || null)) {
    const t = taxa(grupo);
    if (t.medidos < minimoPosts) continue;
    pesos[categoria] = Math.min(1.5, Math.max(0.6, t.taxa / geral));
  }
  return pesos;
}
