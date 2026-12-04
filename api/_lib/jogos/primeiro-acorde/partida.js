// Partida do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seções 2 e 4.2): lógica pura, sem Redis.
// O Redis só grava o resultado de aplicarAcao (compare-and-set em SCRIPT_JOGADA, rotas.js).
import { linkDeezer, percentual } from '../../../../src/jogos/disco-de-ouro/contrato.js';
import {
  ETAPAS, IDS_OPCOES, MARCAS, OPCOES_POR_DIA, RESULTADOS, ULTIMA_ETAPA,
} from '../../../../src/jogos/primeiro-acorde/contrato.js';

/**
 * Estado interno da partida: `hist` com uma marca por etapa jogada (a, e, p), `elim` com os ids descartados
 * em ordem (um caractere por id) e `res` com o resultado (null enquanto joga).
 * @typedef {{ hist: string, elim: string, res: string | null }} Partida
 */

/**
 * Lê o hash do Redis. O Upstash converte textos numéricos em número, então tudo passa por String.
 * @param {Record<string, unknown> | null | undefined} hash
 * @returns {Partida}
 */
export function lerPartida(hash) {
  const texto = (v) => (v === undefined || v === null ? '' : String(v));
  const hist = texto(hash?.hist).replace(/[^aep]/g, '').slice(0, ETAPAS.length);
  const elim = texto(hash?.elim).replace(/[^1-4]/g, '');
  const res = hash?.res === undefined || hash?.res === null ? null : String(hash.res);
  return { hist, elim, res: res !== null && RESULTADOS.includes(res) ? res : null };
}

/** Etapa que a pessoa está jogando (0 a 3). No fim, a etapa seguinte à última jogada. @param {Partida} p */
export function etapaAtual(p) {
  return p.hist.length;
}

/**
 * Aplica uma ação (regras de PA-D3). Não muda `p`.
 * @param {Partida} p
 * @param {{ acao: string, opcao?: string }} jogada
 * @param {string} correta id da opção certa ('1' a '4')
 * @returns {{ ok: true, partida: Partida, ultimaAcao: 'acertou' | 'errou' | 'pulou' | 'desistiu' }
 *   | { ok: false, codigo: 'partida_encerrada' | 'opcao_invalida' }}
 */
export function aplicarAcao(p, { acao, opcao }, correta) {
  if (p.res !== null || p.hist.length > ULTIMA_ETAPA) return { ok: false, codigo: 'partida_encerrada' };
  const etapa = etapaAtual(p);
  if (acao === 'pular') {
    const hist = p.hist + MARCAS.pulou;
    if (etapa === ULTIMA_ETAPA) return { ok: true, partida: { hist, elim: p.elim, res: 'x' }, ultimaAcao: 'desistiu' };
    return { ok: true, partida: { hist, elim: p.elim, res: null }, ultimaAcao: 'pulou' };
  }
  if (acao !== 'palpite' || typeof opcao !== 'string' || !IDS_OPCOES.includes(opcao) || p.elim.includes(opcao)) {
    return { ok: false, codigo: 'opcao_invalida' };
  }
  if (opcao === correta) {
    return {
      ok: true,
      partida: { hist: p.hist + MARCAS.acertou, elim: p.elim, res: String(ETAPAS[etapa]) },
      ultimaAcao: 'acertou',
    };
  }
  const elim = p.elim + opcao;
  const acabou = etapa === ULTIMA_ETAPA || OPCOES_POR_DIA - elim.length <= 1;
  return {
    ok: true,
    partida: { hist: p.hist + MARCAS.errou, elim, res: acabou ? 'x' : null },
    ultimaAcao: 'errou',
  };
}

/** @param {Partida} p */
export function partidaPublica(p) {
  return {
    etapa: p.res === null ? etapaAtual(p) : Math.max(0, p.hist.length - 1),
    historico: [...p.hist],
    eliminadas: [...p.elim],
    resultado: p.res,
  };
}

/** Revelação do fim. @param {import('../../../../src/jogos/primeiro-acorde/contrato.js').DiaFila} desafio */
export function montarRevelacao(desafio) {
  const r = desafio.resposta;
  return {
    opcaoCorreta: IDS_OPCOES[desafio.correta],
    titulo: r.titulo,
    artista: r.artista,
    ano: r.ano,
    capa: r.capa,
    linkDeezer: linkDeezer(r.deezerId),
  };
}

/**
 * Contagem do dia por resultado.
 * @param {unknown[]} contagens [c1, c2, c4, c8, cx]
 */
export function montarComunidade(contagens) {
  const pessoas = RESULTADOS.map((_, i) => Math.max(0, Math.floor(Number(contagens?.[i])) || 0));
  const total = pessoas.reduce((a, b) => a + b, 0);
  const resultados = Object.fromEntries(
    RESULTADOS.map((r, i) => [r, { pessoas: pessoas[i], percentual: percentual(pessoas[i], total) }]),
  );
  return { total, resultados };
}

/**
 * Estado que vai para o navegador. Antes do fim não leva revelação nem comunidade (PA-D6).
 * @param {{ dia: string, numero: number, partida: Partida,
 *   desafio: import('../../../../src/jogos/primeiro-acorde/contrato.js').DiaFila, contagens?: unknown[] | null }} dados
 */
export function montarEstado({ dia, numero, partida, desafio, contagens }) {
  const fim = partida.res !== null;
  return {
    status: fim ? 'fim' : 'jogando',
    dia,
    numero,
    partida: partidaPublica(partida),
    revelacao: fim ? montarRevelacao(desafio) : null,
    comunidade: fim ? montarComunidade(contagens ?? []) : null,
  };
}
