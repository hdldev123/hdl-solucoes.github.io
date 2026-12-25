// Publica o Caderno HDL no Instagram: carrossel e Reel nos horários fixos, Stories depois de cada coleta.
// Roda no GitHub Actions (workflow caderno-instagram.yml). Sem horários no CMS, vale o modo antigo.
// Adicionar o story ao destaque é manual: a API da Meta não tem endpoint.
// Uso: node scripts/caderno/instagram.mjs [--formato=coleta|carrossel|reel] [--dry-run] [--saida=dir] [--slug=xxx]
import {
  readFile, writeFile, appendFile, mkdir, mkdtemp, rm, copyFile,
} from 'node:fs/promises';
import os from 'node:os';
import { ENTIDADES, entidadeNoTexto, palavraChavePrincipal } from './palavras-chave.mjs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { criarInstagram, ErroInstagram } from './instagram-api.mjs';
import {
  lerConfig, modoAntigo, podePostarInstagram, storiesLigados as storiesLigadosNaAgenda,
} from '../../api/_lib/caderno/agenda.js';
import { chaveMetricas, pesosPorEditoria } from '../../api/_lib/caderno/metricas.js';
import { acompanharLog, encerrar } from './encerrar.mjs';

const RAIZ_PADRAO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno');
const SITE_PADRAO = 'https://hdl-solucoes-mu.vercel.app';
const JANELA_MS = 12 * 3600 * 1000;
const RENOVAR_APOS_MS = 3 * 24 * 3600 * 1000;
const LIMITE_LEGENDA = 2200;
const MAX_HASHTAGS = 5;
const MAX_TAGS = 2;
const TRAVA_SEGUNDOS = 900;
const ESPERA_DEPLOY_MS = 20000;
const TENTATIVAS_DEPLOY = 30; // 30 x 20s = 10 min
const SAIDA_PADRAO = 'instagram-preview';
const FORMATOS = ['coleta', 'carrossel', 'reel'];
const MAX_STORIES_POR_RODADA = 2;
const TRAVA_REEL_SEGUNDOS = 1800;
const DIA_MS = 24 * 3600 * 1000;
const MAX_CHAVES_METRICAS = 120;
const MIN_POR_QUE_IMPORTA = 40;

const chavePublicado = (slug) => `caderno:instagram:publicado:${slug}`;
const chaveTrava = (slug) => `caderno:instagram:trava:${slug}`;
const chaveTravaStory = (slug) => `caderno:instagram:trava-story:${slug}`;
const chaveStory = (slug) => `caderno:instagram:story:${slug}`;
const chaveReel = (slug) => `caderno:instagram:reel:${slug}`;
const chaveTravaReel = (slug) => `caderno:instagram:trava-reel:${slug}`;
const CHAVE_TOKEN = 'caderno:instagram:token';

const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function lerArgs(argv) {
  const args = { dryRun: false, saida: '', slug: '', formato: 'carrossel' };
  for (const a of argv) {
    if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--saida=')) args.saida = a.slice(8);
    else if (a.startsWith('--slug=')) args.slug = a.slice(7);
    else if (a.startsWith('--formato=')) args.formato = FORMATOS.includes(a.slice(10)) ? a.slice(10) : 'carrossel';
  }
  return args;
}

export function normalizarSite(env = {}) {
  return (env.SITE_URL || SITE_PADRAO).replace(/\/+$/, '');
}

/**
 * Notícias da janela de 12h cuja marca de publicada tem story === 'pendente' (carrossel no ar, story
 * ainda não). Marcas antigas, sem o campo story, são ignoradas: esses stories foram feitos à mão.
 * "marcas" é um Map (ou objeto) slug -> marca já interpretada. Da mais antiga para a mais nova.
 */
export function selecionarStoriesPendentes(posts, agora, marcas = new Map(), { ignorarJanela = false } = {}) {
  const fim = agora.getTime();
  const marcaDe = (slug) => (marcas instanceof Map ? marcas.get(slug) : marcas?.[slug]);
  return (posts || [])
    .filter((p) => {
      if (marcaDe(p.slug)?.story !== 'pendente') return false;
      if (ignorarJanela) return true;
      const t = Date.parse(p.publicadoEm);
      return Number.isFinite(t) && t >= fim - JANELA_MS && t <= fim;
    })
    .sort((a, b) => Date.parse(a.publicadoEm) - Date.parse(b.publicadoEm));
}

/** Notícias das últimas 12h sem marca de publicada, da mais antiga para a mais nova. */
export function selecionarCandidatos(posts, agora, publicados = new Set()) {
  const fim = agora.getTime();
  return (posts || [])
    .filter((p) => {
      const t = Date.parse(p.publicadoEm);
      return Number.isFinite(t) && t >= fim - JANELA_MS && t <= fim && !publicados.has(p.slug);
    })
    .sort((a, b) => Date.parse(a.publicadoEm) - Date.parse(b.publicadoEm));
}

function hashtag(texto) {
  const limpo = String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return limpo ? `#${limpo}` : '';
}

const HASHTAG_EDITORIA = {
  ia: '#InteligenciaArtificial',
  seguranca: '#Ciberseguranca',
  desenvolvimento: '#Programacao',
  nuvem: '#CloudComputing',
  hardware: '#Hardware',
  mobile: '#Smartphones',
  negocios: '#Startups',
  ciencia: '#Ciencia',
  games: '#Games',
};

const HASHTAGS_NICHO = {
  ia: ['#TecnologiaBrasil', '#FuturoDoTrabalho', '#IA'],
  seguranca: ['#SegurancaDigital', '#Privacidade', '#Golpes'],
  desenvolvimento: ['#DesenvolvimentoDeSoftware', '#Dev', '#TecnologiaBrasil'],
  nuvem: ['#Cloud', '#DevOps', '#TecnologiaBrasil'],
  hardware: ['#Chips', '#Semicondutores', '#PCGamer'],
  mobile: ['#Celular', '#Android', '#iPhone'],
  negocios: ['#BigTech', '#Empreendedorismo', '#MercadoTech'],
  ciencia: ['#Astronomia', '#Espaco', '#Ciencia'],
  games: ['#Gamer', '#NoticiasGames', '#IndustriaDeGames'],
};
const NICHO_PADRAO = ['#TecnologiaBrasil'];

