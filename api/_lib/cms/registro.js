// Registro de atividades (watchdog): quem fez o quê e quando.
import { reportarErro } from '../monitoramento.js';

const CHAVE = 'cms:registro';
const MAX = 1000;

export function lerJson(item) {
  if (item && typeof item === 'object') return item; // Upstash já desserializa JSON
  try {
    return JSON.parse(item);
  } catch {
    return null;
  }
}

export async function registrar(redis, { quem, acao, detalhe = '', ipHash = '' }, agora = Date.now()) {
  try {
    const item = { em: new Date(agora).toISOString(), quem: quem || '', acao, detalhe: String(detalhe || '').slice(0, 300), ipHash };
    await redis.lpush(CHAVE, JSON.stringify(item));
    await redis.ltrim(CHAVE, 0, MAX - 1);
  } catch (e) {
    // O registro nunca deve derrubar a operação principal.
    console.error('[cms] falha ao registrar:', e?.message);
    reportarErro(e, { origem: 'cms:registro' });
  }
}

export async function listarRegistro(redis, limite = 100) {
  const n = Math.min(MAX, Math.max(1, Number.parseInt(limite, 10) || 100));
  const itens = await redis.lrange(CHAVE, 0, n - 1);
  return (itens || [])
    .map(lerJson)
    .filter(Boolean)
    .map(({ em, quem, acao, detalhe }) => ({ em, quem, acao, detalhe }));
}
