#!/usr/bin/env node
// Orquestrador do Caderno HDL: busca fontes, agrupa, redige com IA, valida e publica.
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FONTES } from './fontes.mjs';
import { buscarFonte } from './rss.mjs';
import { agrupar, chaveDoCluster, entidadesDoTitulo, dentroDaJanela, ehOferta, jaPublicado } from './agrupar.mjs';
import { extrairCluster } from './extrair.mjs';
import { candidatosDasFontes, resolverImagem } from './imagem.mjs';
import { ErroRodada, modeloPadrao, redigir, validarConfig } from './redigir.mjs';
import { validar, MOTIVO_SEM_ACENTO } from './validar.mjs';
import { repararMojibakeProfundo } from './texto.mjs';
import { lerIndex, proximaAtualizacao, publicarPost, escreverJsonAtomico, resumoAgenda, INTERVALO_MIN_MS } from './publicar.mjs';
import { obterRedis } from '../../api/_lib/redis.js';
import { lerConfig, normalizarConfig, podeColetar } from '../../api/_lib/caderno/agenda.js';
import { montarRadar, gravarRadar } from '../../api/_lib/caderno/radar.js';
import { avisarAssuntosQuentes } from './radar-aviso.mjs';
import { encerrar } from './encerrar.mjs';
import { reportarErro } from '../../api/_lib/monitoramento.js';

export { INTERVALO_MIN_MS };

const MAX_CHAMADAS_IA = 3;
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno');

export function lerArgs(argv, env = process.env) {
  const args = { dryRun: false, max: Number(env.CADERNO_MAX_POR_RODADA) || 1, janelaHoras: 30 };
  for (const a of argv) {
    if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--max=')) args.max = Math.max(1, parseInt(a.slice(6), 10) || args.max);
    else if (a.startsWith('--janela-horas=')) args.janelaHoras = Math.max(1, parseInt(a.slice(15), 10) || args.janelaHoras);
  }
  return args;
}

/**
 * "Agendada" = cron do próprio GitHub (schedule) OU disparo do agendador da Vercel
 * (workflow_dispatch com CADERNO_AGENDADO=true).
 */
export function execucaoAgendada(env = process.env) {
  return env.GITHUB_EVENT_NAME === 'schedule' || env.CADERNO_AGENDADO === 'true';
}

/**
 * Portão de ritmo: em execução agendada, pula a rodada se a coleta está desativada no CMS, fora da
 * janela de horário ou se a última notícia é recente demais (agenda do CMS; sem config, o padrão).
 * `CADERNO_INTERVALO_MIN_HORAS` sobrescreve o intervalo. Execuções manuais ignoram o portão.
 * @returns { pular, mensagem }
 */
export function portaoDeRitmo(posts, { env = process.env, agora = new Date(), config } = {}) {
  if (!execucaoAgendada(env)) return { pular: false, mensagem: '' };
  let cfg = config ?? normalizarConfig(null);
  const horas = Number(env.CADERNO_INTERVALO_MIN_HORAS);
  if (Number.isFinite(horas) && horas > 0) cfg = { ...cfg, coleta: { ...cfg.coleta, intervaloHoras: horas } };
  const { pode, motivo } = podeColetar(cfg, { agora, ultimaPublicacao: posts?.[0]?.publicadoEm });
  if (pode) return { pular: false, mensagem: '' };
  return { pular: true, mensagem: `Rodada pulada: ${motivo}` };
}

/** Máximo de notícias da rodada: agendada usa o CMS; manual usa o `--max` dos argumentos. */
export function maximoDaRodada(args, config, env = process.env) {
  return execucaoAgendada(env) ? (config ?? normalizarConfig(null)).coleta.maxPorRodada : args.max;
}

// Lê a agenda do CMS (Redis). Sem Redis ou com erro, vale o padrão.
async function carregarAgenda(env = process.env) {
  const redis = obterRedis(env);
  const config = await lerConfig(redis);
  if (!redis) console.log('Agenda: padrão (Redis não configurado).');
  else if (config.meta) console.log(`Agenda: CMS (atualizada por ${config.meta.atualizadoPor || 'desconhecido'} em ${config.meta.atualizadoEm || 'data desconhecida'}).`);
  else console.log('Agenda: padrão.');
  return config;
}

// Rodada pulada: mantém `proximaAtualizacao` e o resumo da agenda do site em dia com o CMS.
async function atualizarProximaNoIndice(index, config, agora) {
  const prox = proximaAtualizacao(agora, index.posts[0]?.publicadoEm, config);
  const agenda = resumoAgenda(config);
  if ((index.proximaAtualizacao ?? null) === prox && JSON.stringify(index.agenda ?? null) === JSON.stringify(agenda)) return;
  index.proximaAtualizacao = prox;
  index.agenda = agenda;
  await escreverJsonAtomico(path.join(RAIZ, 'index.json'), index);
  console.log(`Próxima atualização no índice: ${prox}`);
}

