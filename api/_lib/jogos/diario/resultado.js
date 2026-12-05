// Resultado de um jogo diário (docs/jogos/diario/PLANO.md, seções 4.5 e 4.6): conta uma vez por sessão e dia.
// Nenhuma partida nem jogada vai para o Redis: só a marca da sessão no dia e a distribuição agregada.
import { VALIDADE_MARCA_S } from '../../../../src/jogos/diario/contrato.js';

/**
 * Resultado de um jogo diário (docs/jogos/diario/PLANO.md, seção 4.5): conta uma vez por sessão e dia.
 * Upstash cobra 1 comando pelo EVAL mais 1 por redis.call: 3 quando conta, 2 quando repete.
 */
export const SCRIPT_RESULTADO_DIARIO = `
-- Resultado de um jogo diário (docs/jogos/diario/PLANO.md, seção 4.5): conta uma vez por sessão e dia.
-- KEYS[1] marca da sessão no dia (texto); KEYS[2] distribuição do dia (hash)
-- ARGV[1] código do resultado (só vai para a distribuição); ARGV[2] validade da marca (s)
-- A marca guarda só '1': ninguém lê o valor, então ele não leva o resultado da pessoa
-- Devolve 1 (contado) ou 0 (esta sessão já tinha mandado o resultado deste dia: nada muda)
if not redis.call('SET', KEYS[1], '1', 'NX', 'EX', ARGV[2]) then return 0 end
redis.call('HINCRBY', KEYS[2], ARGV[1], 1)
return 1
`;

/**
 * Chaves do Redis de um jogo diário (seção 4.5), no prefixo do ambiente.
 * @param {string} prefixo `ctx.chaves.prefixo`
 * @param {string} sigla sigla do jogo (D-05)
 */
export function chavesDiarias(prefixo, sigla) {
  return {
    marca: (/** @type {string} */ dia, /** @type {string} */ sid) => `${prefixo}:${sigla}:r:${dia}:${sid}`,
    distribuicao: (/** @type {string} */ dia) => `${prefixo}:${sigla}:c:${dia}`,
  };
}

/**
 * Registra o resultado da sessão no dia. Devolve `true` se contou e `false` se a sessão já tinha mandado
 * (não é erro: nada muda).
 * @param {{ eval: (script: string, keys: string[], args: string[]) => Promise<unknown> }} redis
 * @param {{ prefixo: string, sigla: string, dia: string, sid: string, codigo: string }} dados
 * @returns {Promise<boolean>}
 */
export async function registrarResultado(redis, { prefixo, sigla, dia, sid, codigo }) {
  const chaves = chavesDiarias(prefixo, sigla);
  const r = await redis.eval(
    SCRIPT_RESULTADO_DIARIO,
    [chaves.marca(dia, sid), chaves.distribuicao(dia)],
    [String(codigo), String(VALIDADE_MARCA_S)],
  );
  return Number(r) === 1;
}
