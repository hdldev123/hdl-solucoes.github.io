// Publica cada notícia nova do Caderno HDL como carrossel no Instagram. Roda no GitHub Actions
// depois da coleta (workflow caderno-instagram.yml).
// Uso: node scripts/caderno/instagram.mjs [--dry-run] [--saida=dir] [--slug=xxx]
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { criarInstagram, ErroInstagram } from './instagram-api.mjs';
import { lerConfig, podePostarInstagram } from '../../api/_lib/caderno/agenda.js';

const RAIZ_PADRAO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno');
const SITE_PADRAO = 'https://hdl-solucoes-mu.vercel.app';
const JANELA_MS = 12 * 3600 * 1000;
const RENOVAR_APOS_MS = 3 * 24 * 3600 * 1000;
const LIMITE_LEGENDA = 2200;
const MAX_HASHTAGS = 30;
const MAX_TAGS = 5;
const TRAVA_SEGUNDOS = 900;
const ESPERA_DEPLOY_MS = 20000;
const TENTATIVAS_DEPLOY = 30; // 30 x 20s = 10 min
const SAIDA_PADRAO = 'instagram-preview';

const chavePublicado = (slug) => `caderno:instagram:publicado:${slug}`;
const chaveTrava = (slug) => `caderno:instagram:trava:${slug}`;
const CHAVE_TOKEN = 'caderno:instagram:token';

const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function lerArgs(argv) {
  const args = { dryRun: false, saida: '', slug: '' };
  for (const a of argv) {
    if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--saida=')) args.saida = a.slice(8);
    else if (a.startsWith('--slug=')) args.slug = a.slice(7);
  }
  return args;
}

