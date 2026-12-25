// Radar de assunto quente no CMS: lista dos assuntos mais comentados e o kit de produção de Reel.
// Toda falha de Redis na leitura vira aviso; a tela nunca recebe 500 por causa disso.
import { verificarLimite } from '../limite.js';
import { registrar } from './registro.js';
import { urlDoSite } from './agendamentos.js';
import { reportarErro } from '../monitoramento.js';

const REGRAS_KIT = [{ janela: 3600, max: 10 }];
const TIMEOUT_POST_MS = 8000;
const MSG_REDIS = 'Não foi possível ler o radar agora. Tente novamente em instantes.';

const carregarPadrao = async () => ({
  ...(await import('../caderno/radar.js')),
  ...(await import('../caderno/kit.js')),
  ...(await import('../caderno/traducao.js')),
});

const dependencias = (deps) => deps || carregarPadrao();

async function kitExiste(caderno, redis, chave) {
  try {
    return Boolean(await caderno.lerKit(redis, chave));
  } catch {
    return false;
  }
}

async function traducaoExistente(caderno, redis, chave) {
  try {
    return (await caderno.lerTraducao?.(redis, chave)) || null;
  } catch {
    return null;
  }
}

export async function procRadarGet({ redis, agora, caderno: deps }) {
  const iso = new Date(agora).toISOString();
  let radar = { atualizadoEm: null, assuntos: [] };
  const avisos = [];
  try {
    const caderno = await dependencias(deps);
    const lido = await caderno.lerRadar(redis);
    const assuntos = Array.isArray(lido?.assuntos) ? lido.assuntos : [];
    const disponiveis = await Promise.all(assuntos.map((a) => kitExiste(caderno, redis, a.chave)));
    const traducoes = await Promise.all(assuntos.map((a) => traducaoExistente(caderno, redis, a.chave)));
    radar = {
      atualizadoEm: lido?.atualizadoEm ?? null,
      assuntos: assuntos.map((a, i) => ({
        ...a,
        kitDisponivel: disponiveis[i],
        ...(traducoes[i] ? { tituloPt: traducoes[i].titulo, resumoPt: traducoes[i].resumo } : {}),
      })),
    };
  } catch (e) {
    console.error('[cms] radar:', e?.message);
    reportarErro(e, { origem: 'cms:radar' });
    avisos.push(MSG_REDIS);
  }
  return { status: 200, corpo: { agora: iso, radar, avisos } };
}

async function buscarPost(slug, { env, fetch: fetchFn }) {
  if (!slug) return null;
  try {
    const f = fetchFn || fetch;
    const resposta = await f(`${urlDoSite(env)}/caderno/posts/${encodeURIComponent(slug)}.json`, { signal: AbortSignal.timeout(TIMEOUT_POST_MS) });
    return resposta.ok ? await resposta.json() : null;
  } catch {
    return null;
  }
}

export async function procRadarKitGet({ redis, query, caderno: deps }) {
  const chave = typeof query?.chave === 'string' ? query.chave.slice(0, 200) : '';
  if (!chave) return { status: 422, corpo: { erro: 'Informe o assunto do radar.' } };
  const caderno = await dependencias(deps);
  let kit = null;
  try {
    kit = await caderno.lerKit(redis, chave);
  } catch (e) {
    console.error('[cms] radar-kit:', e?.message);
    reportarErro(e, { origem: 'cms:radar-kit' });
  }
  if (!kit) return { status: 404, corpo: { erro: 'Ainda não há kit de Reel para esse assunto.' } };
  return { status: 200, corpo: { kit } };
}

const statusDoErro = (e) => (e?.status >= 500 && e.status < 600 ? e.status : 502);

export async function procRadarKit(ctx) {
  const { redis, corpo, usuario, ipHash, agora, env, caderno: deps } = ctx;
  const chave = typeof corpo?.chave === 'string' ? corpo.chave : '';
  if (!chave) return { status: 422, corpo: { erro: 'Informe o assunto do radar.' } };
  const caderno = await dependencias(deps);

  const radar = await caderno.lerRadar(redis);
  const assunto = (radar?.assuntos || []).find((a) => a.chave === chave);
  if (!assunto) return { status: 404, corpo: { erro: 'Esse assunto não está mais no radar. Atualize a página.' } };

  if (!corpo.regerar) {
    const existente = await caderno.lerKit(redis, chave);
    if (existente) return { status: 200, corpo: { kit: existente, reaproveitado: true } };
  }

  const lim = await verificarLimite(redis, 'cms-kit', usuario.email, REGRAS_KIT, agora);
  if (!lim.ok) {
    return { status: 429, corpo: { erro: 'Muitos kits gerados em pouco tempo. Tente novamente mais tarde.' }, extras: { 'Retry-After': String(lim.retryAfter) } };
  }

  const post = await buscarPost(assunto.slug, ctx);
  let kit;
  try {
    kit = await caderno.gerarKit(assunto, { post, env, orcamentoMs: 50_000 });
  } catch (e) {
    if (e?.mensagem) return { status: statusDoErro(e), corpo: { erro: e.mensagem } };
    throw e;
  }
  await caderno.salvarKit(redis, kit);
  await registrar(redis, { quem: usuario.email, acao: 'radar-kit', detalhe: assunto.titulo, ipHash }, agora);
  return { status: 200, corpo: { kit, reaproveitado: false } };
}
