// Coleta as métricas (insights) dos posts do Instagram 48h depois de publicados e grava no Redis
// (caderno:instagram:metricas:{formato}:{slug}) para o CMS e a curadoria. Nunca derruba o job.
// Uso: node scripts/caderno/instagram-metricas.mjs
import { readFile, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { criarInstagram, ErroInstagram } from './instagram-api.mjs';
import { escolherToken } from './instagram.mjs';
import { encerrar } from './encerrar.mjs';
import { reportarErro } from '../../api/_lib/monitoramento.js';

const RAIZ_PADRAO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno');
const JANELA_MS = 12 * 24 * 3600 * 1000;
const ESPERA_MS = 48 * 3600 * 1000;
const METRICAS = ['reach', 'likes', 'comments', 'saved', 'shares', 'total_interactions', 'views'];
const METRICAS_AUTORAIS = [...METRICAS, 'ig_reels_avg_watch_time'];
const EXTRAS = ['views', 'total_interactions', 'ig_reels_avg_watch_time'];
const SEM_EXTRAS = METRICAS.filter((m) => !EXTRAS.includes(m));
const JANELA_AUTORAIS_MS = 30 * 24 * 3600 * 1000;
const MAX_AUTORAIS = 200;
const CHAVE_AUTORAIS = 'caderno:instagram:metricas:autorais';
const chaveAutoral = (mediaId) => `caderno:instagram:metricas:reel-autoral:${mediaId}`;
const FORMATOS = {
  carrossel: (slug) => `caderno:instagram:publicado:${slug}`,
  reel: (slug) => `caderno:instagram:reel:${slug}`,
};
const chaveMetricas = (formato, slug) => `caderno:instagram:metricas:${formato}:${slug}`;

const MSG_PERMISSAO = 'AVISO: o Instagram negou a leitura das métricas. O token precisa da permissão de insights: `instagram_manage_insights` (apps com login do Facebook/unificado) ou `instagram_business_manage_insights` (apps com login do Instagram). Coleta de métricas interrompida.';
const MSG_LIMITE = 'AVISO: limite de chamadas do Instagram atingido ao coletar métricas. Coleta interrompida; as demais ficam para a próxima rodada.';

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

const ehPermissao = (e) => [10, 200, 190].includes(e?.codigo) || e?.status === 403;
const ehLimite = (e) => [4, 9, 17].includes(e?.codigo) || e?.status === 429;

export async function executarMetricas({
  redis, env = process.env, agora = new Date(), raiz = RAIZ_PADRAO, instagram, fetchFn = fetch, limite = 20,
} = {}) {
  if (!redis) {
    console.log('Métricas do Instagram: Redis não configurado; nada a coletar.');
    return 0;
  }
  try {
    const index = JSON.parse(await readFile(path.join(raiz, 'index.json'), 'utf8'));
    const posts = (index.posts || []).filter((p) => {
      const t = Date.parse(p.publicadoEm);
      return Number.isFinite(t) && agora.getTime() - t <= JANELA_AUTORAIS_MS;
    });

    const pendentes = [];
    const idsAutomacao = new Set();
    for (const post of posts) {
      for (const formato of Object.keys(FORMATOS)) {
        const marca = lerJson(await redis.get(FORMATOS[formato](post.slug)));
        if (marca?.mediaId) idsAutomacao.add(String(marca.mediaId));
        if (agora.getTime() - Date.parse(post.publicadoEm) > JANELA_MS) continue;
        const publicadoEm = Date.parse(marca?.publicadoEm);
        if (!marca?.mediaId || !Number.isFinite(publicadoEm) || agora.getTime() - publicadoEm < ESPERA_MS) continue;
        if (await redis.get(chaveMetricas(formato, post.slug)) != null) continue;
        pendentes.push({ post, formato, marca });
      }
    }

    let cliente = instagram && typeof instagram !== 'function' ? instagram : null;
    if (!cliente) {
      const unificado = env.INSTAGRAM_MODO !== 'instagram';
      const token = unificado ? env.INSTAGRAM_ACCESS_TOKEN : (await escolherToken(redis, env, agora)).token;
      if (!token) {
        await aviso('AVISO: sem token do Instagram; métricas não coletadas.', env);
        return 0;
      }
      cliente = typeof instagram === 'function'
        ? instagram(token)
        : criarInstagram({ token, userId: env.INSTAGRAM_USER_ID || undefined, versao: env.INSTAGRAM_API_VERSION || undefined, modo: unificado ? 'unificado' : 'instagram', fetchFn });
    }

    let chamadas = 0;
    const coletar = async (mediaId, completas) => {
      chamadas++;
      try {
        return await cliente.insights(mediaId, completas);
      } catch (e) {
        if (!(e instanceof ErroInstagram) || e.codigo !== 100 || chamadas >= limite) throw e;
        chamadas++;
        return cliente.insights(mediaId, SEM_EXTRAS);
      }
    };
    const interromper = async (e) => {
      if (ehPermissao(e)) {
        await aviso(MSG_PERMISSAO, env);
        await reportarErro(e, { origem: 'robo:instagram-metricas' });
      } else if (ehLimite(e)) await aviso(MSG_LIMITE, env);
      else return false;
      return true;
    };

    for (const { post, formato, marca } of pendentes) {
      if (chamadas >= limite) break;
      try {
        const dados = await coletar(marca.mediaId, METRICAS);
        const registro = {
          slug: post.slug,
          formato,
          mediaId: marca.mediaId,
          categoria: post.categoria ?? null,
          publicadoEm: marca.publicadoEm,
          coletadoEm: agora.toISOString(),
          alcance: dados.reach ?? 0,
          curtidas: dados.likes ?? 0,
          comentarios: dados.comments ?? 0,
          salvamentos: dados.saved ?? 0,
          compartilhamentos: dados.shares ?? 0,
          visualizacoes: dados.views ?? null,
          interacoes: dados.total_interactions ?? null,
        };
        await redis.set(chaveMetricas(formato, post.slug), JSON.stringify(registro));
      } catch (e) {
        if (await interromper(e)) return 0;
        await aviso(`AVISO: não foi possível coletar as métricas de ${formato} ${post.slug}: ${e?.message || e}`, env);
      }
    }

    if (chamadas < limite) await coletarAutorais();

    async function coletarAutorais() {
      let midias;
      try {
        midias = await cliente.listarMidias({ desde: new Date(agora.getTime() - JANELA_AUTORAIS_MS) });
      } catch (e) {
        if (!(await interromper(e))) await aviso(`AVISO: não foi possível listar os Reels do Instagram: ${e?.message || e}`, env);
        return;
      }
      const novos = [];
      for (const m of midias) {
        if (chamadas >= limite) break;
        const publicadoEm = Date.parse(m.publicadoEm);
        if (m.produto !== 'REELS' || idsAutomacao.has(String(m.id))) continue;
        if (!Number.isFinite(publicadoEm) || agora.getTime() - publicadoEm < ESPERA_MS) continue;
        if (await redis.get(chaveAutoral(m.id)) != null) continue;
        try {
          const dados = await coletar(m.id, METRICAS_AUTORAIS);
          const registro = {
            slug: m.id,
            formato: 'reel-autoral',
            mediaId: m.id,
            categoria: null,
            publicadoEm: m.publicadoEm,
            coletadoEm: agora.toISOString(),
            alcance: dados.reach ?? 0,
            curtidas: dados.likes ?? 0,
            comentarios: dados.comments ?? 0,
            salvamentos: dados.saved ?? 0,
            compartilhamentos: dados.shares ?? 0,
            visualizacoes: dados.views ?? null,
            interacoes: dados.total_interactions ?? null,
            tempoMedioAssistidoSeg: typeof dados.ig_reels_avg_watch_time === 'number' ? Math.round(dados.ig_reels_avg_watch_time / 100) / 10 : null,
            permalink: m.permalink ?? null,
            legenda: String(m.legenda || '').slice(0, 120),
          };
          await redis.set(chaveAutoral(m.id), JSON.stringify(registro));
          novos.push(String(m.id));
        } catch (e) {
          if (await interromper(e)) break;
          await aviso(`AVISO: não foi possível coletar as métricas do Reel autoral ${m.id}: ${e?.message || e}`, env);
        }
      }
      if (novos.length === 0) return;
      const atuais = lerJson(await redis.get(CHAVE_AUTORAIS));
      const lista = [...novos, ...(Array.isArray(atuais) ? atuais : [])];
      await redis.set(CHAVE_AUTORAIS, JSON.stringify([...new Set(lista)].slice(0, MAX_AUTORAIS)));
    }
  } catch (e) {
    await aviso(`AVISO: coleta de métricas do Instagram falhou: ${e?.message || e}`, env);
    await reportarErro(e, { origem: 'robo:instagram-metricas' });
  }
  return 0;
}

async function main() {
  const { obterRedis } = await import('../../api/_lib/redis.js');
  return executarMetricas({ redis: obterRedis(process.env) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (codigo) => encerrar('instagram-metricas', codigo),
    (e) => {
      console.error('Falha inesperada nas métricas:', e?.message || e);
      return encerrar('instagram-metricas', 0, e);
    },
  );
}
