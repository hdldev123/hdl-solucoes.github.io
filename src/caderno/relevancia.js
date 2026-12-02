// Nota de relevância (0 a 100) e preferências de e-mail da newsletter do Caderno HDL.
// Módulo puro (sem DOM, sem Node): usado pelo site (Vite), pelas funções da Vercel (api/)
// e pelo script de envio (scripts/caderno/newsletter.mjs).

/** Assuntos que o assinante pode escolher (mesmos ids de `post.categoria`). */
export const ASSUNTOS = {
  ia: 'Inteligência Artificial',
  seguranca: 'Segurança',
  desenvolvimento: 'Desenvolvimento',
  nuvem: 'Nuvem & Infra',
  hardware: 'Hardware',
  mobile: 'Mobile',
  negocios: 'Negócios & Startups',
  ciencia: 'Ciência & Espaço',
};
export const IDS_ASSUNTOS = Object.keys(ASSUNTOS);

/** Faixas do nível. `min` é a nota mínima inclusiva da faixa. */
export const ZONAS = [
  { id: 'tudo', nome: 'Tudo', min: 0 },
  { id: 'relevante', nome: 'Relevante', min: 34 },
  { id: 'muda-o-jogo', nome: 'Muda o jogo', min: 67 },
];

export const NIVEL_PADRAO = 50; // novos assinantes: "Relevante"
export const NIVEL_LEGADO = 0; // assinantes antigos, sem preferência gravada: recebem tudo, como antes
export const PAUSA_DIAS = 14;
export const LIMITE_DESINTERESSE = 3; // cliques em "Isso não me interessou" até tirar o assunto

// Âncoras fixas (destaque → nota), tiradas dos quartis do `destaque` dos posts de nov-dez/2026
// (p25 8,9 · p50 10,6 · p75 12,9 · p90 17,4 · máx 31). Fixas para a nota de um post não mudar
// com o tempo; interpolação linear entre as âncoras.
const ANCORAS = [
  [5, 0],
  [8.9, 25],
  [10.6, 50],
  [12.9, 75],
  [17.4, 90],
  [30, 100],
];

/** Nota 0-100 de um post. Usa `post.relevancia` (se um dia existir) ou deriva de `post.destaque`. */
export function notaRelevancia(post) {
  const r = Number(post?.relevancia);
  if (post?.relevancia !== undefined && post?.relevancia !== null && Number.isFinite(r)) return limitar(Math.round(r), 0, 100);
  const d = Number(post?.destaque);
  if (!Number.isFinite(d)) return 0;
  if (d <= ANCORAS[0][0]) return 0;
  for (let i = 1; i < ANCORAS.length; i++) {
    const [x1, y1] = ANCORAS[i];
    if (d <= x1) {
      const [x0, y0] = ANCORAS[i - 1];
      return Math.round(y0 + ((d - x0) / (x1 - x0)) * (y1 - y0));
    }
  }
  return 100;
}

export function zonaDe(nivel) {
  const n = limitar(Number(nivel) || 0, 0, 100);
  let z = ZONAS[0];
  for (const zona of ZONAS) if (n >= zona.min) z = zona;
  return z;
}

function limitar(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

/**
 * Normaliza preferências vindas de formulário, token ou atributos do Brevo.
 * Entrada aceita: { nivel, assuntos (array ou "ia,seguranca"), mensal (bool | "sim"/"nao"),
 * pausaAte ("AAAA-MM-DD" | ""), desinteresse ({ categoria: n } | JSON) }.
 * Saída sempre válida: { nivel, assuntos[], mensal, pausaAte, desinteresse{} }.
 */
export function normalizarPreferencias(p = {}, { nivelPadrao = NIVEL_PADRAO } = {}) {
  const vazio = p.nivel === undefined || p.nivel === null || p.nivel === '';
  const nivelBruto = Number(p.nivel);
  const nivel = !vazio && Number.isFinite(nivelBruto) ? limitar(Math.round(nivelBruto), 0, 100) : nivelPadrao;

  let lista = p.assuntos;
  if (typeof lista === 'string') lista = lista.split(',');
  if (!Array.isArray(lista)) lista = IDS_ASSUNTOS;
  const marcados = lista.map((s) => String(s).trim());
  let assuntos = IDS_ASSUNTOS.filter((id) => marcados.includes(id));
  if (!assuntos.length) assuntos = [...IDS_ASSUNTOS];

  const m = p.mensal;
  const mensal = m === undefined || m === null || m === '' ? true : m === true || m === 'sim' || m === 'true' || m === 1;

  const pausaAte = typeof p.pausaAte === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.pausaAte) ? p.pausaAte : '';

  let des = p.desinteresse;
  if (typeof des === 'string') {
    try { des = JSON.parse(des); } catch { des = {}; }
  }
  const desinteresse = {};
  if (des && typeof des === 'object' && !Array.isArray(des)) {
    for (const id of IDS_ASSUNTOS) {
      const n = Math.floor(Number(des[id]));
      if (n > 0) desinteresse[id] = Math.min(n, 99);
    }
  }
  return { nivel, assuntos, mensal, pausaAte, desinteresse };
}

