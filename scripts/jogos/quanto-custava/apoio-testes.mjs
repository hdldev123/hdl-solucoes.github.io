// Apoio dos testes do Quanto Custava? (não é um teste: o nome não termina em .test.mjs). Série do IPCA inventada.

/** Série inventada de jan/2010 a dez/2020: índice = 100 × 1,01^k. */
export function serieInventada() {
  /** @type {Record<string, number>} */
  const indices = {};
  let k = 0;
  for (let ano = 2010; ano <= 2020; ano++) for (let mes = 1; mes <= 12; mes++) indices[`${ano}-${String(mes).padStart(2, '0')}`] = Math.round(100 * 1.01 ** k++ * 1e6) / 1e6;
  return { fonte: 'inventada', url: 'https://exemplo.test/', tabela: 'https://exemplo.test/t', coletadoEm: '2026-12-05', ultimoMes: '2020-12', indices };
}
