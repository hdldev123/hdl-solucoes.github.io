// @ts-check
// Motor dos jogos diários (docs/jogos/diario/PLANO.md, seção 4.6): as três rotas de qualquer jogo, dentro da
// função única api/jogos/[rota].js. Cada processar(ctx) devolve { status, corpo, headers? }; ctx vem de ../rotas.js.
// GET desafio não abre o Redis. POST resultado refaz a partida antes de Turnstile e Redis. Nada de jogada em log.
import {
  JOGOS_DIARIOS, MAX_CORPO_RESULTADO, ROTAS_API,
} from '../../../../src/jogos/diario/contrato.js';
import { ESTREIA_DIARIOS } from '../../../../src/jogos/diario/estreia.js';
import { diaDeBrasilia, diaValido, proximaVirada, somarDias } from '../../../../src/jogos/diario/dia.js';
import { codigoDaFaixa } from '../../../../src/jogos/diario/comunidade.js';
import { refazerPartida } from '../../../../src/jogos/diario/refazer.js';
import { cookieDaSessao, novaSessao } from '../sessao.js';
import { verificarTurnstile } from '../turnstile.js';
import { reportarErro } from '../../monitoramento.js';
import { cacheAteAVirada, cacheComunidade, semCache } from './cache.js';
import { lerDistribuicao, montarRespostaComunidade } from './comunidade.js';
import { conteudoDoDia, inicioDoModulo } from './conteudo.js';
import { modoDoDia } from './estreia.js';
import { LIMITE_COMUNIDADE, LIMITE_RESULTADO } from './limite-memoria.js';
import { registrarResultado } from './resultado.js';

/** Cache da CDN do "sem desafio por falha" (fila indisponível): curto, para voltar logo quando a falha passar. */
const CACHE_INDISPONIVEL = Object.freeze({ 'Cache-Control': 'public, max-age=0, s-maxage=60' });

/** Conteúdo gerado do dia, por `slug:modo:dia`. Só `ativo`; guarda poucas entradas. @type {Map<string, any>} */
const cacheGerado = new Map();
const MAX_GERADOS = 16;

/** Só para os testes. */
export function _limparCacheMotor() {
  cacheGerado.clear();
}

const erro = (/** @type {number} */ status, /** @type {string} */ mensagem, /** @type {string} */ codigo, extra = {}) => ({
  status, corpo: { erro: mensagem, codigo, ...extra }, headers: semCache(),
});

/** Teto de pares `sid:sigla:dia` guardados por jogo (cada um tem uns 60 bytes). */
const MAX_REGISTRADOS = 20000;

/** 429 do limitador em memória. */
const limiteExcedido = (/** @type {{ retryAfter: number }} */ lim) => ({
  status: 429,
  corpo: { erro: 'Muitas tentativas. Tente de novo em instantes.', codigo: 'limite' },
  headers: { ...semCache(), 'Retry-After': String(lim.retryAfter) },
});

const iso = (/** @type {number} */ ms) => new Date(ms).toISOString();

/** 409 com o dia certo e o relógio do servidor, para a casca se corrigir (D-13). */
const diaDiferente = (/** @type {any} */ ctx) => erro(409, 'O dia do desafio mudou.', 'dia_diferente', {
  dia: diaDeBrasilia(ctx.agora), agora: iso(ctx.agora),
});

/**
 * Conteúdo do dia pelo modo. A função vem de deps.diario.conteudo nos testes. Conteúdo gerado é guardado em memória
 * por slug:modo:dia (a fila já fica em memória em conteudo.js).
 * @param {any} def @param {string} dia @param {any} ctx
 */
function resolverConteudo(def, dia, ctx) {
  const injetado = ctx.deps?.diario?.conteudo;
  const estreia = ctx.deps?.diario && 'estreia' in ctx.deps.diario ? ctx.deps.diario.estreia : ESTREIA_DIARIOS;
  const p = { def, dia, env: ctx.env, agora: ctx.agora, estreia };
  if (typeof injetado === 'function') return injetado(p);
  if (def.conteudo.tipo !== 'gerado') return conteudoDoDia(p);
  // O modo sai do ambiente, da estreia e do início próprio do jogo gerado (`conteudo.inicio`, D-08).
  const { modo } = modoDoDia({ env: ctx.env, dia, estreia, inicioDoModulo: inicioDoModulo(def), slug: def.slug });
  const chave = `${def.slug}:${modo}:${dia}`;
  if (cacheGerado.has(chave)) return cacheGerado.get(chave);
  const r = conteudoDoDia(p);
  if (r.status === 'ativo') {
    if (cacheGerado.size >= MAX_GERADOS) cacheGerado.delete(cacheGerado.keys().next().value);
    cacheGerado.set(chave, r);
  }
  return r;
}

