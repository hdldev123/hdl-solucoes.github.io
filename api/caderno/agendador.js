// Agendador do Caderno HDL (Vercel Schedules → GitHub Actions).
//
// O cron nativo do GitHub Actions não é confiável (pode atrasar ou descartar execuções, e em
// 25-26/11/2026 não disparou nenhuma). Por isso o relógio fica na Vercel: os "schedules" do
// vercel.json invocam esta função privada (trigger schedule/v1beta, sem URL pública), e ela
// dispara o workflow correspondente via API (workflow_dispatch).
//
// Variáveis de ambiente (Vercel):
//   GITHUB_DISPATCH_TOKEN  token fine-grained com "Actions: Read and write" neste repositório
//   GITHUB_REPO            opcional, padrão hdldev123/hdl-solucoes.github.io
import { handleSchedule } from '@vercel/schedules';
import { obterRedis } from '../_lib/redis.js';
import {
  lerConfig, dentroDaJanela, modoAntigo, formatoDoHorario, horaBrt,
} from '../_lib/caderno/agenda.js';
import { datasPendentes } from '../_lib/caderno/datas.js';
import { reportarErro } from '../_lib/monitoramento.js';

const REPO_PADRAO = 'hdldev123/hdl-solucoes.github.io';
const TIMEOUT_MS = 15000;
// Depois de uma indisponibilidade a Vercel entrega todas as ocorrências pendentes; uma rodada
// com mais de 2h de atraso já foi substituída pela seguinte e é descartada.
export const ATRASO_MAX_MS = 2 * 3600 * 1000;

// O Instagram usa horários fixos: uma entrega com mais de 50 min de atraso cairia no horário errado.
export const ATRASO_MAX_INSTAGRAM_MS = 50 * 60 * 1000;

// Nome do schedule no vercel.json → workflow a disparar.
export const AGENDAMENTOS = {
  'caderno-coleta': { workflow: 'caderno-hdl.yml', inputs: { agendado: 'true' } },
  'caderno-newsletter': { workflow: 'caderno-newsletter.yml', inputs: {} },
  'caderno-instagram': { workflow: 'caderno-instagram.yml', inputs: {} },
  'instagram-datas': { workflow: 'caderno-instagram.yml', inputs: { formato: 'data', agendado: 'true' } },
};

export async function dispararWorkflow(nome, { env = process.env, fetchFn = fetch, inputs = {} } = {}) {
  const alvo = AGENDAMENTOS[nome];
  if (!alvo) throw new Error(`Agendamento desconhecido: ${nome}`);
  const token = env.GITHUB_DISPATCH_TOKEN;
  if (!token) throw new Error('GITHUB_DISPATCH_TOKEN ausente: configure o token na Vercel.');
  const repo = env.GITHUB_REPO || REPO_PADRAO;

  const resp = await fetchFn(`https://api.github.com/repos/${repo}/actions/workflows/${alvo.workflow}/dispatches`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'caderno-hdl-agendador',
    },
    body: JSON.stringify({ ref: 'main', inputs: { ...alvo.inputs, ...inputs } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!resp.ok) {
    const detalhe = await resp.text().catch(() => '');
    throw new Error(`GitHub respondeu ${resp.status} ao disparar ${alvo.workflow}: ${detalhe.slice(0, 300)}`);
  }
  return { workflow: alvo.workflow };
}

const avisarAtraso = (nome) => reportarErro('A Vercel entregou o horário com atraso demais e a rodada foi pulada.', { origem: `agendador:${nome}`, nivel: 'warning' });

export async function executarAgendamento(metadata, {
  env = process.env, fetchFn = fetch, agora = new Date(), redis,
} = {}) {
  const atraso = agora.getTime() - new Date(metadata.scheduledAt).getTime();
  if (Number.isFinite(atraso) && atraso > ATRASO_MAX_MS) {
    console.warn(`[agendador] ${metadata.name} (${metadata.executionId}) descartado: ${Math.round(atraso / 60000)} min de atraso.`);
    await avisarAtraso(metadata.name);
    return { disparado: false };
  }
  if (metadata.name === 'caderno-coleta') {
    // Ativa/desativa e janela de horário vêm do CMS (o intervalo é conferido pela própria coleta).
    const config = await lerConfig(redis === undefined ? obterRedis(env) : redis);
    let motivo = '';
    if (!config.coleta.ativa) motivo = 'coleta desativada no CMS (Agendamentos)';
    else if (!dentroDaJanela(agora, config.coleta)) {
      motivo = `fora da janela de horário (${config.coleta.horaInicio}h-${config.coleta.horaFim}h de Brasília)`;
    }
    if (motivo) {
      console.log(`[agendador] ${metadata.name} (${metadata.executionId}) não disparado: ${motivo}.`);
      return { disparado: false, motivo };
    }
  }
  if (metadata.name === 'instagram-datas') {
    // De hora em hora: se o story da data falhar, a hora seguinte do mesmo dia tenta de novo.
    const banco = redis === undefined ? obterRedis(env) : redis;
    let motivo = '';
    if (!(await lerConfig(banco)).instagram.ativo) motivo = 'postagem no Instagram desativada no CMS (Agendamentos)';
    else if (!(await datasPendentes(banco, agora)).length) motivo = 'nenhuma data comemorativa para agora';
    if (motivo) {
      console.log(`[agendador] ${metadata.name} (${metadata.executionId}) não disparado: ${motivo}.`);
      return { disparado: false, motivo };
    }
  }
  let inputs;
  if (metadata.name === 'caderno-instagram') {
    if (Number.isFinite(atraso) && atraso > ATRASO_MAX_INSTAGRAM_MS) {
      const motivo = `entrega com ${Math.round(atraso / 60000)} min de atraso (limite do Instagram: ${ATRASO_MAX_INSTAGRAM_MS / 60000} min)`;
      console.warn(`[agendador] ${metadata.name} (${metadata.executionId}) descartado: ${motivo}.`);
      await avisarAtraso(metadata.name);
      return { disparado: false, motivo };
    }
    const config = await lerConfig(redis === undefined ? obterRedis(env) : redis);
    const quando = Number.isFinite(Date.parse(metadata.scheduledAt)) ? new Date(metadata.scheduledAt) : agora;
    const formato = formatoDoHorario(config, quando);
    let motivo = '';
    if (!config.instagram.ativo) motivo = 'postagem no Instagram desativada no CMS (Agendamentos)';
    else if (modoAntigo(config)) motivo = 'sem horários fixos (modo antigo: o Instagram sai depois de cada coleta)';
    else if (!formato) motivo = `nenhum horário fixo às ${horaBrt(quando)}h de Brasília`;
    if (motivo) {
      console.log(`[agendador] ${metadata.name} (${metadata.executionId}) não disparado: ${motivo}.`);
      return { disparado: false, motivo };
    }
    inputs = { formato, agendado: 'true' };
  }
  const { workflow } = await dispararWorkflow(metadata.name, { env, fetchFn, inputs });
  console.log(`[agendador] ${metadata.name} (${metadata.executionId}) → ${workflow} disparado.`);
  return { disparado: true, workflow };
}

export const POST = handleSchedule(async (metadata) => {
  try {
    await executarAgendamento(metadata);
  } catch (e) {
    await reportarErro(e, { origem: `agendador:${metadata.name}` });
    throw e;
  }
});
