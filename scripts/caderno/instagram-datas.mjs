// Publica no Instagram o story das datas comemorativas de hoje (CMS > Datas comemorativas).
// Roda no GitHub Actions (caderno-instagram.yml com formato=data), disparado de hora em hora pelo
// agendador da Vercel enquanto houver data ligada, na hora e ainda sem story.
// Uso: node scripts/caderno/instagram-datas.mjs [--dry-run]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  abrirSessao, aviso, normalizarSite, tratarErroPublicacao,
} from './instagram.mjs';
import { lerConfig } from '../../api/_lib/caderno/agenda.js';
import { chaveDataPublicada, datasPendentes } from '../../api/_lib/caderno/datas.js';
import { hojeBrt } from '../../src/cms/datas.js';
import { acompanharLog, encerrar } from './encerrar.mjs';

const TRAVA_SEGUNDOS = 900;
const TRAVA_INCERTA_SEGUNDOS = 24 * 3600;
const SAIDA_DRY_RUN = 'instagram-preview';
const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function arteNoAr(url, fetchFn) {
  try {
    const r = await fetchFn(url, { signal: AbortSignal.timeout(30000) });
    r.body?.cancel?.().catch?.(() => {});
    return r.status === 200 && (r.headers?.get?.('content-type') || '').includes('image/jpeg');
  } catch {
    return false;
  }
}

/** Publica o story de uma data. Devolve o código de saída (1 = falhou; a próxima hora tenta de novo). */
async function publicarData(ctx, ig, item) {
  const {
    redis, env, agora, site, fetchFn, esperar,
  } = ctx;
  const marca = chaveDataPublicada(item.id, hojeBrt(agora).slice(0, 4));
  const trava = `${marca}:trava`;
  if (!(await redis.set(trava, agora.toISOString(), { nx: true, ex: TRAVA_SEGUNDOS }))) {
    await aviso(`Instagram: "${item.nome}" está sendo publicada por outra execução, ou a última tentativa ficou sem resposta. Confira no app.`, env);
    return 0;
  }
  let enviando = false; // o pedido de publicação saiu daqui
  let publicado = false;
  let incerto = false;
  try {
    // O horário na URL evita que o CDN devolva a arte de antes da última edição no CMS.
    const arte = `${site}/api/caderno/ig/${item.id}.data.jpg?v=${agora.getTime()}`;
    if (!(await arteNoAr(arte, fetchFn))) {
      console.error(`ERRO: a arte de "${item.nome}" não está acessível (${arte}).`);
      return 1;
    }
    const mediaId = await ig.executar(async (cliente) => {
      enviando = false;
      const container = await cliente.criarStory(arte);
      await cliente.aguardarContainer(container, { esperar });
      await redis.set(trava, 'publicando', { ex: TRAVA_INCERTA_SEGUNDOS });
      enviando = true;
      return cliente.publicar(container);
    });
    publicado = true;
    await redis.set(marca, JSON.stringify({ mediaId, publicadoEm: new Date(agora).toISOString() }));
    await aviso(`Instagram: story de "${item.nome}" publicado. mediaId: ${mediaId}`, env);
    return 0;
  } catch (e) {
    if (publicado) {
      console.error(`ERRO: o story de "${item.nome}" saiu, mas a marca não foi gravada (${e?.message || e}). A trava segura novas tentativas por 24h.`);
      return 1;
    }
    // Sem resposta da Meta (rede ou erro do servidor dela), o story pode ter saído: não repete sozinho.
    incerto = enviando && !(e?.status >= 400 && e.status < 500);
    const codigo = await tratarErroPublicacao(e, env);
    // Por último: o alerta do monitoramento usa a última linha de erro, e esta diz o que fazer.
    if (incerto) console.error(`ERRO: a Meta não confirmou o story de "${item.nome}". Confira no app; para tentar de novo, apague a chave ${trava} no Redis.`);
    return codigo;
  } finally {
    if (!publicado && !incerto) await redis.del(trava).catch(() => {}); // senão, expira sozinha
  }
}

export async function executarDatas({
  instagram, redis, env = process.env, agora = new Date(), fetchFn = fetch, esperar = dormir, dryRun = false,
} = {}) {
  if (!redis) {
    console.error('ERRO: Redis (UPSTASH_REDIS_REST_URL/TOKEN) não configurado. Nada será publicado.');
    return 1;
  }
  const pendentes = await datasPendentes(redis, agora);
  if (!pendentes.length) {
    await aviso('Instagram: nenhuma data comemorativa para agora. Nada a fazer.', env);
    return 0;
  }
  const nomes = pendentes.map((i) => `- ${i.nome}`).join('\n');
  if (dryRun) {
    const { renderizarStoryData } = await import('../../api/_lib/instagram-datas.js');
    await mkdir(SAIDA_DRY_RUN, { recursive: true });
    for (const i of pendentes) await writeFile(path.join(SAIDA_DRY_RUN, `${i.id}.jpg`), await renderizarStoryData(i));
    await aviso(`Instagram (dry-run): datas que sairiam agora, com a arte em ${SAIDA_DRY_RUN}:\n${nomes}`, env);
    return 0;
  }
  if (env.INSTAGRAM_ATIVO !== 'true' || env.INSTAGRAM_STORIES === 'false') {
    await aviso(`Instagram desligado nas variáveis do GitHub (INSTAGRAM_ATIVO ou INSTAGRAM_STORIES). Datas que sairiam agora:\n${nomes}`, env);
    return 0;
  }
  if (!(await lerConfig(redis)).instagram.ativo) {
    await aviso('Instagram: postagem desativada no CMS (Agendamentos). Nada publicado nesta rodada.', env);
    return 0;
  }
  const ctx = {
    instagram, redis, env, agora, fetchFn, esperar, site: normalizarSite(env),
  };
  const ig = await abrirSessao(ctx);
  if (!ig) return 1;
  let codigo = 0;
  for (const item of pendentes) codigo = Math.max(codigo, await publicarData(ctx, ig, item));
  return codigo;
}

async function main() {
  const { obterRedis } = await import('../../api/_lib/redis.js');
  return executarDatas({ redis: obterRedis(process.env), dryRun: process.argv.includes('--dry-run') });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  acompanharLog();
  main().then(
    (codigo) => encerrar('instagram-datas', codigo),
    (e) => {
      console.error('Falha inesperada:', e?.message || e);
      return encerrar('instagram-datas', 1, e);
    },
  );
}