const TAGS_GENERICAS = new Set(['tecnologia', 'tech', 'ia', 'ai', 'inteligenciaartificial', 'seguranca', 'noticias', 'cadernohdl', 'hdlsolucoes']);

const somaCaracteres = (texto) => [...String(texto || '')].reduce((soma, c) => soma + c.charCodeAt(0), 0);

export function montarHashtags(post) {
  const vistas = new Set();
  const saida = [];
  const adicionar = (h) => {
    const k = h.toLowerCase();
    if (!h || vistas.has(k) || saida.length >= MAX_HASHTAGS) return false;
    vistas.add(k);
    saida.push(h);
    return true;
  };
  adicionar('#CadernoHDL');
  const editoria = HASHTAG_EDITORIA[post.categoria] || hashtag(post.categoria);
  adicionar(editoria);
  let tags = 0;
  let achouEntidade = false;
  for (const t of post.tags || []) {
    if (tags >= MAX_TAGS) break;
    const chave = hashtag(t).slice(1);
    const h = Object.hasOwn(ENTIDADES, chave) ? `#${ENTIDADES[chave]}` : hashtag(t);
    const texto = h.slice(1).toLowerCase();
    if (texto.length < 3 || TAGS_GENERICAS.has(texto) || h.toLowerCase() === editoria.toLowerCase()) continue;
    if (adicionar(h)) {
      tags++;
      if (Object.hasOwn(ENTIDADES, chave)) achouEntidade = true;
    }
  }
  const noTitulo = achouEntidade ? '' : entidadeNoTexto(post.titulo);
  if (noTitulo) adicionar(`#${noTitulo}`);
  const nichos = HASHTAGS_NICHO[post.categoria] || NICHO_PADRAO;
  adicionar(nichos[somaCaracteres(post.slug) % nichos.length]);
  return saida;
}

const LIMITE_ALT_TEXT = 1000;

/** Texto alternativo (acessibilidade) de um slide descrito por descreverSlides. */
export function textoAlternativo(slide, post) {
  let texto = '';
  if (slide?.tipo === 'capa') {
    const cabeca = [slide.rotulo, slide.titulo].filter(Boolean).join(': ');
    texto = [`Notícia de tecnologia sobre ${palavraChavePrincipal(post)} no Caderno HDL${cabeca ? `, ${cabeca}` : ''}.`, slide.subtitulo].filter(Boolean).join(' ');
  } else if (slide?.tipo === 'pontos') {
    texto = [slide.titulo, (slide.pontos || []).filter(Boolean).join('; ')].filter(Boolean).join(': ');
  } else if (slide?.tipo === 'manchete') {
    texto = [slide.titulo, slide.subtitulo].filter(Boolean).join('. ');
  } else if (slide?.tipo === 'cta') {
    texto = [slide.titulo, slide.destaque, slide.newsletter].filter(Boolean).join(' ');
  }
  return (texto || String(post?.titulo || '')).replace(/\s+/g, ' ').trim().slice(0, LIMITE_ALT_TEXT);
}

const PEDIDOS_GERAIS = [
  'Manda para alguém que precisa saber disso.',
  'Salva este post para consultar depois.',
  'O que você acha? Conta nos comentários.',
];

const PEDIDOS_EDITORIA = {
  ia: ['Manda para aquele amigo que vive falando de IA.'],
  seguranca: ['Manda para quem precisa reforçar a segurança das contas.'],
  mobile: ['Manda para quem está pensando em trocar de celular.'],
  hardware: ['Manda para quem acompanha o mundo dos chips e PCs.'],
  negocios: ['Manda para quem acompanha o mercado de tecnologia.'],
  ciencia: ['Manda para quem curte espaço e ciência.'],
  desenvolvimento: ['Manda para o dev do seu time.'],
  nuvem: ['Manda para o dev do seu time.'],
  games: ['Manda para aquele amigo gamer.'],
};

/** Pedido de compartilhar/salvar do fim da legenda: determinístico por slug, com frases da editoria. */
export function escolherPedido(post) {
  const lista = [...(PEDIDOS_EDITORIA[post?.categoria] || []), ...PEDIDOS_GERAIS];
  return lista[somaCaracteres(post?.slug) % lista.length];
}

const RODAPE_LEGENDA = '📖 Matéria completa no Caderno HDL (link na bio)\n📬 Newsletter grátis toda manhã';

const cortarComReticencias = (texto, excesso) => {
  const restante = texto.length - excesso - 1;
  return restante > 0 ? `${texto.slice(0, restante).trimEnd()}…` : '';
};

export function montarLegenda(post, site) {
  void site; // o link do Caderno fica na bio; o parâmetro é mantido para evoluções futuras
  const nomes = [...new Set((post.fontes || []).map((f) => String(f?.nome || '').trim()).filter(Boolean))];
  const fontes = `${nomes.length ? `Fontes: ${nomes.join(', ')}. ` : ''}Texto produzido com IA a partir das fontes citadas.`;
  const abertura = String(post.gancho || post.titulo || '').trim();
  const pedido = escolherPedido(post);
  const hashtags = montarHashtags(post).join(' ');
  const montar = (resumo, porQue) => [
    abertura, resumo, porQue ? `Por que importa: ${porQue}` : '', pedido, RODAPE_LEGENDA, fontes, hashtags,
  ].filter(Boolean).join('\n\n');

  let resumo = String(post.resumo || '').trim();
  let porQue = String(post.porQueImporta || '').trim();
  let legenda = montar(resumo, porQue);
  if (legenda.length > LIMITE_LEGENDA && porQue) {
    const excesso = legenda.length - LIMITE_LEGENDA;
    porQue = porQue.length - excesso - 1 >= MIN_POR_QUE_IMPORTA ? cortarComReticencias(porQue, excesso) : '';
    legenda = montar(resumo, porQue);
  }
  if (legenda.length > LIMITE_LEGENDA) {
    resumo = cortarComReticencias(resumo, legenda.length - LIMITE_LEGENDA);
    legenda = montar(resumo, porQue);
  }
  return legenda;
}