export function normalizarSite(env = {}) {
  return (env.SITE_URL || SITE_PADRAO).replace(/\/+$/, '');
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

export function montarHashtags(post) {
  const vistas = new Set();
  const saida = [];
  const adicionar = (h) => {
    const k = h.toLowerCase();
    if (!h || vistas.has(k) || saida.length >= MAX_HASHTAGS) return;
    vistas.add(k);
    saida.push(h);
  };
  ['#CadernoHDL', '#HDLSolucoes', '#tecnologia'].forEach(adicionar);
  adicionar(hashtag(post.categoria));
  let tags = 0;
  for (const t of post.tags || []) {
    if (tags >= MAX_TAGS) break;
    const antes = saida.length;
    adicionar(hashtag(t));
    if (saida.length > antes) tags++;
  }
  return saida;
}

export function montarLegenda(post, site) {
  void site; // o link do Caderno fica na bio; o parâmetro é mantido para evoluções futuras
  const nomes = [...new Set((post.fontes || []).map((f) => String(f?.nome || '').trim()).filter(Boolean))];
  const fontes = `${nomes.length ? `Fontes: ${nomes.join(', ')}. ` : ''}Texto produzido com IA a partir das fontes citadas.`;
  const montar = (resumo) => [
    post.titulo,
    '',
    resumo,
    '',
    '📖 Notícia completa no Caderno HDL: link na bio.',
    '📬 Assine a newsletter gratuita e receba o resumo do dia toda manhã.',
    '',
    fontes,
    '',
    montarHashtags(post).join(' '),
  ].join('\n');

  let resumo = String(post.resumo || '').trim();
  let legenda = montar(resumo);
  if (legenda.length > LIMITE_LEGENDA) {
    const sobra = LIMITE_LEGENDA - montar('').length;
    resumo = sobra > 1 ? `${resumo.slice(0, sobra - 1).trimEnd()}…` : '';
    legenda = montar(resumo);
  }
  return legenda;
}

async function aviso(texto, env) {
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
  return { contarSlides: m.contarSlides, renderizarSlide: m.renderizarSlide };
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
} = {}) {
  const { dryRun = false, saida = '', slug: slugForcado = '' } = args;
  const site = normalizarSite(env);
  const indice = JSON.parse(await readFile(path.join(raiz, 'index.json'), 'utf8'));
  const posts = indice.posts || [];

  // --- Dry-run: não toca na API nem no Redis; só gera a prévia local.
  if (dryRun) {
    const render = await carregarRenderizador(renderizar);
    let post = slugForcado ? posts.find((p) => p.slug === slugForcado) : selecionarCandidatos(posts, agora)[0];
    if (!post && !slugForcado) post = [...posts].sort((a, b) => Date.parse(b.publicadoEm) - Date.parse(a.publicadoEm))[0];
    if (!post) {
      await aviso('Instagram (dry-run): nenhuma notícia encontrada no índice.', env);
      return 0;
    }
    const completo = await lerPostCompleto(raiz, post.slug);
    const dir = saida || SAIDA_PADRAO;
    await mkdir(dir, { recursive: true });
    const total = render.contarSlides(completo);
    for (let n = 1; n <= total; n++) {
      await writeFile(path.join(dir, `${post.slug}-${n}.jpg`), await render.renderizarSlide(completo, n));
    }
    const legenda = montarLegenda(completo, site);
    await writeFile(path.join(dir, `${post.slug}-legenda.txt`), legenda, 'utf8');
    await aviso(`Instagram (dry-run): "${post.titulo}" | ${total} slide(s) e legenda (${legenda.length} caracteres) em ${dir}`, env);
    return 0;
  }

  const ativo = env.INSTAGRAM_ATIVO === 'true';
  if (ativo && !redis) {
    console.error('ERRO: Redis (UPSTASH_REDIS_REST_URL/TOKEN) não configurado. Sem ele não há idempotência; nada será publicado.');
    return 1;
  }

  // Liga/desliga e janela de horário do CMS (Agendamentos); INSTAGRAM_ATIVO segue como chave-mestra.
  if (ativo) {
    const config = await lerConfig(redis);
    const decisao = podePostarInstagram(config, { agora });
    if (!decisao.pode) {
      await aviso(`Instagram: ${decisao.motivo} Nada publicado nesta rodada.`, env);
      return 0;
    }
  }

  // --- Seleção
  const janela = slugForcado ? posts.filter((p) => p.slug === slugForcado) : posts;
  const publicados = new Set();
  if (redis) {
    for (const p of janela) {
      if (await redis.get(chavePublicado(p.slug))) publicados.add(p.slug);
    }
  }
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
  if (!candidatos.length) {
    await aviso('Instagram: nenhuma notícia pendente de publicação. Nada a fazer.', env);
    return 0;
  }

  if (!ativo) {
    const lista = candidatos.map((p) => `- ${p.slug}`).join('\n');
    await aviso(`Instagram desativado (INSTAGRAM_ATIVO != true). Notícias que seriam publicadas (1 por rodada, a primeira):\n${lista}`, env);
    return 0;
  }

  const post = candidatos[0];
  const slug = post.slug;

  // --- Esperar o deploy
  if (!(await aguardarDeploy(site, slug, fetchFn, esperar))) {
    await aviso(`AVISO: o deploy de "${slug}" não ficou pronto em 10 min (JSON ou slide 1 indisponível). A próxima rodada tenta de novo.`, env);
    return 0;
  }

  // --- Trava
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

    const unificado = env.INSTAGRAM_MODO !== 'instagram';
    const criarCliente = typeof instagram === 'function'
      ? instagram
      : instagram
        ? () => instagram
        : (token) => criarInstagram({ token, userId: env.INSTAGRAM_USER_ID || undefined, versao: env.INSTAGRAM_API_VERSION || undefined, modo: unificado ? 'unificado' : 'instagram', fetchFn });

    const escolha = unificado
      // Login unificado: token de usuário do sistema (não expira); o Redis não guarda token.
      ? { token: env.INSTAGRAM_ACCESS_TOKEN || '', origem: 'secret', precisaRenovar: false }
      : await escolherToken(redis, env, agora);
    if (!escolha.token) {
      console.error('ERRO: nenhum token do Instagram disponível (defina o secret INSTAGRAM_ACCESS_TOKEN).');
      return 1;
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

    const publicarCom = async (tokenUso) => {
      const ig = criarCliente(tokenUso);
      const filhos = [];
      for (let n = 1; n <= total; n++) {
        filhos.push(await ig.criarItemCarrossel(`${site}/api/caderno/ig/${slug}.${n}.jpg`));
      }
      for (const id of filhos) await ig.aguardarContainer(id, { esperar });
      const carrossel = await ig.criarCarrossel(filhos, legenda);
      await ig.aguardarContainer(carrossel, { esperar });
      return ig.publicar(carrossel);
    };

    let mediaId;
    try {
      mediaId = await publicarCom(token);
    } catch (e) {
      if (e?.codigo === 190 && !unificado && origem === 'redis' && env.INSTAGRAM_ACCESS_TOKEN && env.INSTAGRAM_ACCESS_TOKEN !== token) {
        await aviso('AVISO: token do Redis rejeitado (190). Tentando com o secret INSTAGRAM_ACCESS_TOKEN.', env);
        await redis.del(CHAVE_TOKEN);
        mediaId = await publicarCom(env.INSTAGRAM_ACCESS_TOKEN);
      } else {
        throw e;
      }
    }

    // Marca imediatamente após publicar, para nunca duplicar.
    await redis.set(chavePublicado(slug), JSON.stringify({ mediaId, publicadoEm: new Date(agora).toISOString() }));
    concluido = true;
    await aviso(`Instagram: carrossel publicado para "${slug}" (${total} slides). mediaId: ${mediaId}`, env);
    return 0;
  } catch (e) {
    if (ehLimite(e)) {
      await aviso(`AVISO: limite da API do Instagram atingido (${e.codigo ?? e.status}): ${e.mensagem}. Nada publicado agora.`, env);
      return 0;
    }
    if (e instanceof ErroInstagram) {
      if (e.codigo === 190 && env.INSTAGRAM_MODO !== 'instagram') {
        console.error('ERRO: o token do Instagram foi revogado ou é inválido (código 190). Gere um novo em Casos de uso > API do Instagram > Gerar token e atualize o secret INSTAGRAM_ACCESS_TOKEN.');
        return 1;
      }
      console.error(`ERRO: Instagram respondeu ${e.status}${e.codigo != null ? ` (código ${e.codigo})` : ''}${e.codigo === 190 ? ' — token inválido ou expirado' : ''}: ${e.mensagem}`);
      return 1;
    }
    console.error('ERRO ao publicar no Instagram:', e?.message || e);
    return 1;
  } finally {
    if (!concluido) {
      try {
        await redis.del(chaveTrava(slug));
      } catch { /* a trava expira sozinha em 15 min */ }
    }
  }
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
  main().then(
    (codigo) => process.exit(codigo),
    (e) => {
      console.error('Falha inesperada:', e?.message || e);
      process.exit(1);
    },
  );
}
