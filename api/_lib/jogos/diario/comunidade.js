// Comunidade dos jogos diários (docs/jogos/diario/PLANO.md, D-16): lê e normaliza a distribuição do dia.
// Categorias: o código é o próprio texto. Faixas: o código é o índice da faixa ("0", "1", …).
import { chavesDiarias } from './resultado.js';

/** Número inteiro não negativo; o Upstash converte textos numéricos sozinho, então tudo passa por Number. */
const contagem = (/** @type {unknown} */ v) => Math.max(0, Math.floor(Number(v)) || 0);

/**
 * Lê a distribuição do dia (1 comando: HGETALL).
 * @param {{ hgetall: (chave: string) => Promise<Record<string, unknown> | null> }} redis
 * @param {{ prefixo: string, sigla: string, dia: string }} dados
 */
export async function lerDistribuicao(redis, { prefixo, sigla, dia }) {
  return (await redis.hgetall(chavesDiarias(prefixo, sigla).distribuicao(dia))) ?? {};
}

/**
 * Monta a comunidade a partir do hash do Redis, na forma que a definição do jogo pede. Códigos que a
 * definição não conhece são ignorados.
 * @param {Record<string, unknown> | null | undefined} hash
 * @param {{ tipo: "categorias", codigos: string[] } | { tipo: "faixas", limites: number[], melhorMenor: boolean }} def
 * @returns {import('../../../../src/jogos/diario/contrato.js').Comunidade}
 */
export function normalizarComunidade(hash, def) {
  const h = hash ?? {};
  if (def.tipo === 'faixas') {
    const pessoas = Array.from({ length: def.limites.length + 1 }, (_, i) => contagem(h[String(i)]));
    return {
      tipo: 'faixas',
      total: pessoas.reduce((a, b) => a + b, 0),
      limites: [...def.limites],
      melhorMenor: def.melhorMenor,
      pessoas,
    };
  }
  const codigos = [...def.codigos];
  const pessoas = codigos.map((c) => contagem(h[c]));
  return { tipo: 'categorias', total: pessoas.reduce((a, b) => a + b, 0), codigos, pessoas };
}

/**
 * Resposta do GET comunidade (seção 4.6).
 * @param {{ jogo: string, dia: string, agora: number, hash: Record<string, unknown> | null, def: any }} dados
 * @returns {import('../../../../src/jogos/diario/contrato.js').RespostaComunidade}
 */
export function montarRespostaComunidade({ jogo, dia, agora, hash, def }) {
  return { jogo, dia, atualizadoEm: new Date(agora).toISOString(), comunidade: normalizarComunidade(hash, def) };
}
