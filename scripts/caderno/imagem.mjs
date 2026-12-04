// Imagem de cada notícia do Caderno: og:image / twitter:image das matérias-fonte.
// O renderizador do carrossel (satori + resvg) só desenha JPEG e PNG; o resto é descartado.
// Backfill: node scripts/caderno/imagem.mjs --backfill [--dias=7] [--slug=xxx] [--dry-run]
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { USER_AGENT, decodificarEntidades } from './rss.mjs';
import { escreverJsonAtomico, lerIndex, entradaImagemIndice } from './publicar.mjs';
import { imagemReserva } from '../../api/_lib/imagens-reserva.js';

export const MAX_BYTES = 8 * 1024 * 1024;
export const MIN_LARGURA = 600;
export const MIN_ALTURA = 400;
export const PROPORCAO_MIN = 0.5;
export const PROPORCAO_MAX = 2.6;
export const MAX_CANDIDATOS = 6;

const CHAVES_META = ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src'];
const RUIM_CAMINHO = /logo|placeholder|default|avatar|favicon|sprite|blank/i;
const RUIM_EXT = /\.(svg|gif|webp|avif)$/i;

function atributos(tag) {
  const attrs = {};
  const re = /([^\s=<>"'/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = re.exec(tag))) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return attrs;
}

function absoluta(valor, urlBase) {
  const v = decodificarEntidades(String(valor || '')).trim();
  if (!v) return null;
  try {
    const u = new URL(v, urlBase);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

export function urlImagemRuim(url) {
  try {
    const u = new URL(url);
    return RUIM_EXT.test(u.pathname) || RUIM_CAMINHO.test(u.pathname);
  } catch {
    return true;
  }
}

/**
 * Versões sem selo de imagens de veículos conhecidos. O og:image do Guardian (i.guim.co.uk) é
 * assinado e leva o logo do jornal sobreposto; o mesmo recorte limpo está em media.guim.co.uk.
 * Devolve a URL alternativa ou null.
 */
export function urlSemSelo(url) {
  const m = /^https:\/\/i\.guim\.co\.uk\/img\/media\/([0-9a-f]{20,})\/([0-9_]+)\/master\/\d+\.jpg(?:\?.*)?$/i.exec(String(url));
  return m ? `https://media.guim.co.uk/${m[1]}/${m[2]}/2000.jpg` : null;
}

/** Candidatas (URLs absolutas, sem duplicatas) do HTML, por prioridade das metatags. */
export function extrairImagensDeHtml(html, urlBase) {
  const porChave = new Map();
  let imageSrc = [];
  const tags = String(html || '').match(/<(?:meta|link)\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const a = atributos(tag);
    if (/^<link/i.test(tag)) {
      if ((a.rel || '').toLowerCase().split(/\s+/).includes('image_src') && a.href) imageSrc.push(a.href);
      continue;
    }
    const chave = (a.property || a.name || '').toLowerCase();
    if (!CHAVES_META.includes(chave) || !a.content) continue;
    if (!porChave.has(chave)) porChave.set(chave, []);
    porChave.get(chave).push(a.content);
  }
  const ordenadas = [...CHAVES_META.flatMap((c) => porChave.get(c) || []), ...imageSrc];
  const saida = [];
  for (const bruta of ordenadas) {
    const url = absoluta(bruta, urlBase);
    if (!url || urlImagemRuim(url) || saida.includes(url)) continue;
    // A versão sem selo vem antes; a original fica como reserva caso ela não valide.
    const limpa = urlSemSelo(url);
    if (limpa && !saida.includes(limpa)) saida.push(limpa);
    saida.push(url);
  }
  return saida;
}

/** Lê tipo e dimensões de PNG/JPEG pelos magic bytes. */
export function dimensoesImagem(buf) {
  if (!buf || buf.length < 10) return null;
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { tipo: 'image/png', largura: buf.readUInt32BE(16), altura: buf.readUInt32BE(20) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      let marcador = buf[i + 1];
      if (marcador === 0xff) { i++; continue; }
      if (marcador === 0xd8 || marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd7)) { i += 2; continue; }
      if (marcador >= 0xc0 && marcador <= 0xcf && marcador !== 0xc4 && marcador !== 0xc8 && marcador !== 0xcc) {
        return { tipo: 'image/jpeg', altura: buf.readUInt16BE(i + 5), largura: buf.readUInt16BE(i + 7) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

async function lerCorpoLimitado(res, limite) {
  const cl = Number(res.headers?.get?.('content-length'));
  if (Number.isFinite(cl) && cl > limite) return null;
  if (res.body?.getReader) {
    const reader = res.body.getReader();
    const partes = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limite) {
        await reader.cancel().catch(() => {});
        return null;
      }
      partes.push(value);
    }
    return Buffer.concat(partes);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return buf.length > limite ? null : buf;
}

/** Baixa e valida a imagem. Nunca lança. */
export async function validarImagem(url, { fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/jpeg,image/png;q=0.9,*/*;q=0.5' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const buf = await lerCorpoLimitado(res, MAX_BYTES);
    if (!buf) return null;
    const d = dimensoesImagem(buf);
    if (!d || d.largura < MIN_LARGURA || d.altura < MIN_ALTURA) return null;
    const prop = d.largura / d.altura;
    if (prop < PROPORCAO_MIN || prop > PROPORCAO_MAX) return null;
    return { url, largura: d.largura, altura: d.altura, tipo: d.tipo };
  } catch {
    return null;
  }
}

/** Primeiro candidato válido ({url, fonte}, em ordem de preferência) ou null. */
export async function escolherImagem(candidatos, opts = {}) {
  const vistos = new Set();
  let testados = 0;
  for (const c of candidatos || []) {
    if (!c?.url || vistos.has(c.url)) continue;
    if (testados >= MAX_CANDIDATOS) break;
    vistos.add(c.url);
    testados++;
    const v = await validarImagem(c.url, opts);
    if (v) return { ...v, fonte: c.fonte };
  }
  return null;
}

/** Monta candidatos a partir de fontes de extrairCluster ({item, imagens}), na ordem dada. */
export function candidatosDasFontes(fontes) {
  const out = [];
  for (const f of fontes) {
    const nome = f.item?.fonteNome;
    const urls = [...(f.imagens || [])];
    const rss = f.item?.imagemRss ? absoluta(f.item.imagemRss, f.item.url) : null;
    if (rss && !urlImagemRuim(rss)) urls.push(rss);
    for (const url of urls) out.push({ url, fonte: nome });
  }
  return out;
}

// ---------- imagem do assunto (Wikipedia / Wikimedia Commons) ----------
// Quando as fontes não têm foto utilizável, procura a imagem principal do artigo da Wikipedia
// (em inglês) sobre a marca, o produto ou a pessoa da notícia. Só imagens de licença livre
// (pilicense=free); o crédito (autor + licença) vem dos metadados do arquivo.

const API_WIKIPEDIA = 'https://en.wikipedia.org/w/api.php';
// Miniaturas do Wikimedia só existem em tamanhos padronizados (1280 funciona; 1600 não).
const LARGURA_MINIATURA = 1280;
// A descrição curta do artigo precisa indicar que o assunto é de tecnologia/negócios/ciência
// (evita "Telegram" → telegrama, "Apple" → fruta).
const DESCRICAO_TECH = /\b(software|app|application|service|company|corporation|conglomerate|brand|manufacturer|console|phone|smartphone|tablet|computer|laptop|video game|game|operating system|chip|processor|semiconductor|artificial intelligence|chatbot|language model|website|platform|social media|social network|messaging|browser|search engine|technology|electronics|device|spacecraft|rocket|satellite|telescope|space agency|automaker|electric vehicle|businessman|businesswoman|entrepreneur|executive|programming|protocol|cloud|internet|streaming|camera|wearable|television|startup|engineer|scientist|agency|government|regulator|exchange|bank|network|malware|cyber|encryption)\b/i;

const semAcentoMin = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

async function apiWikipedia(params, { fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const u = new URL(API_WIKIPEDIA);
  for (const [k, v] of Object.entries({ action: 'query', format: 'json', formatversion: '2', ...params })) u.searchParams.set(k, v);
  const res = await fetchImpl(u.href, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
  return res.json();
}

const PROPS_PAGINA = {
  prop: 'pageimages|description', piprop: 'thumbnail|name', pithumbsize: String(LARGURA_MINIATURA), pilicense: 'free',
};

/** O título do artigo tem relação com o termo? (alguma palavra de 3+ letras em comum) */
function tituloCombina(titulo, termo) {
  const palavras = (t) => new Set(semAcentoMin(t).split(/[^a-z0-9]+/).filter((p) => p.length >= 3 || /\d/.test(p)));
  const a = palavras(titulo);
  return [...palavras(termo)].some((p) => a.has(p));
}

const paginaServe = (p, termo) => p && !p.missing && p.thumbnail?.source && p.pageimage
  && DESCRICAO_TECH.test(p.description || '') && tituloCombina(p.title, termo);

/** Crédito do arquivo (autor e licença) pelos metadados do Commons. */
async function creditoArquivo(nomeArquivo, opts) {
  const j = await apiWikipedia({ titles: `File:${nomeArquivo}`, prop: 'imageinfo', iiprop: 'extmetadata|url' }, opts);
  const info = j?.query?.pages?.[0]?.imageinfo?.[0];
  const meta = info?.extmetadata || {};
  const limpo = (v) => decodificarEntidades(String(v || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  // Alguns autores trazem e-mail/usuário entre colchetes: fica só o nome.
  const autor = limpo(meta.Artist?.value).replace(/\s*[[(].*$/, '').slice(0, 60) || 'autor desconhecido';
  const licencaBruta = limpo(meta.LicenseShortName?.value);
  const licenca = /public domain/i.test(licencaBruta) ? 'domínio público' : licencaBruta || 'licença livre';
  return { autor, licenca, pagina: info?.descriptionurl || null };
}

/**
 * Imagem livre do artigo da Wikipedia sobre `termo` (marca, produto, pessoa...). Tenta o título
 * exato e depois a busca; valida JPEG/PNG e tamanho. Logos (SVG) voltam com modo 'logo' para
 * serem exibidos inteiros. Devolve a imagem pronta para o post ou null. Nunca lança.
 */
export async function buscarImagemWikipedia(termo, opts = {}) {
  const t = String(termo || '').trim();
  if (t.length < 2) return null;
  try {
    let pagina = null;
    const exato = await apiWikipedia({ titles: t, redirects: '1', ...PROPS_PAGINA }, opts);
    const p0 = exato?.query?.pages?.[0];
    if (paginaServe(p0, t)) pagina = p0;
    if (!pagina) {
      const busca = await apiWikipedia({
        generator: 'search', gsrsearch: t, gsrlimit: '5', gsrnamespace: '0', ...PROPS_PAGINA,
      }, opts);
      const paginas = (busca?.query?.pages || []).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
      pagina = paginas.find((p) => paginaServe(p, t)) || null;
    }
    if (!pagina) return null;
    const v = await validarImagem(pagina.thumbnail.source.split('?')[0], opts);
    if (!v) return null;
    const { autor, licenca, pagina: paginaArquivo } = await creditoArquivo(pagina.pageimage, opts);
    // Logo (SVG): o crédito cita a marca; slide e site mostram o logo inteiro, sem corte.
    // PNG na Wikipedia costuma ser render de produto com fundo transparente: também inteiro.
    const logo = /\.svg$/i.test(pagina.pageimage);
    const inteira = !logo && v.tipo === 'image/png';
    const quem = logo ? pagina.title.replace(/\s*\([^)]*\)\s*$/, '') : autor;
    return {
      ...v,
      fonte: 'Wikimedia Commons',
      autor: quem,
      licenca,
      credito: `${quem} / Wikimedia Commons (${licenca})`,
      pagina: paginaArquivo,
      assunto: pagina.title,
      ...(logo ? { modo: 'logo' } : {}),
      ...(inteira ? { modo: 'inteira' } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Termos para buscar a imagem do assunto, do mais específico ao mais geral: os indicados pela IA
 * na redação (`assuntosImagem`), depois nomes próprios do título (sequências com maiúscula ou
 * número) e a primeira tag.
 */
export function termosImagem(post) {
  const termos = [];
  const add = (t) => {
    const limpo = String(t || '').replace(/\s+/g, ' ').trim();
    if (limpo.length >= 2 && !termos.some((x) => semAcentoMin(x) === semAcentoMin(limpo))) termos.push(limpo);
  };
  for (const t of Array.isArray(post?.assuntosImagem) ? post.assuntosImagem : []) add(t);

  const tags = new Set((post?.tags || []).map(semAcentoMin));
  const palavras = String(post?.titulo || '').split(/\s+/);
  const sequencias = [];
  let atual = [];
  palavras.forEach((bruta, i) => {
    const p = bruta.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+]+$/gu, '');
    const nomeProprio = /^\p{Lu}/u.test(p) || (/\d/.test(p) && atual.length > 0);
    // A primeira palavra é maiúscula por ser início de frase: só conta se também for tag.
    const vale = p && nomeProprio && (i > 0 || tags.has(semAcentoMin(p)));
    if (vale) atual.push(p);
    if (!vale || /[,:;]$/.test(bruta)) {
      if (atual.length) sequencias.push(atual.join(' '));
      atual = [];
    }
  });
  if (atual.length) sequencias.push(atual.join(' '));
  // Sequências mais longas (mais específicas) primeiro.
  sequencias.sort((a, b) => b.split(' ').length - a.split(' ').length).forEach(add);
  if (post?.tags?.[0]) add(post.tags[0]);
  return termos.slice(0, 5);
}

/**
 * Imagem da notícia, em ordem: foto das matérias-fonte → imagem livre do assunto na Wikipedia →
 * imagem de reserva da editoria. Sempre devolve uma imagem.
 */
export async function resolverImagem({ candidatos = [], post }, opts = {}) {
  const daFonte = await escolherImagem(candidatos, opts);
  if (daFonte) return daFonte;
  for (const termo of termosImagem(post)) {
    const img = await buscarImagemWikipedia(termo, opts);
    if (img) return img;
  }
  const { url, largura, altura, tipo, fonte, autor, licenca, credito, pagina } = imagemReserva(post?.categoria);
  return {
    url, largura, altura, tipo, fonte, autor, licenca, credito, pagina, reserva: true,
  };
}

// ---------- backfill ----------
export function lerArgs(argv) {
  const args = { backfill: false, dias: 7, slug: '', dryRun: false };
  for (const a of argv) {
    if (a === '--backfill') args.backfill = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--dias=')) args.dias = Number(a.slice(7)) || 7;
    else if (a.startsWith('--slug=')) args.slug = a.slice(7);
  }
  return args;
}

async function baixarHtml(url, { fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).slice(0, 3_000_000);
}

export async function backfill(raiz, { dias = 7, slug = '', dryRun = false, fetchImpl = fetch, agora = new Date(), log = console.log } = {}) {
  const idx = await lerIndex(raiz);
  const limite = agora.getTime() - dias * 86400000;
  const resultado = [];
  let alterouIndex = false;
  for (const entrada of idx.posts) {
    if (slug ? entrada.slug !== slug : Date.parse(entrada.publicadoEm) < limite) continue;
    const arquivo = path.join(raiz, 'posts', `${entrada.slug}.json`);
    let post;
    try {
      post = JSON.parse(await fs.readFile(arquivo, 'utf8'));
    } catch {
      resultado.push({ slug: entrada.slug, motivo: 'post ilegível' });
      continue;
    }
    if (post.imagem?.url) continue;
    const candidatos = [];
    const motivos = [];
    for (const f of post.fontes || []) {
      try {
        const html = await baixarHtml(f.url, { fetchImpl });
        const imgs = extrairImagensDeHtml(html, f.url);
        if (!imgs.length) motivos.push(`${f.nome}: sem og:image`);
        for (const url of imgs) candidatos.push({ url, fonte: f.nome });
      } catch (e) {
        motivos.push(`${f.nome}: ${e?.message || e}`);
      }
    }
    // Sempre resolve: fonte → assunto na Wikipedia → reserva da editoria.
    const img = await resolverImagem({ candidatos, post }, { fetchImpl });
    const origem = img.reserva ? 'reserva da editoria' : img.assunto ? `assunto "${img.assunto}"` : 'matéria-fonte';
    log(`${entrada.slug}: ${origem} · ${img.fonte} ${img.largura}x${img.altura} ${img.url}${motivos.length ? ` (fontes: ${motivos.join('; ')})` : ''}`);
    resultado.push({ slug: entrada.slug, imagem: img });
    if (dryRun) continue;
    // Insere `imagem` logo depois de porQueImporta (antes de fontes), como em publicarPost.
    const novo = {};
    for (const [k, v] of Object.entries(post)) {
      if (k === 'fontes') novo.imagem = img;
      novo[k] = v;
    }
    if (!novo.imagem) novo.imagem = img;
    await escreverJsonAtomico(arquivo, novo);
    entrada.imagem = entradaImagemIndice(img);
    alterouIndex = true;
  }
  if (alterouIndex) await escreverJsonAtomico(path.join(raiz, 'index.json'), idx);
  return resultado;
}

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno');

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = lerArgs(process.argv.slice(2));
  if (!args.backfill) {
    console.error('Uso: node scripts/caderno/imagem.mjs --backfill [--dias=7] [--slug=xxx] [--dry-run]');
    process.exit(2);
  }
  const r = await backfill(RAIZ, args);
  const com = r.filter((x) => x.imagem).length;
  console.log(`\nBackfill: ${com} com imagem, ${r.length - com} sem${args.dryRun ? ' (dry-run, nada gravado)' : ''}.`);
}
