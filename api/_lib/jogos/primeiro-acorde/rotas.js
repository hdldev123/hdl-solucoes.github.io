// Rotas do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4.2 e 4.3):
// GET desafio e POST palpite, dentro da função única api/jogos/[rota].js (?jogo=primeiro-acorde).
// Cada processar(ctx) devolve { status, corpo?, headers? }. ctx vem de ../rotas.js.
import {
  ACOES, IDS_OPCOES, RESULTADOS, ULTIMA_ETAPA, diaDeBrasilia, diaValido, proximaVirada,
} from '../../../../src/jogos/primeiro-acorde/contrato.js';
import { cookieDaSessao, novaSessao } from '../sessao.js';
import { verificarTurnstile } from '../turnstile.js';
import { carregarFila, desafioDoDia, prepararFila } from './fila.js';
import { aplicarAcao, etapaAtual, lerPartida, montarEstado } from './partida.js';
import { obterPrevia } from './previa.js';

export const VALIDADE_PARTIDA = 2 * 24 * 60 * 60; // 2 dias, renovados a cada jogada (PA-D15)

// Script Lua da jogada (seção 4.3 do plano, conteúdo exato): compare-and-set da partida da sessão.
export const SCRIPT_JOGADA = `
-- Jogada do Primeiro Acorde: grava o estado novo só se a partida não mudou desde a leitura (compare-and-set).
-- KEYS[1] partida da sessão no dia (hash); KEYS[2] contagem do dia (hash)
-- ARGV[1] histórico lido; ARGV[2] histórico novo; ARGV[3] descartadas novas; ARGV[4] resultado ('' se a partida segue)
-- ARGV[5] validade da partida (s); ARGV[6] criadaEm (ISO)
-- Devolve 0 (a partida mudou: nada gravado), 1 (gravado; a partida segue) ou a contagem do dia [1, 2, 4, 8, x] (gravado; fim)
if redis.call('HEXISTS', KEYS[1], 'res') == 1 then return 0 end
local atual = redis.call('HGET', KEYS[1], 'hist')
if not atual then atual = '' end
if atual ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'hist', ARGV[2], 'elim', ARGV[3])
redis.call('HSETNX', KEYS[1], 'criadaEm', ARGV[6])
if ARGV[4] ~= '' then
  redis.call('HSET', KEYS[1], 'res', ARGV[4])
  redis.call('HINCRBY', KEYS[2], ARGV[4], 1)
end
redis.call('EXPIRE', KEYS[1], ARGV[5])
if ARGV[4] == '' then return 1 end
return redis.call('HMGET', KEYS[2], '1', '2', '4', '8', 'x')
`.trim();

const erro = (status, mensagem, codigo, extra = {}, headers) => ({
  status, corpo: { erro: mensagem, codigo, ...extra }, headers,
});
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Chaves do Redis do jogo (seção 4.3), no prefixo do ambiente. */
export function chavesPA(prefixo) {
  return {
    partida: (dia, sid) => `${prefixo}:pa:p:${dia}:${sid}`,
    contagem: (dia) => `${prefixo}:pa:c:${dia}`,
  };
}

/** Fila do pedido: a dos testes (deps) ou a do arquivo gerado, em memória. */
function filaDoPedido(ctx) {
  const injetada = ctx.deps?.filaPrimeiroAcorde;
  return injetada !== undefined ? prepararFila(injetada, ctx.env, ctx.agora) : carregarFila(ctx.env, ctx.agora);
}

/** Contagem do dia como [1, 2, 4, 8, x]. O Upstash devolve objeto no HMGET e lista no EVAL. */
function normalizarContagens(bruto) {
  return RESULTADOS.map((r, i) => {
    const v = Array.isArray(bruto) ? bruto[i] : bruto?.[r];
    return Math.max(0, Number(v) || 0);
  });
}

async function lerContagens(ctx, dia) {
  return normalizarContagens(await ctx.redis.hmget(chavesPA(ctx.chaves.prefixo).contagem(dia), ...RESULTADOS));
}

async function lerPartidaDaSessao(ctx, dia) {
  if (!ctx.sid) return lerPartida(null);
  return lerPartida(await ctx.redis.hgetall(chavesPA(ctx.chaves.prefixo).partida(dia, ctx.sid)));
}

function semDesafioCorpo(ctx, dia, sem) {
  return {
    status: 'sem_desafio',
    motivo: sem.motivo,
    dia,
    agora: new Date(ctx.agora).toISOString(),
    proximoEm: new Date(proximaVirada(ctx.agora)).toISOString(),
    comecaEm: sem.comecaEm,
  };
}

// GET /api/jogos/desafio?jogo=primeiro-acorde: não cria sessão nem cookie.
export async function lerDesafio(ctx) {
  const dia = diaDeBrasilia(ctx.agora);
  const sem = desafioDoDia(filaDoPedido(ctx), dia);
  if (sem.tipo === 'sem_desafio') return { status: 200, corpo: semDesafioCorpo(ctx, dia, sem) };
  const { numero, desafio } = sem;

  const [partida, previa] = await Promise.all([
    lerPartidaDaSessao(ctx, dia),
    obterPrevia(ctx, desafio.resposta.deezerId),
  ]);
  const contagens = partida.res !== null ? await lerContagens(ctx, dia) : null;
  return {
    status: 200,
    corpo: {
      ...montarEstado({ dia, numero, partida, desafio, contagens }),
      agora: new Date(ctx.agora).toISOString(),
      proximoEm: new Date(proximaVirada(ctx.agora)).toISOString(),
      // Cookie com assinatura válida vale como sessão verificada (PA-D7).
      verificado: Boolean(ctx.sid),
      opcoes: desafio.opcoes.map((o, i) => ({ id: IDS_OPCOES[i], titulo: o.titulo, artista: o.artista })),
      audio: previa ? { url: previa.url, inicio: desafio.resposta.inicio, expiraEm: previa.expiraEm } : null,
    },
  };
}