const SEM_ACENTO = /[̀-ͯ]/g;
const normalizar = (texto) => String(texto || '').normalize('NFD').replace(SEM_ACENTO, '').toLowerCase();

const PONTOS_EDITORIA = {
  ia: 3, seguranca: 3, mobile: 2.5, hardware: 2, ciencia: 2, negocios: 1.5, desenvolvimento: 1.5, nuvem: 1,
};
const ENTIDADES_CONHECIDAS = new Set([
  'openai', 'chatgpt', 'google', 'gemini', 'apple', 'iphone', 'microsoft', 'windows', 'meta', 'whatsapp', 'instagram', 'nvidia',
  'samsung', 'galaxy', 'spacex', 'starship', 'tesla', 'anthropic', 'claude', 'amazon', 'netflix', 'youtube', 'tiktok', 'android',
  'playstation', 'xbox', 'nintendo', 'gta',
]);
const MENCAO_BRASIL = [/\bbrasil\b/, /brasileir/, /\bpix\b/, /\banatel\b/, /gov\.br/, /\breais\b/, /r\$/];

/** Nota de uma notícia para a curadoria (índice do Caderno): editoria, entidades, Brasil, destaque, imagem e frescor. */
export function pontuarNoticia(post, agora, pesos = {}) {
  let nota = (PONTOS_EDITORIA[post.categoria] ?? 1) * (pesos[post.categoria] ?? 1);
  const palavras = normalizar(`${post.titulo || ''} ${(post.tags || []).join(' ')}`).split(/[^a-z0-9]+/);
  if (palavras.some((p) => ENTIDADES_CONHECIDAS.has(p))) nota += 2;
  const textoBrasil = normalizar(`${post.titulo || ''} ${post.resumo || ''}`);
  if (MENCAO_BRASIL.some((r) => r.test(textoBrasil))) nota += 2;
  if (post.destaque) nota += 1;
  if (post.imagem) nota += 0.5;
  const horas = Math.max(0, (agora.getTime() - Date.parse(post.publicadoEm)) / 3600000);
  return nota * Math.max(0.3, 1 - horas / 48);
}

/** Melhor notícia publicada na janela (em horas) que não esteja em "excluir"; empate: a mais recente. */
export function selecionarMelhor(posts, agora, { excluir = new Set(), janelaHoras = 24, pesos = {} } = {}) {
  const fim = agora.getTime();
  let melhor = null;
  for (const p of posts || []) {
    const t = Date.parse(p.publicadoEm);
    if (!Number.isFinite(t) || t > fim || t < fim - janelaHoras * 3600000 || excluir.has(p.slug)) continue;
    const nota = pontuarNoticia(p, agora, pesos);
    if (!melhor || nota > melhor.nota || (nota === melhor.nota && t > melhor.t)) melhor = { post: p, nota, t };
  }
  return melhor ? melhor.post : null;
}

/** Pesos por editoria a partir das métricas dos últimos 30 dias (carrossel e Reel). Qualquer erro: {}. */
export async function carregarPesos(redis, posts, agora) {
  try {
    const fim = agora.getTime();
    const chaves = [];
    const recentes = (posts || [])
      .filter((p) => {
        const t = Date.parse(p.publicadoEm);
        return Number.isFinite(t) && t <= fim && t >= fim - 30 * DIA_MS;
      })
      .sort((a, b) => Date.parse(b.publicadoEm) - Date.parse(a.publicadoEm));
    for (const p of recentes) {
      for (const formato of ['carrossel', 'reel']) chaves.push({ p, chave: chaveMetricas(formato, p.slug) });
    }
    const lidos = await Promise.all(chaves.slice(0, MAX_CHAVES_METRICAS).map(async ({ p, chave }) => {
      const metrica = lerJson(await redis.get(chave));
      return metrica && typeof metrica === 'object' ? { categoria: p.categoria, ...metrica } : null;
    }));
    return pesosPorEditoria(lidos.filter(Boolean));
  } catch {
    return {};
  }
}

export async function aviso(texto, env) {
  console.log(texto);
  if (env.GITHUB_STEP_SUMMARY) {
    try {
      await appendFile(env.GITHUB_STEP_SUMMARY, `${texto}\n\n`);
    } catch { /* resumo do job é opcional */ }
  }
}

function lerJson(valor) {
  if (valor == null) return null;
  if (typeof valor === 'object') return valor;
  try {
    return JSON.parse(valor);
  } catch {
    return null;
  }
}

async function carregarRenderizador(renderizar) {
  if (renderizar) return renderizar;
  const m = await import('../../api/_lib/instagram-slides.js');
  return { contarSlides: m.contarSlides, descreverSlides: m.descreverSlides, renderizarSlide: m.renderizarSlide, renderizarStory: m.renderizarStory };
}

async function lerPostCompleto(raiz, slug) {
  return JSON.parse(await readFile(path.join(raiz, 'posts', `${slug}.json`), 'utf8'));
}

