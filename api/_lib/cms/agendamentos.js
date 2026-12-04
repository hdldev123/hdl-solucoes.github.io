// Dados da tela "Agendamentos" do CMS: configuração, previsão de horários, últimas notícias com a
// situação no Instagram e execuções recentes dos fluxos do GitHub Actions. Toda falha externa
// (índice do Caderno, Redis, GitHub) vira aviso: a tela nunca recebe 500 por causa disso.
import {
  PADRAO, LIMITES, chaveInstagramPublicado, lerConfig, proximasColetas, proximasPostagens, proximasNewsletters,
} from '../caderno/agenda.js';
import { lerJson } from './registro.js';

const TIMEOUT_MS = 8000;
const JANELA_PENDENTES_MS = 12 * 3600 * 1000;
const FLUXOS = [
  { fluxo: 'coleta', arquivo: 'caderno-hdl.yml' },
  { fluxo: 'instagram', arquivo: 'caderno-instagram.yml' },
];

export function urlDoSite(env) {
  if (env.SITE_URL) return String(env.SITE_URL).replace(/\/+$/, '');
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'https://www.hdlsolucoes.dev.br';
}

async function buscarJson(fetchFn, url, opcoes = {}) {
  const resposta = await fetchFn(url, { ...opcoes, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta.json();
}

async function lerIndice(fetchFn, env) {
  const dados = await buscarJson(fetchFn, `${urlDoSite(env)}/caderno/index.json`, { cache: 'no-store' });
  const posts = Array.isArray(dados?.posts) ? dados.posts : [];
  return posts
    .filter((p) => p && p.slug && Number.isFinite(Date.parse(p.publicadoEm)))
    .sort((a, b) => Date.parse(b.publicadoEm) - Date.parse(a.publicadoEm));
}

async function lerMarcas(redis, slugs) {
  const chaves = slugs.map(chaveInstagramPublicado);
  let valores;
  if (typeof redis.mget === 'function') valores = await redis.mget(...chaves);
  else valores = await Promise.all(chaves.map((c) => redis.get(c)));
  return valores.map((v) => {
    if (!v) return null;
    const obj = typeof v === 'string' ? lerJson(v) : v;
    if (!obj || typeof obj !== 'object') return { publicadoEm: null };
    return { publicadoEm: obj.publicadoEm || null };
  });
}

async function lerExecucoes(fetchFn, env) {
  const token = env.GITHUB_DISPATCH_TOKEN;
  if (!token) return { execucoes: [], aviso: 'Execuções indisponíveis: GITHUB_DISPATCH_TOKEN não configurado.' };
  const repo = env.GITHUB_REPO || 'hdldev123/hdl-solucoes.github.io';
  const cabecalhos = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'caderno-hdl-cms',
  };
  const execucoes = [];
  let falhou = false;
  const respostas = await Promise.all(FLUXOS.map(async ({ fluxo, arquivo }) => {
    try {
      const d = await buscarJson(fetchFn, `https://api.github.com/repos/${repo}/actions/workflows/${arquivo}/runs?per_page=5`, { headers: cabecalhos });
      return (Array.isArray(d?.workflow_runs) ? d.workflow_runs : []).slice(0, 5).map((r) => ({
        fluxo,
        status: r.status || '',
        conclusao: r.conclusion || null,
        evento: r.event || '',
        criadoEm: r.created_at || null,
        url: r.html_url || '',
      }));
    } catch {
      falhou = true;
      return [];
    }
  }));
  for (const r of respostas) execucoes.push(...r);
  return { execucoes, aviso: falhou ? 'Não foi possível ler as execuções recentes no GitHub.' : '' };
}

/** Monta a resposta do GET /api/cms/agenda. */
export async function montarPainelAgenda({ redis, env, agora, fetch: fetchInjetado }) {
  const fetchFn = fetchInjetado || globalThis.fetch;
  const agoraDate = new Date(agora);
  const avisos = [];

  const config = await lerConfig(redis);

  let posts = [];
  try {
    posts = await lerIndice(fetchFn, env);
  } catch {
    avisos.push('Não foi possível ler o índice do Caderno.');
  }

  const recentes = posts.slice(0, 10);
  let marcas = [];
  if (posts.length) {
    // Marcas dos 10 últimos + das últimas 12h (para contar pendentes).
    const limite = agoraDate.getTime() - JANELA_PENDENTES_MS;
    const janela = posts.filter((p) => Date.parse(p.publicadoEm) >= limite && Date.parse(p.publicadoEm) <= agoraDate.getTime());
    const slugs = [...new Set([...recentes, ...janela].map((p) => p.slug))];
    const porSlug = new Map();
    try {
      const lidas = await lerMarcas(redis, slugs);
      slugs.forEach((s, i) => porSlug.set(s, lidas[i]));
    } catch {
      avisos.push('Não foi possível ler as marcas de postagem no Instagram.');
    }
    marcas = { porSlug, ok: porSlug.size > 0 };
  }
  const marca = (slug) => (marcas.porSlug ? marcas.porSlug.get(slug) : null);

  const historico = recentes.map((p) => {
    const m = marca(p.slug);
    return {
      slug: p.slug,
      titulo: p.titulo || p.slug,
      categoria: p.categoria || '',
      publicadoEm: p.publicadoEm,
      instagram: m ? { publicado: true, ...(m.publicadoEm ? { publicadoEm: m.publicadoEm } : {}) } : { publicado: false },
    };
  });

  let pendentesInstagram = 0;
  if (marcas.ok) {
    const limite = agoraDate.getTime() - JANELA_PENDENTES_MS;
    pendentesInstagram = posts.filter((p) => {
      const t = Date.parse(p.publicadoEm);
      return t >= limite && t <= agoraDate.getTime() && !marca(p.slug);
    }).length;
  }

  const ultimaPublicacao = posts[0]?.publicadoEm || null;
  const previsao = {
    coletas: proximasColetas(config, { agora: agoraDate, ultimaPublicacao, quantidade: 6 }),
    instagram: proximasPostagens(config, { agora: agoraDate, ultimaPublicacao, pendentes: pendentesInstagram, quantidade: 4 }),
    newsletter: proximasNewsletters(agoraDate, 3),
  };

  const { execucoes, aviso } = await lerExecucoes(fetchFn, env);
  if (aviso) avisos.push(aviso);

  return {
    agora: agoraDate.toISOString(),
    config,
    padrao: PADRAO,
    limites: LIMITES,
    previsao,
    historico,
    pendentesInstagram,
    execucoes,
    avisos,
  };
}