/** Corpo do palpite validado, ou null. */
function lerCorpoPalpite(corpo) {
  if (!objeto(corpo)) return null;
  const { dia, etapa, acao, opcao } = corpo;
  if (!diaValido(dia)) return null;
  if (!Number.isInteger(etapa) || etapa < 0 || etapa > ULTIMA_ETAPA) return null;
  if (typeof acao !== 'string' || !ACOES.includes(acao)) return null;
  if (acao === 'palpite' && (typeof opcao !== 'string' || !IDS_OPCOES.includes(opcao))) return null;
  return { dia, etapa, acao, opcao: acao === 'palpite' ? opcao : undefined, turnstile: corpo.turnstile };
}

async function estadoAtual(ctx, dia, numero, desafio) {
  const partida = await lerPartidaDaSessao(ctx, dia);
  const contagens = partida.res !== null ? await lerContagens(ctx, dia) : null;
  return { partida, estado: montarEstado({ dia, numero, partida, desafio, contagens }) };
}

// POST /api/jogos/palpite?jogo=primeiro-acorde { dia, etapa, acao, opcao?, turnstile? }
export async function jogar(ctx) {
  const corpo = lerCorpoPalpite(ctx.corpo);
  if (!corpo) return erro(400, 'Jogada inválida.', 'corpo_invalido');

  const hoje = diaDeBrasilia(ctx.agora);
  if (corpo.dia !== hoje) return erro(409, 'O desafio mudou.', 'dia_encerrado', { dia: hoje });

  const sem = desafioDoDia(filaDoPedido(ctx), hoje);
  if (sem.tipo === 'sem_desafio') return erro(404, 'Não há desafio hoje.', 'sem_desafio');
  const { numero, desafio } = sem;

  const { partida, estado } = await estadoAtual(ctx, hoje, numero, desafio);
  if (partida.res !== null) return erro(409, 'A partida de hoje já terminou.', 'partida_encerrada', { estado });
  if (corpo.etapa !== etapaAtual(partida)) {
    return erro(409, 'A partida mudou. Atualizamos o estado.', 'etapa_desatualizada', { estado });
  }

  const jogada = aplicarAcao(partida, corpo, IDS_OPCOES[desafio.correta]);
  if (!jogada.ok) {
    if (jogada.codigo === 'partida_encerrada') return erro(409, 'A partida de hoje já terminou.', 'partida_encerrada', { estado });
    return erro(400, 'Essa opção não está mais disponível.', 'opcao_invalida');
  }

  // O token do Turnstile é de uso único: só é conferido aqui, depois de todas as outras validações.
  if (!ctx.sid) {
    if (!corpo.turnstile) return erro(403, 'Confirme que você não é um robô para jogar.', 'verificacao_necessaria');
    const v = await verificarTurnstile(corpo.turnstile, { env: ctx.env, fetchFn: ctx.fetchFn, host: ctx.req.headers?.host });
    if (!v.ok) {
      if (v.motivo === 'nao_configurado') return erro(503, 'O jogo está indisponível no momento.', 'indisponivel');
      return erro(403, 'Não deu para confirmar que você não é um robô. Tente de novo.', 'verificacao_falhou');
    }
  }
  const sid = ctx.sid || novaSessao(ctx.segredo).sid;
  const chaves = chavesPA(ctx.chaves.prefixo);
  const nova = jogada.partida;
  const r = await ctx.redis.eval(
    SCRIPT_JOGADA,
    [chaves.partida(hoje, sid), chaves.contagem(hoje)],
    [partida.hist, nova.hist, nova.elim, nova.res ?? '', String(VALIDADE_PARTIDA), new Date(ctx.agora).toISOString()],
  );

  if (!Array.isArray(r) && Number(r) !== 1) {
    // A partida mudou entre a leitura e a gravação (outra aba): devolve o estado atual.
    const atual = await estadoAtual({ ...ctx, sid }, hoje, numero, desafio);
    return erro(409, 'A partida mudou. Atualizamos o estado.', 'etapa_desatualizada', { estado: atual.estado });
  }
  const contagens = Array.isArray(r) ? normalizarContagens(r) : null;
  return {
    status: 200,
    corpo: { ...montarEstado({ dia: hoje, numero, partida: nova, desafio, contagens }), ultimaAcao: jogada.ultimaAcao },
    headers: { 'Set-Cookie': cookieDaSessao(sid, ctx.segredo) },
  };
}

export const ROTAS_PRIMEIRO_ACORDE = {
  desafio: { GET: { acao: 'jogos-leitura', processar: lerDesafio, precisaSegredo: true, params: [] } },
  palpite: { POST: { acao: 'jogos-palpite', processar: jogar, precisaSegredo: true, params: [] } },
};