/** Confirma que o deploy já serve o JSON da notícia e o slide 1 (image/jpeg). */
export async function deployPronto(site, slug, fetchFn = fetch) {
  try {
    const json = await fetchFn(`${site}/caderno/posts/${slug}.json`, { signal: AbortSignal.timeout(15000) });
    json.body?.cancel?.().catch?.(() => {});
    // Antes do deploy, o rewrite "/caderno/:path*" responde 200 com o index.html: exige JSON.
    const tipoJson = json.headers?.get?.('content-type') || '';
    if (json.status !== 200 || !/json/i.test(tipoJson)) return false;
    const slide = await fetchFn(`${site}/api/caderno/ig/${slug}.1.jpg`, { signal: AbortSignal.timeout(30000) });
    slide.body?.cancel?.().catch?.(() => {});
    const tipo = slide.headers?.get?.('content-type') || '';
    return slide.status === 200 && tipo.toLowerCase().includes('image/jpeg');
  } catch {
    return false;
  }
}

async function aguardarArteStory(site, slug, fetchFn, esperar) {
  for (let i = 0; i < TENTATIVAS_DEPLOY; i++) {
    if (await arteStoryPronta(site, slug, fetchFn)) return true;
    if (i < TENTATIVAS_DEPLOY - 1) await esperar(ESPERA_DEPLOY_MS);
  }
  return false;
}

async function aguardarDeploy(site, slug, fetchFn, esperar) {
  for (let i = 0; i < TENTATIVAS_DEPLOY; i++) {
    if (await deployPronto(site, slug, fetchFn)) return true;
    if (i < TENTATIVAS_DEPLOY - 1) await esperar(ESPERA_DEPLOY_MS);
  }
  return false;
}

/** Escolhe o token (Redis tem prioridade se válido) e indica se precisa renovar. */
export async function escolherToken(redis, env, agora) {
  const registro = lerJson(await redis.get(CHAVE_TOKEN));
  const expira = registro ? Date.parse(registro.expiraEm) : NaN;
  if (registro?.token && Number.isFinite(expira) && expira > agora.getTime()) {
    const renovado = Date.parse(registro.renovadoEm);
    const precisaRenovar = !Number.isFinite(renovado) || agora.getTime() - renovado > RENOVAR_APOS_MS;
    return { token: registro.token, origem: 'redis', precisaRenovar };
  }
  if (!env.INSTAGRAM_ACCESS_TOKEN) return { token: '', origem: 'nenhum', precisaRenovar: false };
  return { token: env.INSTAGRAM_ACCESS_TOKEN, origem: 'secret', precisaRenovar: true };
}

function ehLimite(e) {
  return e?.status === 429 || e?.codigo === 4 || e?.codigo === 9;
}

const MSG_TOKEN_190 = 'o token do Instagram foi revogado ou é inválido (código 190). Gere um novo em Casos de uso > API do Instagram > Gerar token e atualize o secret INSTAGRAM_ACCESS_TOKEN.';

/**
 * Monta o cliente da API e escolhe/renova o token. Retorna { executar(fn), unificado } ou null
 * (sem token). executar(fn) chama fn(cliente) e, no modo antigo, cai para o secret se o token do
 * Redis for rejeitado (190). Compartilhado por carrossel e story, para não duplicar essa lógica.
 */
export async function abrirSessao({ instagram, redis, env, agora, fetchFn }) {
  const unificado = env.INSTAGRAM_MODO !== 'instagram';
  const criarCliente = typeof instagram === 'function'
    ? instagram
    : instagram
      ? () => instagram
      : (token) => criarInstagram({ token, userId: env.INSTAGRAM_USER_ID || undefined, versao: env.INSTAGRAM_API_VERSION || undefined, modo: unificado ? 'unificado' : 'instagram', fetchFn, aoAviso: (texto) => aviso(texto, env) });

  const escolha = unificado
    // Login unificado: token de usuário do sistema (não expira); o Redis não guarda token.
    ? { token: env.INSTAGRAM_ACCESS_TOKEN || '', origem: 'secret', precisaRenovar: false }
    : await escolherToken(redis, env, agora);
  if (!escolha.token) {
    console.error('ERRO: nenhum token do Instagram disponível (defina o secret INSTAGRAM_ACCESS_TOKEN).');
    return null;
  }
  let { token, origem } = escolha;

  if (escolha.precisaRenovar) {
    try {
      const novo = await criarCliente(token).renovarToken();
      if (!novo?.access_token) throw new Error('resposta sem access_token');
      const expiraEm = new Date(agora.getTime() + Number(novo.expires_in || 0) * 1000).toISOString();
      await redis.set(CHAVE_TOKEN, JSON.stringify({ token: novo.access_token, renovadoEm: new Date(agora).toISOString(), expiraEm }));
      token = novo.access_token;
      origem = 'redis';
      console.log(`Token do Instagram renovado (expira em ${expiraEm}).`);
    } catch (e) {
      await aviso(`AVISO: não foi possível renovar o token do Instagram (${e?.mensagem || e?.message}). Seguindo com o token atual.`, env);
    }
  }

  const executar = async (fn) => {
    try {
      return await fn(criarCliente(token));
    } catch (e) {
      if (e?.codigo === 190 && !unificado && origem === 'redis' && env.INSTAGRAM_ACCESS_TOKEN && env.INSTAGRAM_ACCESS_TOKEN !== token) {
        await aviso('AVISO: token do Redis rejeitado (190). Tentando com o secret INSTAGRAM_ACCESS_TOKEN.', env);
        await redis.del(CHAVE_TOKEN);
        token = env.INSTAGRAM_ACCESS_TOKEN;
        origem = 'secret';
        return fn(criarCliente(token));
      }
      throw e;
    }
  };
  return { executar, unificado };
}

/** Confirma que o deploy já serve a arte do story (200 image/jpeg). */
export async function arteStoryPronta(site, slug, fetchFn = fetch) {
  try {
    const r = await fetchFn(`${site}/api/caderno/ig/${slug}.story.jpg`, { signal: AbortSignal.timeout(30000) });
    r.body?.cancel?.().catch?.(() => {});
    const tipo = r.headers?.get?.('content-type') || '';
    return r.status === 200 && tipo.toLowerCase().includes('image/jpeg');
  } catch {
    return false;
  }
}

