// Avisa o Sentry sobre falhas da API e dos robôs do Caderno. Sem SENTRY_DSN, não faz nada.
// O SDK só é carregado quando há erro, então não pesa na partida das funções. Ver src/monitoramento/README.md.
import { waitUntil } from '@vercel/functions';
import { SEM_COLETA, limparEvento } from '../../src/monitoramento/limpar.js';

const JANELA_REPETIDO_MS = 10 * 60 * 1000;
const MAX_VISTOS = 200;
const ESPERA_ENVIO_MS = 2000;
const vistos = new Map();
let cliente;

/** Só para os testes. */
export function _reiniciar() {
  vistos.clear();
  cliente = undefined;
}

// Uma falha geral (Redis fora, chave ausente) se repete a cada requisição: um aviso a cada 10 min
// por instância basta e não gasta a cota.
function repetido(chave, agora) {
  if (agora - (vistos.get(chave) ?? -Infinity) < JANELA_REPETIDO_MS) return true;
  if (vistos.size >= MAX_VISTOS) vistos.clear();
  vistos.set(chave, agora);
  return false;
}

// Mantém tipo e pilha, sem a mensagem nem a causa.
function omitirMensagem(erro) {
  const seguro = new Error('mensagem omitida (pode ter dado pessoal)');
  seguro.name = erro.name;
  const quadros = String(erro.stack || '').split('\n').filter((l) => /^\s+at /.test(l));
  seguro.stack = [`${seguro.name}: ${seguro.message}`, ...quadros].join('\n');
  return seguro;
}

function ambiente(env) {
  if (env.VERCEL_ENV) return env.VERCEL_ENV;
  if (!env.GITHUB_ACTIONS) return 'local';
  return env.DRY_RUN === 'true' ? 'ensaio' : 'production';
}

async function enviar(erro, etiquetas, { env, transporte }) {
  const { NodeClient, Scope, defaultStackParser, linkedErrorsIntegration, makeNodeTransport } = await import('@sentry/node');
  if (!cliente) {
    cliente = new NodeClient({
      dsn: env.SENTRY_DSN,
      environment: ambiente(env),
      release: env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA || undefined,
      transport: transporte || makeNodeTransport,
      stackParser: defaultStackParser,
      integrations: [linkedErrorsIntegration()],
      dataCollection: SEM_COLETA,
      sendClientReports: false,
      beforeSend: limparEvento,
    });
    cliente.init();
  }
  const escopo = new Scope();
  escopo.setClient(cliente);
  escopo.setTags(etiquetas);
  escopo.captureException(erro);
  return cliente.flush(ESPERA_ENVIO_MS);
}

/**
 * Pode ser chamada sem await: na Vercel, o envio continua depois da resposta. Nunca lança.
 * @param {unknown} motivo
 * @param {{ origem: string, execucao?: string, sigiloso?: boolean }} opcoes
 *   origem: onde falhou (ex.: 'cms'); execucao: link do log; sigiloso: não envia a mensagem do erro.
 * @param {{ env?: Record<string, string | undefined>, agora?: number, transporte?: any }} [deps] só para os testes
 * @returns {Promise<boolean>} se o aviso foi entregue
 */
export function reportarErro(motivo, { origem, execucao, sigiloso = false }, { env = process.env, agora = Date.now(), transporte } = {}) {
  if (!env.SENTRY_DSN) return Promise.resolve(false);
  const erro = motivo instanceof Error ? motivo : new Error(String(motivo));
  if (repetido(`${origem}|${erro.name}|${erro.message}`, agora)) return Promise.resolve(false);

  const etiquetas = { parte: origem.startsWith('robo:') ? 'robos' : 'api', origem };
  for (const campo of ['status', 'code', 'codigo']) {
    if (['string', 'number'].includes(typeof erro[campo])) etiquetas[campo] = erro[campo];
  }
  if (execucao) etiquetas.execucao = execucao;

  const envio = enviar(sigiloso ? omitirMensagem(erro) : erro, etiquetas, { env, transporte }).catch((e) => {
    console.warn('[monitoramento] aviso não enviado:', e?.message);
    return false;
  });
  waitUntil(envio);
  return envio;
}