function resumoDaRodada(linhas) {
  const arq = process.env.GITHUB_STEP_SUMMARY;
  if (!arq) return;
  const md = ['## Caderno HDL', '', '| Título | Categoria | Fontes |', '| --- | --- | --- |']
    .concat(linhas.length ? linhas.map((l) => `| ${l.titulo.replace(/\|/g, '/')} | ${l.categoria} | ${l.fontes} |`) : ['| (nenhuma notícia publicada nesta rodada) | | |'])
    .join('\n');
  try {
    appendFileSync(arq, md + '\n');
  } catch (e) {
    console.warn(`Não foi possível escrever o resumo do job: ${e.message}`);
  }
}

export async function coletarFontes() {
  const resultados = await Promise.allSettled(FONTES.map((f) => buscarFonte(f)));
  const itens = [];
  for (const r of resultados) {
    if (r.status !== 'fulfilled') continue;
    const { fonte, itens: its, erro } = r.value;
    if (erro) console.warn(`  [falha] ${fonte.nome}: ${erro}`);
    else console.log(`  [ok] ${fonte.nome}: ${its.length} itens`);
    itens.push(...its);
  }
  return itens;
}

/**
 * Atualiza o radar (grava no Redis e avisa por e-mail os assuntos quentes). Roda a cada rodada,
 * mesmo com o portão de ritmo bloqueando a publicação. Qualquer falha só vira AVISO.
 */
export async function atualizarRadar({ clusters, index, config, redis, env = process.env, agora = new Date(), deps = {} } = {}) {
  try {
    const radar = montarRadar(clusters, index?.posts || [], agora);
    const resumo = radar.assuntos.reduce((acc, a) => ({ ...acc, [a.nivel]: (acc[a.nivel] || 0) + 1 }), {});
    console.log(`Radar: ${radar.assuntos.length} assunto(s) ${JSON.stringify(resumo)}.`);
    if (!redis) {
      console.log('Radar: Redis não configurado; sem gravação nem avisos.');
      return radar;
    }
    await (deps.gravarRadar || gravarRadar)(redis, radar, agora);
    const r = await (deps.avisarAssuntosQuentes || avisarAssuntosQuentes)({ redis, radar, config, env, agora });
    if (r?.enviados) console.log(`Radar: ${r.enviados} aviso(s) enviado(s).`);
    return radar;
  } catch (e) {
    console.warn(`AVISO: radar não atualizado: ${e?.message || e}`);
    return null;
  }
}