/** Story já feito? Vale a chave do story, ou marca de carrossel com story publicado, ou marca antiga (sem o campo, feito à mão). */
export function storyFeito(slug, marcaCarrossel, marcaStory) {
  void slug;
  if (marcaStory) return true;
  if (!marcaCarrossel) return false;
  return marcaCarrossel.story === undefined || marcaCarrossel.story !== 'pendente';
}

/**
 * Publica o story de uma notícia (criarStory -> aguardarContainer -> publicar) e grava a chave do story;
 * se houver marca de carrossel, regrava nela story: mediaId. NUNCA lança nem faz o script falhar:
 * qualquer erro (inclusive limite da API e token 190) vira AVISO e o story fica pendente para a
 * próxima rodada. Trava própria evita story duplicado.
 */
async function publicarStory({ ig, redis, env, agora, site, fetchFn, esperar, slug, marca }) {
  let travou = false;
  let publicado = false;
  try {
    travou = Boolean(await redis.set(chaveTravaStory(slug), new Date(agora).toISOString(), { nx: true, ex: TRAVA_SEGUNDOS }));
    if (!travou) {
      await aviso(`Instagram: o story de "${slug}" já está sendo publicado por outra execução (trava ativa). Pulando.`, env);
      return;
    }
    if (!(await arteStoryPronta(site, slug, fetchFn))) {
      await aviso(`AVISO: a arte do story de "${slug}" (${site}/api/caderno/ig/${slug}.story.jpg) ainda não está acessível. A próxima rodada tenta de novo.`, env);
      return;
    }
    const storyId = await ig.executar(async (cliente) => {
      const container = await cliente.criarStory(`${site}/api/caderno/ig/${slug}.story.jpg`);
      await cliente.aguardarContainer(container, { esperar });
      return cliente.publicar(container);
    });
    publicado = true; // daqui em diante a trava fica até expirar: o story já está no ar
    const quando = new Date(agora).toISOString();
    await redis.set(chaveStory(slug), JSON.stringify({ mediaId: storyId, publicadoEm: quando }));
    if (marca) await redis.set(chavePublicado(slug), JSON.stringify({ ...marca, story: storyId, storyEm: quando }));
    await aviso(`Instagram: story publicado para "${slug}". mediaId: ${storyId}`, env);
  } catch (e) {
    if (publicado) {
      await aviso(`AVISO: story de "${slug}" publicado, mas não foi possível gravar a marca (${e?.message || e}). Confira antes de republicar.`, env);
    } else if (ehLimite(e)) {
      await aviso(`AVISO: limite da API do Instagram atingido (${e.codigo ?? e.status}): ${e.mensagem}. Story de "${slug}" fica pendente.`, env);
    } else if (e instanceof ErroInstagram && e.codigo === 190) {
      await aviso(`AVISO: ${MSG_TOKEN_190} Story de "${slug}" fica pendente (o carrossel não é afetado).`, env);
    } else {
      await aviso(`AVISO: falha ao publicar o story de "${slug}" (${e?.mensagem || e?.message || e}). Segue pendente para a próxima rodada.`, env);
    }
  } finally {
    if (travou && !publicado) {
      try {
        await redis.del(chaveTravaStory(slug));
      } catch { /* a trava expira sozinha em 15 min */ }
    }
  }
}

/** Trata um erro de publicação (carrossel, Reel ou data comemorativa) e devolve o código de saída. */
export async function tratarErroPublicacao(e, env) {
  if (ehLimite(e)) {
    await aviso(`AVISO: limite da API do Instagram atingido (${e.codigo ?? e.status}): ${e.mensagem}. Nada publicado agora.`, env);
    return 0;
  }
  if (e instanceof ErroInstagram) {
    if (e.codigo === 190 && env.INSTAGRAM_MODO !== 'instagram') {
      console.error(`ERRO: ${MSG_TOKEN_190}`);
      return 1;
    }
    console.error(`ERRO: Instagram respondeu ${e.status}${e.codigo != null ? ` (código ${e.codigo})` : ''}${e.codigo === 190 ? ' — token inválido ou expirado' : ''}: ${e.mensagem}`);
    return 1;
  }
  console.error('ERRO ao publicar no Instagram:', e?.message || e);
  return 1;
}

/** Espera o deploy, trava, publica o carrossel, grava a marca e (se couber) publica o story da mesma notícia. */
async function publicarNoticiaCarrossel(ctx, slug, { storyJaFeito = false } = {}) {
  const {
    redis, env, agora, site, fetchFn, esperar, raiz, renderizar, storiesLigados,
  } = ctx;
  if (!(await aguardarDeploy(site, slug, fetchFn, esperar))) {
    await aviso(`AVISO: o deploy de "${slug}" não ficou pronto em 10 min (JSON ou slide 1 indisponível). A próxima rodada tenta de novo.`, env);
    return 0;
  }

  const travou = await redis.set(chaveTrava(slug), new Date(agora).toISOString(), { nx: true, ex: TRAVA_SEGUNDOS });
  if (!travou) {
    await aviso(`Instagram: "${slug}" já está sendo publicado por outra execução (trava ativa). Pulando.`, env);
    return 0;
  }

  let concluido = false;
  try {
    const render = await carregarRenderizador(renderizar);
    const completo = await lerPostCompleto(raiz, slug);
    const total = render.contarSlides(completo);
    const legenda = montarLegenda(completo, site);
    const slides = render.descreverSlides?.(completo);

    const ig = await abrirSessao(ctx);
    if (!ig) return 1;

    const mediaId = await ig.executar(async (cliente) => {
      const filhos = [];
      for (let n = 1; n <= total; n++) {
        filhos.push(await cliente.criarItemCarrossel(`${site}/api/caderno/ig/${slug}.${n}.jpg`, textoAlternativo(slides?.[n - 1], completo)));
      }
      for (const id of filhos) await cliente.aguardarContainer(id, { esperar });
      const carrossel = await cliente.criarCarrossel(filhos, legenda);
      await cliente.aguardarContainer(carrossel, { esperar });
      return cliente.publicar(carrossel);
    });

    // Marca imediatamente após publicar, para nunca duplicar. Com story a fazer, ele fica
    // 'pendente' até ser publicado (assim uma falha dele é retentada nas rodadas seguintes).
    const fazerStory = storiesLigados && !storyJaFeito;
    const marca = { mediaId, publicadoEm: new Date(agora).toISOString(), ...(fazerStory ? { story: 'pendente' } : {}) };
    await redis.set(chavePublicado(slug), JSON.stringify(marca));
    concluido = true;
    await aviso(`Instagram: carrossel publicado para "${slug}" (${total} slides). mediaId: ${mediaId}`, env);

    // Story da mesma notícia: nunca desfaz nem falha o carrossel (publicarStory não lança).
    if (fazerStory) await publicarStory({ ...ctx, ig, slug, marca });
    return 0;
  } catch (e) {
    return tratarErroPublicacao(e, env);
  } finally {
    if (!concluido) {
      try {
        await redis.del(chaveTrava(slug));
      } catch { /* a trava expira sozinha em 15 min */ }
    }
  }
}