/** O post passa no filtro do assinante? (nota ≥ nível e assunto marcado) */
export function passaNoFiltro(post, prefs) {
  return notaRelevancia(post) >= prefs.nivel && prefs.assuntos.includes(post.categoria);
}

/** "AAAA-MM-DD" em horário de Brasília (UTC-3, sem horário de verão). */
export function diaBRT(data) {
  return new Date(new Date(data).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Pausa ativa no dia `agora` (BRT)? `pausaAte` é o último dia sem e-mail. */
export function pausado(prefs, agora = new Date()) {
  return Boolean(prefs.pausaAte) && diaBRT(agora) <= prefs.pausaAte;
}

/** Último dia (AAAA-MM-DD, BRT) de uma pausa de `dias` dias começando hoje. */
export function fimDaPausa(agora = new Date(), dias = PAUSA_DIAS) {
  return diaBRT(new Date(new Date(agora).getTime() + (dias - 1) * 86400000));
}

/**
 * Simula o filtro sobre uma lista de posts: quantos dias (BRT) teriam e-mail.
 * Regra de envio: no máximo 1 e-mail por dia, com as notícias do dia que passaram no filtro.
 * Retorna { dias: [{ dia, total, passaram, posts }], diasComEmail }.
 */
export function simularFiltro(posts, prefs) {
  const porDia = new Map();
  for (const post of posts || []) {
    const dia = diaBRT(post.publicadoEm);
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia).push(post);
  }
  const dias = [...porDia.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([dia, lista]) => {
      const passaram = lista.filter((p) => passaNoFiltro(p, prefs)).sort((a, b) => notaRelevancia(b) - notaRelevancia(a));
      return { dia, total: lista.length, passaram: passaram.length, posts: passaram };
    });
  return { dias, diasComEmail: dias.filter((d) => d.passaram > 0).length };
}

/** Registra um "Isso não me interessou". Ao chegar a LIMITE_DESINTERESSE, tira o assunto. */
export function registrarDesinteresse(prefs, categoria) {
  if (!IDS_ASSUNTOS.includes(categoria)) return { prefs, removeu: false };
  const desinteresse = { ...prefs.desinteresse, [categoria]: (prefs.desinteresse[categoria] || 0) + 1 };
  let assuntos = prefs.assuntos;
  let removeu = false;
  if (desinteresse[categoria] >= LIMITE_DESINTERESSE && assuntos.includes(categoria) && assuntos.length > 1) {
    assuntos = assuntos.filter((a) => a !== categoria);
    removeu = true;
  }
  return { prefs: { ...prefs, assuntos, desinteresse }, removeu };
}

/** Converte preferências para atributos do contato no Brevo (texto/número). */
export function paraAtributos(prefs) {
  return {
    CADERNO_NIVEL: prefs.nivel,
    CADERNO_ASSUNTOS: prefs.assuntos.join(','),
    CADERNO_MENSAL: prefs.mensal ? 'sim' : 'nao',
    CADERNO_PAUSA_ATE: prefs.pausaAte || '',
    CADERNO_DESINTERESSE: JSON.stringify(prefs.desinteresse || {}),
  };
}

/** Lê preferências dos atributos do contato no Brevo. Sem CADERNO_NIVEL = assinante legado. */
export function deAtributos(attrs = {}) {
  const legado = attrs.CADERNO_NIVEL === undefined || attrs.CADERNO_NIVEL === null || attrs.CADERNO_NIVEL === '';
  return normalizarPreferencias(
    {
      nivel: attrs.CADERNO_NIVEL,
      assuntos: attrs.CADERNO_ASSUNTOS || undefined,
      mensal: attrs.CADERNO_MENSAL,
      pausaAte: attrs.CADERNO_PAUSA_ATE,
      desinteresse: attrs.CADERNO_DESINTERESSE,
    },
    { nivelPadrao: legado ? NIVEL_LEGADO : NIVEL_PADRAO },
  );
}