async function main() {
  const args = lerArgs(process.argv.slice(2));
  const temChave = !!process.env.GEMINI_API_KEY;
  const semChave = !args.dryRun && !temChave;

  const config = await carregarAgenda();
  const maxRodada = maximoDaRodada(args, config);
  const index = await lerIndex(RAIZ);

  console.log(`Buscando ${FONTES.length} fontes...`);
  const todos = await coletarFontes();
  const recentes = dentroDaJanela(todos, args.janelaHoras).filter((it) => !ehOferta(it.titulo));
  console.log(`${todos.length} itens coletados, ${recentes.length} dentro da janela de ${args.janelaHoras}h.`);

  const clusters = agrupar(recentes);
  const candidatos = clusters.filter((c) => !jaPublicado(c, index.posts));
  console.log(`${clusters.length} clusters, ${candidatos.length} ainda não publicados.`);

  if (!args.dryRun) {
    let redis = null;
    try {
      redis = obterRedis();
    } catch (e) {
      console.warn(`AVISO: Redis indisponível para o radar: ${e?.message || e}`);
    }
    await atualizarRadar({ clusters, index, config, redis });
  }

  if (semChave) {
    console.warn('AVISO: GEMINI_API_KEY não definida. Nada será publicado nesta rodada (use --dry-run para só listar os clusters).');
    await reportarErro('GEMINI_API_KEY não definida: o Caderno não publica.', { origem: 'robo:caderno-coleta' });
    resumoDaRodada([]);
    return 0;
  }

  const portao = portaoDeRitmo(index.posts, { config });
  if (portao.pular) {
    console.log(portao.mensagem);
    try {
      await atualizarProximaNoIndice(index, config, new Date());
    } catch (e) {
      console.warn(`Não foi possível atualizar a próxima atualização no índice: ${e.message}`);
    }
    const arq = process.env.GITHUB_STEP_SUMMARY;
    if (arq) {
      try {
        appendFileSync(arq, `## Caderno HDL\n\n${portao.mensagem}\n`);
      } catch (e) {
        console.warn(`Não foi possível escrever o resumo do job: ${e.message}`);
      }
    }
    return 0;
  }
  if (args.dryRun) {
    console.log('\nRanking de clusters (dry-run):');
    candidatos.slice(0, 15).forEach((c, i) => {
      const fontes = [...new Set(c.itens.map((it) => it.fonteNome))].join(', ');
      console.log(`${String(i + 1).padStart(2)}. [${c.score.toFixed(2)}] (${c.nFontes} fonte(s)) ${c.titulo}\n      ${fontes}`);
    });
    console.log(`\nPróxima atualização prevista: ${proximaAtualizacao(new Date(), index.posts[0]?.publicadoEm, config)}`);
    return 0;
  }

  const publicados = [];
  // No máximo 3 chamadas de IA por rodada, para não queimar a cota diária gratuita.
  const maxTentativas = Math.min(maxRodada * 3, MAX_CHAMADAS_IA);
  let tentativas = 0;
  let posts = index.posts;
  const estado = { modelo: modeloPadrao() };

  try {
    validarConfig();
    for (const cluster of candidatos) {
      if (publicados.length >= maxRodada || tentativas >= maxTentativas) break;
      if (jaPublicado(cluster, posts)) continue; // pode ter se tornado duplicado durante a rodada
      tentativas++;
      console.log(`\n[${tentativas}/${maxTentativas}] Cluster: ${cluster.titulo} (score ${cluster.score})`);

      const fontes = await extrairCluster(cluster, { max: 3 });
      if (!fontes.length) {
        console.warn('  Sem texto utilizável nas fontes; pulando.');
        continue;
      }
      let r;
      let v;
      let reforco = false;
      let abortar = false;
      while (true) {
        r = await redigir(fontes, { estado, reforco });
        if (!r.ok) {
          console.warn(`  Falha na redação: ${r.motivo}`);
          abortar = true;
          break;
        }
        if (r.dados.pular === true) {
          console.log(`  IA pediu para pular: ${r.dados.motivoPular || '(sem motivo)'}`);
          abortar = true;
          break;
        }
        r.dados = repararMojibakeProfundo(r.dados);
        v = validar(r.dados, fontes.map((f) => f.texto));
        if (v.ok) break;
        console.warn(`  Validação reprovou: ${v.erros.join('; ')}`);
        // Uma nova tentativa no mesmo assunto, informando à IA o que reprovou, se ainda houver chamadas de IA.
        if (!reforco && tentativas < maxTentativas) {
          tentativas++;
          reforco = v.erros;
          const foco = v.erros.every((e) => e === MOTIVO_SEM_ACENTO) ? 'reforçando a acentuação' : 'corrigindo o que reprovou';
          console.log(`  [${tentativas}/${maxTentativas}] Nova tentativa no mesmo assunto, ${foco}.`);
          continue;
        }
        abortar = true;
        break;
      }
      if (abortar) continue;
      let usadas = Array.isArray(r.dados.fontesUsadas) ? [...new Set(r.dados.fontesUsadas)].filter((i) => Number.isInteger(i) && i >= 0 && i < fontes.length) : [];
      if (!usadas.length) usadas = fontes.map((_, i) => i);
      const itensUsados = usadas.map((i) => fontes[i].item);

      // Foto da matéria-fonte → imagem livre do assunto (Wikipedia) → reserva da editoria.
      let imagem = null;
      try {
        imagem = await resolverImagem({ candidatos: candidatosDasFontes(usadas.map((i) => fontes[i])), post: v.post });
      } catch {
        imagem = null;
      }
      if (imagem) {
        const origem = imagem.reserva ? 'reserva da editoria' : imagem.assunto ? `assunto "${imagem.assunto}"` : 'matéria-fonte';
        console.log(`  Imagem (${origem}): ${imagem.fonte} ${imagem.largura}x${imagem.altura}`);
      } else {
        console.log('  Sem imagem utilizável.');
      }

      const res = await publicarPost(RAIZ, {
        conteudo: v.post,
        fontes: itensUsados,
        modelo: r.modelo,
        destaque: cluster.score,
        chave: chaveDoCluster(cluster),
        entidades: [...new Set([...(cluster.entidades || []), ...entidadesDoTitulo(v.post.titulo)])],
        urls: cluster.urls,
        imagem,
        config,
      });
      posts = res.indice.posts;
      publicados.push({ titulo: v.post.titulo, categoria: v.post.categoria, fontes: [...new Set(itensUsados.map((i) => i.fonteNome))].join(', ') });
      console.log(`  Publicado: ${res.slug}`);
    }
  } catch (e) {
    if (e instanceof ErroRodada) {
      console.error(`ERRO: ${e.message}`);
      resumoDaRodada(publicados);
      return e.fatal ? 1 : 0;
    }
    throw e;
  }

  console.log(`\nRodada concluída: ${publicados.length} notícia(s) publicada(s) em ${tentativas} tentativa(s).`);
  resumoDaRodada(publicados);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (codigo) => encerrar('caderno-coleta', codigo),
    (e) => {
      console.error('Falha inesperada:', e);
      return encerrar('caderno-coleta', 1, e);
    },
  );
}