async function lerMarcas(redis, slugs, chave) {
  const marcas = new Map();
  if (!redis) return marcas;
  for (const slug of slugs) {
    const bruto = await redis.get(chave(slug));
    if (bruto) marcas.set(slug, lerJson(bruto) || {});
  }
  return marcas;
}

/** Fluxo antigo (sem horários fixos): 1 carrossel da mais antiga das últimas 12h por coleta, com story. */
async function fluxoLegado(ctx) {
  const {
    redis, env, agora, posts, slugForcado, ativo, storiesLigados,
  } = ctx;
  const janela = slugForcado ? posts.filter((p) => p.slug === slugForcado) : posts;
  const marcas = await lerMarcas(redis, janela.map((p) => p.slug), chavePublicado);
  const publicados = new Set(marcas.keys());
  let candidatos;
  if (slugForcado) {
    if (!janela.length) {
      console.error(`ERRO: notícia "${slugForcado}" não encontrada no índice.`);
      return 1;
    }
    candidatos = janela.filter((p) => !publicados.has(p.slug));
  } else {
    candidatos = selecionarCandidatos(posts, agora, publicados);
  }
  const storiesFeitos = storiesLigados ? await lerMarcas(redis, janela.map((p) => p.slug), chaveStory) : new Map();
  const pendentes = storiesLigados
    ? selecionarStoriesPendentes(janela, agora, marcas, { ignorarJanela: Boolean(slugForcado) }).filter((p) => !storiesFeitos.has(p.slug))
    : [];
  if (!candidatos.length && !pendentes.length) {
    await aviso('Instagram: nenhuma notícia pendente de publicação. Nada a fazer.', env);
    return 0;
  }

  if (!ativo) {
    const lista = candidatos.length ? candidatos.map((p) => `- ${p.slug}`).join('\n') : '(nenhuma)';
    const stories = storiesLigados
      ? `Stories: ligados. Stories pendentes (1 por rodada, o primeiro):\n${pendentes.length ? pendentes.map((p) => `- ${p.slug}`).join('\n') : '(nenhum)'}`
      : 'Stories: desligados (no CMS, em Agendamentos, ou com INSTAGRAM_STORIES=false).';
    await aviso(`Instagram desativado (INSTAGRAM_ATIVO != true). Notícias que seriam publicadas (1 por rodada, a primeira):\n${lista}\n${stories}`, env);
    return 0;
  }

  // Sem carrossel novo: tenta 1 story pendente (notícia já publicada cujo story falhou antes).
  if (!candidatos.length) {
    const pendente = pendentes[0];
    const ig = await abrirSessao(ctx);
    if (!ig) return 1;
    await publicarStory({ ...ctx, ig, slug: pendente.slug, marca: marcas.get(pendente.slug) });
    return 0; // falha de story só avisa; o carrossel dessa notícia já está no ar
  }
  const slug = candidatos[0].slug;
  const storyJaFeito = storiesLigados && Boolean(await redis.get(chaveStory(slug)));
  return publicarNoticiaCarrossel(ctx, slug, { storyJaFeito });
}

/** Coleta no modo novo: só Stories (até 2 por rodada) das notícias das últimas 12h sem story. */
async function fluxoStories(ctx) {
  const {
    redis, env, agora, posts, slugForcado, ativo, config, storiesLigados,
  } = ctx;
  if (ativo) {
    const decisao = podePostarInstagram(config, { agora });
    if (!decisao.pode) {
      await aviso(`Instagram: ${decisao.motivo} Nada publicado nesta rodada.`, env);
      return 0;
    }
  }
  if (!storiesLigados) {
    await aviso('Instagram: stories desligados (no CMS, em Agendamentos, ou com INSTAGRAM_STORIES=false). Nada a fazer.', env);
    return 0;
  }
  let base = selecionarCandidatos(posts, agora);
  if (slugForcado) {
    base = posts.filter((p) => p.slug === slugForcado);
    if (!base.length) {
      console.error(`ERRO: notícia "${slugForcado}" não encontrada no índice.`);
      return 1;
    }
  }
  const slugs = base.map((p) => p.slug);
  const marcas = await lerMarcas(redis, slugs, chavePublicado);
  const stories = await lerMarcas(redis, slugs, chaveStory);
  const pendentes = base.filter((p) => !storyFeito(p.slug, marcas.get(p.slug), stories.get(p.slug))).slice(0, MAX_STORIES_POR_RODADA);
  if (!pendentes.length) {
    await aviso('Instagram: nenhum story pendente. Nada a fazer.', env);
    return 0;
  }
  if (!ativo) {
    await aviso(`Instagram desativado (INSTAGRAM_ATIVO != true). Stories que seriam publicados (até ${MAX_STORIES_POR_RODADA} por rodada):\n${pendentes.map((p) => `- ${p.slug}`).join('\n')}`, env);
    return 0;
  }
  const ig = await abrirSessao(ctx);
  if (!ig) return 1;
  const maisNova = [...pendentes].sort((a, b) => Date.parse(b.publicadoEm) - Date.parse(a.publicadoEm))[0];
  if (!(await aguardarArteStory(ctx.site, maisNova.slug, ctx.fetchFn, ctx.esperar))) {
    await aviso(`AVISO: a arte do story de "${maisNova.slug}" não ficou pronta em 10 min (deploy). Segue pendente para a próxima rodada.`, env);
  }
  for (const p of pendentes) await publicarStory({ ...ctx, ig, slug: p.slug, marca: marcas.get(p.slug) });
  return 0; // falha de story só avisa
}