/** Sigla do jogo (D-05); `def.sigla` só vale para um slug de teste. @param {any} def */
const siglaDoJogo = (def) => /** @type {Record<string, string>} */ (JOGOS_DIARIOS)[def.slug] ?? def.sigla;

/**
 * Rotas de um jogo, no formato de ../rotas.js.
 * @param {import('./definicao.js').DefinicaoJogoDiario} def
 */
export function criarRotasDiarias(def) {
  const { slug } = def;
  /**
   * Pares `sid:sigla:dia` já registrados nesta instância: o repetido responde sem chamar o Redis. Teto com poda
   * das mais antigas (o Set guarda a ordem de entrada).
   * @type {Set<string>}
   */
  const jaRegistrados = new Set();

  // GET desafio?jogo=<slug>&dia=AAAA-MM-DD: sem Redis, sem sessão, sem limite; a CDN responde.
  /** @param {any} ctx */
  async function lerDesafio(ctx) {
    const dia = ctx.query.dia;
    if (!diaValido(dia)) return erro(400, 'Parâmetro inválido.', 'parametro_invalido');
    if (dia !== diaDeBrasilia(ctx.agora)) return diaDiferente(ctx);

    const r = resolverConteudo(def, dia, ctx);
    const proximoEm = iso(proximaVirada(ctx.agora));
    if (r.status === 'sem_desafio') {
      const headers = r.motivo === 'indisponivel' ? { ...CACHE_INDISPONIVEL } : cacheAteAVirada(ctx.agora);
      return {
        status: 200,
        corpo: { status: 'sem_desafio', jogo: slug, motivo: r.motivo, dia, proximoEm, comecaEm: r.comecaEm, ensaio: r.ensaio },
        headers,
      };
    }
    let conteudo;
    try {
      conteudo = def.paraOAparelho(r.desafio, { dia, numero: r.numero });
    } catch {
      console.error(`[jogos-diarios] ${slug}: paraOAparelho falhou.`);
      reportarErro('Preparo do desafio do dia falhou.', { origem: `jogos:${slug}` });
      return {
        status: 200,
        corpo: { status: 'sem_desafio', jogo: slug, motivo: 'indisponivel', dia, proximoEm, comecaEm: null, ensaio: r.ensaio },
        headers: { ...CACHE_INDISPONIVEL },
      };
    }
    return {
      status: 200,
      corpo: { status: 'ativo', jogo: slug, dia, numero: r.numero, proximoEm, ensaio: r.ensaio, conteudo },
      headers: cacheAteAVirada(ctx.agora),
    };
  }

  /** Código de fim a gravar, ou null se as regras devolveram algo que a definição não conhece. */
  function codigoDoFim(/** @type {{ codigo: string, valor?: number }} */ fim) {
    const c = def.comunidade;
    if (c.tipo === 'categorias') return c.codigos.includes(fim.codigo) ? fim.codigo : null;
    if (typeof fim.valor !== 'number' || !Number.isFinite(fim.valor)) return null;
    return codigoDaFaixa(c.limites, fim.valor);
  }

  // POST resultado?jogo=<slug> { dia, jogadas, turnstile? }
  /** @param {any} ctx */
  async function enviarResultado(ctx) {
    const corpo = ctx.corpo;
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo) || !diaValido(corpo.dia) || !Array.isArray(corpo.jogadas)) {
      return erro(400, 'Resultado inválido.', 'corpo_invalido');
    }
    const hoje = diaDeBrasilia(ctx.agora);
    // Hoje ou ontem (D-14): quem jogou perto da meia-noite ainda consegue mandar.
    if (corpo.dia !== hoje && corpo.dia !== somarDias(hoje, -1)) return diaDiferente(ctx);

    const r = resolverConteudo(def, corpo.dia, ctx);
    if (r.status === 'sem_desafio') {
      if (r.motivo === 'pausado' || r.motivo === 'indisponivel') return erro(503, 'O jogo está indisponível no momento.', 'indisponivel');
      return erro(404, 'Não há desafio nesse dia.', 'sem_desafio');
    }
    // As regras rodam sobre o mesmo conteúdo que o aparelho recebeu. Nenhum comando no Redis até aqui.
    let fim = null;
    try {
      fim = refazerPartida(def.regras, def.paraOAparelho(r.desafio, { dia: corpo.dia, numero: r.numero }), corpo.jogadas);
    } catch {
      fim = null;
    }
    if (!fim) return erro(400, 'Resultado inválido.', 'resultado_invalido');
    const codigo = codigoDoFim(fim);
    if (codigo === null) {
      console.error(`[jogos-diarios] ${slug}: código de fim fora da definição de comunidade.`);
      return erro(400, 'Resultado inválido.', 'resultado_invalido');
    }

    // Sem sessão, o limite por IP vale antes do Turnstile (o siteverify é uma chamada externa). A sessão nova ainda
    // não tem contagem: a regra por sessão só vale quando já havia cookie.
    if (!ctx.sid && ctx.limitador) {
      const lim = ctx.limitador.verificar({ porIp: ctx.ipHash });
      if (!lim.ok) return limiteExcedido(lim);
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

    if (ctx.sid && ctx.limitador) {
      const lim = ctx.limitador.verificar({ porSessao: `s-${sid}`, porIp: ctx.ipHash });
      if (!lim.ok) return limiteExcedido(lim);
    }

    const sigla = siglaDoJogo(def);
    const marca = `${sid}:${sigla}:${corpo.dia}`;
    let registrado = false;
    if (!jaRegistrados.has(marca)) {
      registrado = await registrarResultado(ctx.redis, { prefixo: ctx.chaves.prefixo, sigla, dia: corpo.dia, sid, codigo });
      if (jaRegistrados.size >= MAX_REGISTRADOS) jaRegistrados.delete(jaRegistrados.values().next().value);
      jaRegistrados.add(marca);
    }
    return {
      status: 200,
      corpo: { registrado, codigo, valor: typeof fim.valor === 'number' ? fim.valor : null, agora: iso(ctx.agora) },
      headers: { ...semCache(), 'Set-Cookie': cookieDaSessao(sid, ctx.segredo) },
    };
  }

  // GET comunidade?jogo=<slug>&dia=AAAA-MM-DD (hoje ou ontem): 1 comando, cache da CDN.
  /** @param {any} ctx */
  async function lerComunidade(ctx) {
    const dia = ctx.query.dia;
    if (!diaValido(dia)) return erro(400, 'Parâmetro inválido.', 'parametro_invalido');
    const hoje = diaDeBrasilia(ctx.agora);
    if (dia !== hoje && dia !== somarDias(hoje, -1)) return diaDiferente(ctx);
    // Limite em memória por IP (0 comandos), antes de tocar o Redis.
    if (ctx.limitador) {
      const lim = ctx.limitador.verificar({ porIp: ctx.ipHash });
      if (!lim.ok) return limiteExcedido(lim);
    }
    const hash = await lerDistribuicao(ctx.redis, { prefixo: ctx.chaves.prefixo, sigla: siglaDoJogo(def), dia });
    return {
      status: 200,
      corpo: montarRespostaComunidade({ jogo: slug, dia, agora: ctx.agora, hash, def: def.comunidade }),
      headers: cacheComunidade(),
    };
  }

  return {
    [ROTAS_API.desafio]: {
      GET: { processar: lerDesafio, params: ['dia'], usaRedis: false, precisaSegredo: false, urlCanonica: true },
    },
    [ROTAS_API.resultado]: {
      POST: {
        processar: enviarResultado, params: [], usaRedis: true, precisaSegredo: true,
        limiteMemoria: LIMITE_RESULTADO, limiteCorpo: def.limiteCorpo ?? MAX_CORPO_RESULTADO,
      },
    },
    [ROTAS_API.comunidade]: {
      GET: {
        processar: lerComunidade, params: ['dia'], usaRedis: true, precisaSegredo: false, urlCanonica: true,
        limiteMemoria: LIMITE_COMUNIDADE,
      },
    },
  };
}
