// Rotas do Disco de Ouro (docs/jogos/PLANO.md §5, C2 e C3).
// Cada processar(ctx) devolve { status, corpo?, headers? }. ctx vem de rotas.js.
import {
  MIN_PARTICIPANTES, RE_UUID, anoValido, anosDoCatalogo, percentual,
} from '../../../src/jogos/disco-de-ouro/contrato.js';
import { VALIDADE_SEGUNDOS, cookieDaSessao, novaSessao } from './sessao.js';
import { verificarTurnstile } from './turnstile.js';

// 30 s de cache + 30 s servindo a versão anterior enquanto atualiza: no máximo 60 s de atraso (PLANO §8).
const CACHE_PUBLICO = { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=30' };
const TOP = 7;
const RESTO = 3;
const LIMITES_RANKING = [10, 50, 100];

// Um voto por sessão por ano, sem corrida: troca o voto anterior e devolve as contagens do ano.
// KEYS: escolhas da sessão, contadores, hash da sessão.
// ARGV: ano, musicaId, validade, marcarVerificada ('1' ou '0'), criadaEm, ids das opções do ano.
export const SCRIPT_VOTAR = `
if ARGV[4] == '1' then redis.call('HSET', KEYS[3], 'verificado', '1', 'criadaEm', ARGV[5]) end
local anterior = redis.call('HGET', KEYS[1], ARGV[1])
if anterior ~= ARGV[2] then
  if anterior then redis.call('HINCRBY', KEYS[2], ARGV[1] .. ':' .. anterior, -1) end
  redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
  redis.call('HINCRBY', KEYS[2], ARGV[1] .. ':' .. ARGV[2], 1)
end
redis.call('EXPIRE', KEYS[1], ARGV[3])
redis.call('EXPIRE', KEYS[3], ARGV[3])
local campos = {}
for i = 6, #ARGV do campos[#campos + 1] = ARGV[1] .. ':' .. ARGV[i] end
return redis.call('HMGET', KEYS[2], unpack(campos))
`.trim();

// Retira o voto do ano. KEYS: escolhas da sessão, contadores. ARGV: ano. Devolve 1 se havia voto.
export const SCRIPT_RETIRAR = `
local anterior = redis.call('HGET', KEYS[1], ARGV[1])
if not anterior then return 0 end
redis.call('HDEL', KEYS[1], ARGV[1])
redis.call('HINCRBY', KEYS[2], ARGV[1] .. ':' .. anterior, -1)
return 1
`.trim();

// Uma campeã por sessão (decisão do dev, 2026-12-03): a do último mata-mata concluído.
// KEYS: campeã da sessão, vitórias (zset), total de sessões com campeã, escolhas da sessão.
// ARGV: campeaoId, ano da campeã, validade, participantes.
// Devolve -2 (participantes > votos da sessão), -1 (campeã não é voto da sessão), 0 (já era a campeã) ou 1.
export const SCRIPT_CAMPEA = `
if tonumber(ARGV[4]) > redis.call('HLEN', KEYS[4]) then return -2 end
if redis.call('HGET', KEYS[4], ARGV[2]) ~= ARGV[1] then return -1 end
local anterior = redis.call('GET', KEYS[1])
if anterior == ARGV[1] then
  redis.call('EXPIRE', KEYS[1], ARGV[3])
  return 0
end
if anterior then redis.call('ZINCRBY', KEYS[2], -1, anterior) else redis.call('INCR', KEYS[3]) end
redis.call('ZINCRBY', KEYS[2], 1, ARGV[1])
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[3])
return 1
`.trim();

const erro = (status, mensagem, codigo, headers) => ({ status, corpo: { erro: mensagem, codigo }, headers });
const n = (v) => Math.max(0, Number(v) || 0);

/** Contagens das opções de um ano, na ordem do catálogo. */
function resultadoDoAno(ano, ids, contagens) {
  const votos = ids.map((id, i) => n(contagens[i]));
  const total = votos.reduce((a, b) => a + b, 0);
  return { ano, total, opcoes: ids.map((id, i) => ({ id, votos: votos[i], percentual: percentual(votos[i], total) })) };
}

/** Escolhas da sessão, só as que ainda existem no catálogo. */
async function escolhasDaSessao(ctx, sid) {
  const bruto = (await ctx.redis.hgetall(ctx.chaves.escolhas(sid))) || {};
  const escolhas = {};
  for (const [ano, id] of Object.entries(bruto)) {
    const item = ctx.cat.indice.get(String(id));
    if (item && String(item.ano) === ano) escolhas[ano] = String(id);
  }
  return escolhas;
}

// GET /api/jogos/sessao: lê a sessão. Sem cookie, não cria nada: a sessão nasce no primeiro voto.
export async function lerSessao(ctx) {
  if (!ctx.sid) {
    return { status: 200, corpo: { escolhas: {}, anoParaContinuar: anosDoCatalogo(ctx.cat.catalogo)[0] ?? null, verificado: false } };
  }
  const [escolhas, verificado] = await Promise.all([
    escolhasDaSessao(ctx, ctx.sid),
    ctx.redis.hget(ctx.chaves.sessao(ctx.sid), 'verificado'),
  ]);
  const anoParaContinuar = anosDoCatalogo(ctx.cat.catalogo).find((a) => !(String(a) in escolhas)) ?? null;
  return { status: 200, corpo: { escolhas, anoParaContinuar, verificado: String(verificado) === '1' } };
}

// POST /api/jogos/votos { ano, musicaId, turnstile? }
export async function votar(ctx) {
  const { ano, musicaId, turnstile } = ctx.corpo;
  if (!anoValido(ano) || !ctx.cat.porAno.has(ano)) return erro(400, 'Escolha um ano válido.', 'ano_invalido');
  const item = typeof musicaId === 'string' ? ctx.cat.indice.get(musicaId) : null;
  if (!item || item.ano !== ano) return erro(400, 'Escolha uma opção válida deste ano.', 'opcao_invalida');

  const verificado = ctx.sid ? String(await ctx.redis.hget(ctx.chaves.sessao(ctx.sid), 'verificado')) === '1' : false;
  if (!verificado) {
    if (!turnstile) return erro(403, 'Confirme que você não é um robô para votar.', 'verificacao_necessaria');
    const v = await verificarTurnstile(turnstile, { env: ctx.env, fetchFn: ctx.fetchFn, host: ctx.req.headers?.host });
    if (!v.ok) {
      if (v.motivo === 'nao_configurado') return erro(503, 'A votação está indisponível no momento.', 'indisponivel');
      return erro(403, 'Não deu para confirmar que você não é um robô. Tente de novo.', 'verificacao_falhou');
    }
  }
  // A sessão só nasce aqui, no primeiro voto verificado; o cookie é renovado a cada voto.
  const sid = ctx.sid || novaSessao(ctx.segredo).sid;
  const ids = ctx.cat.porAno.get(ano);
  const contagens = await ctx.redis.eval(
    SCRIPT_VOTAR,
    [ctx.chaves.escolhas(sid), ctx.chaves.votos, ctx.chaves.sessao(sid)],
    [String(ano), musicaId, String(VALIDADE_SEGUNDOS), verificado ? '0' : '1', new Date(ctx.agora).toISOString(), ...ids],
  );
  return { status: 200, corpo: resultadoDoAno(ano, ids, contagens || []), headers: { 'Set-Cookie': cookieDaSessao(sid, ctx.segredo) } };
}

// DELETE /api/jogos/votos?ano=1974
export async function retirarVoto(ctx) {
  const ano = Number(ctx.query.ano);
  if (!/^\d{4}$/.test(String(ctx.query.ano || '')) || !anoValido(ano) || !ctx.cat.porAno.has(ano)) {
    return erro(400, 'Escolha um ano válido.', 'ano_invalido');
  }
  if (!ctx.sid) return erro(404, 'Você não votou neste ano.', 'sem_voto');
  const havia = await ctx.redis.eval(SCRIPT_RETIRAR, [ctx.chaves.escolhas(ctx.sid), ctx.chaves.votos], [String(ano)]);
  return Number(havia) === 1 ? { status: 204 } : erro(404, 'Você não votou neste ano.', 'sem_voto');
}

// GET /api/jogos/rankings: todos os anos num comando (HGETALL), com cache de CDN.
export async function rankings(ctx) {
  const contadores = (await ctx.redis.hgetall(ctx.chaves.votos)) || {};
  const anos = anosDoCatalogo(ctx.cat.catalogo).map((ano) => {
    const ids = ctx.cat.porAno.get(ano) || [];
    const r = resultadoDoAno(ano, ids, ids.map((id) => contadores[`${ano}:${id}`]));
    const ordenadas = [...r.opcoes].sort((a, b) => b.votos - a.votos);
    return { ano, total: r.total, top: ordenadas.slice(0, TOP), resto: ordenadas.slice(TOP, TOP + RESTO) };
  });
  return { status: 200, corpo: { atualizadoEm: new Date(ctx.agora).toISOString(), anos }, headers: CACHE_PUBLICO };
}

// POST /api/jogos/mata-mata { id, campeaoId, participantes }: registra a campeã da sessão (uma por sessão).
export async function registrarCampea(ctx) {
  const { id, campeaoId, participantes } = ctx.corpo;
  if (typeof id !== 'string' || !RE_UUID.test(id)) return erro(400, 'Mata-mata inválido.', 'id_invalido');
  const item = typeof campeaoId === 'string' ? ctx.cat.indice.get(campeaoId) : null;
  if (!item) return erro(400, 'Música campeã inválida.', 'opcao_invalida');
  if (!Number.isInteger(participantes) || participantes < MIN_PARTICIPANTES || participantes > ctx.cat.porAno.size) {
    return erro(400, 'Número de participantes inválido.', 'participantes_invalido');
  }
  if (!ctx.sid) return erro(422, 'A campeã precisa ser uma das músicas que você salvou.', 'campeao_sem_voto');
  const r = Number(await ctx.redis.eval(
    SCRIPT_CAMPEA,
    [ctx.chaves.campeaDaSessao(ctx.sid), ctx.chaves.vitorias, ctx.chaves.totalMataMata, ctx.chaves.escolhas(ctx.sid)],
    [campeaoId, String(item.ano), String(VALIDADE_SEGUNDOS), String(participantes)],
  ));
  if (r === -2) return erro(400, 'Número de participantes inválido.', 'participantes_invalido');
  if (r === -1) return erro(422, 'A campeã precisa ser uma das músicas que você salvou.', 'campeao_sem_voto');
  if (r === 0) return { status: 200, corpo: { registrado: false, motivo: 'ja_registrada' } };
  return { status: 201, corpo: { registrado: true } };
}

// GET /api/jogos/mata-mata?limite=10|50|100: ranking de campeãs, com cache de CDN.
// Só três valores de limite, para ninguém furar o cache com valores aleatórios.
export async function rankingCampeas(ctx) {
  const limite = ctx.query.limite === undefined ? 50 : Number(ctx.query.limite);
  if (!LIMITES_RANKING.includes(limite)) return erro(400, 'Limite inválido.', 'parametro_invalido');
  const [plano, total] = await Promise.all([
    ctx.redis.zrange(ctx.chaves.vitorias, 0, limite - 1, { rev: true, withScores: true }),
    ctx.redis.get(ctx.chaves.totalMataMata),
  ]);
  const totalN = n(total);
  const itens = [];
  for (let i = 0; i + 1 < (plano || []).length; i += 2) {
    const id = String(plano[i]);
    if (!ctx.cat.indice.has(id)) continue;
    const vitorias = n(plano[i + 1]);
    if (vitorias === 0) continue;
    itens.push({ id, vitorias, percentual: percentual(vitorias, totalN) });
  }
  return { status: 200, corpo: { atualizadoEm: new Date(ctx.agora).toISOString(), total: totalN, itens }, headers: CACHE_PUBLICO };
}

export const ROTAS_DISCO_DE_OURO = {
  sessao: { GET: { acao: 'jogos-sessao', processar: lerSessao, precisaSegredo: true, params: [] } },
  votos: {
    POST: { acao: 'jogos-votar', processar: votar, precisaSegredo: true, params: [] },
    DELETE: { acao: 'jogos-votar', processar: retirarVoto, precisaSegredo: true, params: ['ano'] },
  },
  rankings: { GET: { acao: 'jogos-leitura', processar: rankings, params: [] } },
  'mata-mata': {
    POST: { acao: 'jogos-mata-mata', processar: registrarCampea, precisaSegredo: true, params: [] },
    GET: { acao: 'jogos-leitura', processar: rankingCampeas, params: ['limite'] },
  },
};