/** Horário fixo de carrossel: a melhor notícia das últimas 24h ainda sem carrossel (ou a do --slug). */
async function fluxoCarrossel(ctx) {
  const {
    redis, env, posts, slugForcado, ativo, config,
  } = ctx;
  if (ativo && !config.instagram.ativo) {
    await aviso('Instagram: postagem desativada no CMS (Agendamentos). Nada publicado nesta rodada.', env);
    return 0;
  }
  const escolha = await escolherPostDoSlot(ctx, chavePublicado);
  if (escolha.codigo !== undefined) return escolha.codigo;
  const { post } = escolha;
  const storyJaFeito = redis ? Boolean(await redis.get(chaveStory(post.slug))) : false;
  if (!ativo) {
    await aviso(`Instagram desativado (INSTAGRAM_ATIVO != true). Carrossel que seria publicado agora:\n- ${post.slug}\nStories: ${ctx.storiesLigados && !storyJaFeito ? 'ligados (o story sai junto)' : 'não serão publicados junto'}.`, env);
    return 0;
  }
  return publicarNoticiaCarrossel(ctx, post.slug, { storyJaFeito });
}

/** Escolhe a notícia de um horário fixo. Retorna { post } ou { codigo } quando não há o que publicar. */
async function escolherPostDoSlot(ctx, chave) {
  const {
    redis, env, agora, posts, slugForcado,
  } = ctx;
  const fim = agora.getTime();
  const janelaSlot = posts.filter((p) => {
    const t = Date.parse(p.publicadoEm);
    return slugForcado ? p.slug === slugForcado : Number.isFinite(t) && t <= fim && t >= fim - DIA_MS;
  });
  if (slugForcado && !janelaSlot.length) {
    console.error(`ERRO: notícia "${slugForcado}" não encontrada no índice.`);
    return { codigo: 1 };
  }
  const marcas = await lerMarcas(redis, janelaSlot.map((p) => p.slug), chave);
  const excluir = new Set(marcas.keys());
  let post;
  if (slugForcado) {
    post = excluir.has(slugForcado) ? null : janelaSlot[0];
  } else {
    const pesos = redis ? await carregarPesos(redis, posts, agora) : {};
    post = selecionarMelhor(posts, agora, { excluir, pesos });
  }
  if (!post) {
    await aviso('Instagram: nenhuma notícia pendente de publicação. Nada a fazer.', env);
    return { codigo: 0 };
  }
  return { post };
}

// gerarReel numera os slides a partir de 0; o renderizador, a partir de 1.
async function carregarDependenciaReel(injetada, modulo, nome) {
  return injetada || (await import(modulo))[nome];
}

/** Horário fixo de Reel: a melhor notícia das últimas 24h sem Reel (ou a do --slug). */
async function fluxoReel(ctx) {
  const {
    redis, env, agora, site, raiz, renderizar, esperar, ativo, config,
  } = ctx;
  if (ativo && !config.instagram.ativo) {
    await aviso('Instagram: postagem desativada no CMS (Agendamentos). Nada publicado nesta rodada.', env);
    return 0;
  }
  const escolha = await escolherPostDoSlot(ctx, chaveReel);
  if (escolha.codigo !== undefined) return escolha.codigo;
  const { post } = escolha;
  const { slug } = post;
  if (!ativo) {
    await aviso(`Instagram desativado (INSTAGRAM_ATIVO != true). Reel que seria publicado agora${config.instagram.trialReels ? ' (Trial Reel)' : ''}:\n- ${slug}`, env);
    return 0;
  }

  const travou = await redis.set(chaveTravaReel(slug), new Date(agora).toISOString(), { nx: true, ex: TRAVA_REEL_SEGUNDOS });
  if (!travou) {
    await aviso(`Instagram: o Reel de "${slug}" já está sendo publicado por outra execução (trava ativa). Pulando.`, env);
    return 0;
  }

  let publicado = false;
  let dir = '';
  try {
    const render = await carregarRenderizador(renderizar);
    const completo = await lerPostCompleto(raiz, slug);
    dir = await mkdtemp(path.join(os.tmpdir(), 'reel-'));
    let video;
    try {
      const gerarReel = await carregarDependenciaReel(ctx.gerarReel, './instagram-reel.mjs', 'gerarReel');
      const gerarFala = await carregarDependenciaReel(ctx.gerarFala, '../../api/caderno/voz.js', 'gerarFala');
      video = await gerarReel(completo, {
        renderizarSlide: render.renderizarSlide, descreverSlides: render.descreverSlides, gerarFala, dir, env,
      });
    } catch (e) {
      console.error('ERRO ao gerar o Reel:', e?.message || e);
      return 1;
    }
    const legenda = montarLegenda(completo, site);
    const ig = await abrirSessao(ctx);
    if (!ig) return 1;

    const trial = Boolean(config.instagram.trialReels);
    const mediaId = await ig.executar(async (cliente) => {
      const { id, uri } = await cliente.criarReel({ legenda, trial });
      await cliente.enviarVideo(id, await readFile(video.arquivo), uri);
      await cliente.aguardarContainer(id, { esperar, tentativas: 60, intervaloMs: 5000 });
      return cliente.publicar(id);
    });
    publicado = true;
    await redis.set(chaveReel(slug), JSON.stringify({
      mediaId, publicadoEm: new Date(agora).toISOString(), trial, narrado: Boolean(video.narrado), duracao: video.duracao,
    }));
    await aviso(`Instagram: Reel${trial ? ' (Trial)' : ''} publicado para "${slug}". mediaId: ${mediaId}`, env);
    return 0;
  } catch (e) {
    return tratarErroPublicacao(e, env);
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
    if (!publicado) {
      try {
        await redis.del(chaveTravaReel(slug));
      } catch { /* a trava expira sozinha em 30 min */ }
    }
  }
}

