// Cloudflare Turnstile no primeiro voto de cada sessão (docs/jogos/PLANO.md D7 e D21).
// Sem TURNSTILE_SECRET_KEY: em produção e em prévia recusa; só a máquina do dev usa a chave pública de teste
// do Cloudflare, que sempre aprova.
import { emMaquinaLocal } from './sessao.js';
import { reportarErro } from '../monitoramento.js';

export const SEGREDO_TESTE = '1x0000000000000000000000000000000AA';
const URL_VERIFICACAO = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 5000;

export function segredoTurnstile(env = process.env) {
  if (env.TURNSTILE_SECRET_KEY) return env.TURNSTILE_SECRET_KEY;
  return emMaquinaLocal(env) ? SEGREDO_TESTE : null;
}

/**
 * Confere o token no Cloudflare. Não envia o IP (minimização); com a chave real, exige que o widget
 * tenha sido resolvido no mesmo host que recebeu o voto.
 * @param {unknown} token
 * @param {{ env?: Record<string, string | undefined>, fetchFn?: typeof fetch, host?: string }} [opcoes]
 * @returns {Promise<{ ok: true } | { ok: false, motivo: 'nao_configurado' | 'sem_token' | 'recusado' | 'falha' }>}
 */
export async function verificarTurnstile(token, { env = process.env, fetchFn = fetch, host = '' } = {}) {
  const segredo = segredoTurnstile(env);
  if (!segredo) {
    console.error('[jogos] TURNSTILE_SECRET_KEY ausente: votos recusados.');
    reportarErro('TURNSTILE_SECRET_KEY ausente: votos recusados.', { origem: 'jogos:config' });
    return { ok: false, motivo: 'nao_configurado' };
  }
  if (typeof token !== 'string' || token.length < 1 || token.length > 2048) return { ok: false, motivo: 'sem_token' };
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), TIMEOUT_MS);
  try {
    const corpo = new URLSearchParams({ secret: segredo, response: token });
    const resposta = await fetchFn(URL_VERIFICACAO, { method: 'POST', body: corpo, signal: controlador.signal });
    const dados = await resposta.json();
    if (dados?.success !== true) return { ok: false, motivo: 'recusado' };
    const hostDoVoto = String(host).split(':')[0].toLowerCase();
    if (segredo !== SEGREDO_TESTE && hostDoVoto && typeof dados.hostname === 'string' && dados.hostname.toLowerCase() !== hostDoVoto) {
      return { ok: false, motivo: 'recusado' };
    }
    return { ok: true };
  } catch (e) {
    const motivo = e?.name === 'AbortError' ? 'tempo esgotado' : 'falha de rede';
    reportarErro(`O Cloudflare Turnstile não respondeu: ${motivo}.`, { origem: 'jogos:turnstile', nivel: 'warning' });
    return { ok: false, motivo: 'falha' };
  } finally {
    clearTimeout(timer);
  }
}
