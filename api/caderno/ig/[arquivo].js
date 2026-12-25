// Slides JPEG do carrossel do Instagram, servidos por URL pública:
//   /api/caderno/ig/{slug}.{n}.jpg      (n = 1..9, 1-based: slides do carrossel, 1080x1350)
//   /api/caderno/ig/{slug}.story.jpg    (arte vertical do story, 1080x1920)
//   /api/caderno/ig/{id}.data.jpg       (story da data comemorativa de hoje, 1080x1920)
// O JPEG é gerado sob demanda a partir de public/caderno/posts/{slug}.json; o CDN guarda por 1 ano.
import {
  renderizarSlide, renderizarStory, contarSlides, carregarFotoPost,
} from '../../_lib/instagram-slides.js';
import { renderizarStoryData } from '../../_lib/instagram-datas.js';
import { datasDoMomento, lerDatas } from '../../_lib/caderno/datas.js';
import { obterRedis } from '../../_lib/redis.js';
import { reportarErro } from '../../_lib/monitoramento.js';

export const CACHE_LONGO = 'public, max-age=86400, s-maxage=31536000, immutable';
export const CACHE_CURTO = 'public, max-age=60, s-maxage=300';

const PADRAO_ARQUIVO = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.([1-9]|story)\.jpg$/;
const PADRAO_DATA = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.data\.jpg$/;
const SITE_PADRAO = 'https://hdl-solucoes-mu.vercel.app';
const TIMEOUT_MS = 8000;

function urlSite(env) {
  const base = env.SITE_URL
    || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : SITE_PADRAO);
  return String(base).replace(/\/+$/, '');
}

const texto = (status, mensagem) => ({
  status,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  corpo: mensagem,
});

/**
 * Arte de uma data comemorativa. Só é pública no dia, a partir do horário e com a data ligada: antes
 * disso, a mensagem ainda é rascunho da equipe. O texto muda no CMS, então o cache é curto.
 */
async function processarData(id, redis, agora) {
  try {
    const item = redis ? datasDoMomento(await lerDatas(redis), agora).find((d) => d.id === id) : null;
    if (!item) return texto(404, 'Data não encontrada.');
    return {
      status: 200,
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': CACHE_CURTO },
      corpo: await renderizarStoryData(item),
    };
  } catch (erro) {
    console.error('[caderno/ig] erro ao gerar a arte da data:', erro);
    reportarErro(erro, { origem: 'caderno:ig' });
    return texto(500, 'Erro ao gerar a arte.');
  }
}

/** Lógica pura (testável): resolve o nome do arquivo em { status, headers, corpo }. */
export async function processar({
  arquivo, fetchFn = fetch, fetchFoto = fetch, env = process.env, redis, agora = new Date(),
}) {
  const data = PADRAO_DATA.exec(String(arquivo ?? ''));
  if (data) return processarData(data[1], redis === undefined ? obterRedis(env) : redis, agora);
  const m = PADRAO_ARQUIVO.exec(String(arquivo ?? ''));
  if (!m) return texto(400, 'Nome de arquivo inválido.');
  const [, slug, nTexto] = m;

  try {
    const resposta = await fetchFn(`${urlSite(env)}/caderno/posts/${slug}.json`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (resposta.status === 404) return texto(404, 'Notícia não encontrada.');
    if (!resposta.ok) throw new Error(`Falha ao buscar o post (${resposta.status})`);
    // O rewrite "/caderno/:path*" do vercel.json devolve o index.html (200) para JSON inexistente.
    const tipo = resposta.headers?.get?.('content-type') || 'application/json';
    if (!/json/i.test(tipo)) return texto(404, 'Notícia não encontrada.');
    const post = await resposta.json();

    if (nTexto === 'story') {
      // Story: sempre com foto (a do post ou a reserva); se a do post falhou, cache curto.
      const { foto, imagem, falhou } = await carregarFotoPost(post, { fetchFn: fetchFoto });
      const corpo = await renderizarStory(post, { foto, imagem });
      return {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': falhou ? CACHE_CURTO : CACHE_LONGO,
        },
        corpo,
      };
    }

    const n = Number(nTexto);
    const total = contarSlides(post);
    if (n > total) return texto(404, 'Slide não encontrado.');

    // Foto da notícia (campo `imagem`). Se o post tem foto mas ela falhou agora, o slide sai sem
    // foto com cache curto, para a próxima requisição tentar de novo em vez de fixar por 1 ano.
    // O último slide (CTA escuro) não usa foto.
    const { foto, imagem, falhou } = n < total
      ? await carregarFotoPost(post, { fetchFn: fetchFoto })
      : { foto: null, imagem: null, falhou: false };
    const corpo = await renderizarSlide(post, n, { foto, imagem });
    return {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': falhou ? CACHE_CURTO : CACHE_LONGO,
      },
      corpo,
    };
  } catch (erro) {
    console.error('[caderno/ig] erro ao gerar slide:', erro);
    reportarErro(erro, { origem: 'caderno:ig' });
    return texto(500, 'Erro ao gerar o slide.');
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    res.end('Método não permitido.');
    return;
  }
  const { status, headers, corpo } = await processar({ arquivo: req.query?.arquivo });
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.setHeader('Content-Length', Buffer.byteLength(corpo));
  res.end(req.method === 'HEAD' ? undefined : corpo);
}