/** Dry-run: gera a prévia local (slides, story e legenda; ou o mp4 do Reel). Não toca na API nem no Redis. */
async function fluxoDryRun(ctx) {
  const {
    env, agora, site, raiz, renderizar, posts, slugForcado, saida, formato,
  } = ctx;
  const render = await carregarRenderizador(renderizar);
  let post = slugForcado ? posts.find((p) => p.slug === slugForcado) : selecionarMelhor(posts, agora);
  if (!post && !slugForcado) post = [...posts].sort((a, b) => Date.parse(b.publicadoEm) - Date.parse(a.publicadoEm))[0];
  if (!post) {
    await aviso('Instagram (dry-run): nenhuma notícia encontrada no índice.', env);
    return 0;
  }
  const completo = await lerPostCompleto(raiz, post.slug);
  const destino = saida || SAIDA_PADRAO;
  await mkdir(destino, { recursive: true });
  const legenda = montarLegenda(completo, site);
  await writeFile(path.join(destino, `${post.slug}-legenda.txt`), legenda, 'utf8');

  if (formato === 'reel') {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'reel-'));
    try {
      const gerarReel = await carregarDependenciaReel(ctx.gerarReel, './instagram-reel.mjs', 'gerarReel');
      const gerarFala = await carregarDependenciaReel(ctx.gerarFala, '../../api/caderno/voz.js', 'gerarFala');
      const video = await gerarReel(completo, {
        renderizarSlide: render.renderizarSlide, descreverSlides: render.descreverSlides, gerarFala, dir, env,
      });
      await copyFile(video.arquivo, path.join(destino, `${post.slug}-reel.mp4`));
      await aviso(`Instagram (dry-run): Reel de "${post.titulo}" (${Math.round(video.duracao || 0)}s, ${video.narrado ? 'narrado' : 'sem narração'}) e legenda (${legenda.length} caracteres) em ${destino}`, env);
    } catch (e) {
      console.error('ERRO ao gerar o Reel:', e?.message || e);
      return 1;
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
    return 0;
  }

  const total = render.contarSlides(completo);
  for (let n = 1; n <= total; n++) {
    await writeFile(path.join(destino, `${post.slug}-${n}.jpg`), await render.renderizarSlide(completo, n));
  }
  const temStory = typeof render.renderizarStory === 'function';
  if (temStory) await writeFile(path.join(destino, `${post.slug}-story.jpg`), await render.renderizarStory(completo));
  await aviso(`Instagram (dry-run): "${post.titulo}" | ${total} slide(s)${temStory ? ', arte do story (-story.jpg)' : ''} e legenda (${legenda.length} caracteres) em ${destino}`, env);
  return 0;
}

export async function executarInstagram({
  instagram,
  redis,
  env = process.env,
  agora = new Date(),
  raiz = RAIZ_PADRAO,
  args = {},
  fetchFn = fetch,
  esperar = dormir,
  renderizar,
  gerarFala,
  gerarReel,
} = {}) {
  const {
    dryRun = false, saida = '', slug: slugForcado = '', formato = 'carrossel',
  } = args;
  const site = normalizarSite(env);
  const indice = JSON.parse(await readFile(path.join(raiz, 'index.json'), 'utf8'));
  const posts = indice.posts || [];
  const base = {
    instagram, redis, env, agora, raiz, fetchFn, esperar, renderizar, gerarFala, gerarReel, site, posts, slugForcado, saida, formato,
  };

  if (dryRun) return fluxoDryRun(base);

  const ativo = env.INSTAGRAM_ATIVO === 'true';
  if (ativo && !redis) {
    console.error('ERRO: Redis (UPSTASH_REDIS_REST_URL/TOKEN) não configurado. Sem ele não há idempotência; nada será publicado.');
    return 1;
  }

  // Agenda do CMS: liga/desliga, janela, horários fixos, Reels e stories. Sem Redis, vale o padrão.
  const config = await lerConfig(redis);
  const ctx = {
    ...base, ativo, config, storiesLigados: storiesLigadosNaAgenda(config, env),
  };

  if (formato === 'reel') return fluxoReel(ctx);
  if (formato === 'carrossel') return fluxoCarrossel(ctx);
  if (!modoAntigo(config)) return fluxoStories(ctx);

  // Modo antigo: INSTAGRAM_ATIVO é a chave-mestra; o CMS liga/desliga e define a janela.
  if (ativo) {
    const decisao = podePostarInstagram(config, { agora });
    if (!decisao.pode) {
      await aviso(`Instagram: ${decisao.motivo} Nada publicado nesta rodada.`, env);
      return 0;
    }
  }
  return fluxoLegado(ctx);
}

async function main() {
  const args = lerArgs(process.argv.slice(2));
  let redis = null;
  if (!args.dryRun) {
    const { obterRedis } = await import('../../api/_lib/redis.js');
    redis = obterRedis(process.env);
  }
  return executarInstagram({ redis, args });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  acompanharLog();
  main().then(
    (codigo) => encerrar('caderno-instagram', codigo),
    (e) => {
      console.error('Falha inesperada:', e?.message || e);
      return encerrar('caderno-instagram', 1, e);
    },
  );
}
