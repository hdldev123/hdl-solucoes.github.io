// @ts-check
// Regras puras do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 4). Rodam iguais no aparelho e no servidor.
// A jogada é `{ centavos }`. Acerta quem chega a 5% do preço (inclusive), só com inteiros: 20 × |chute − preço| ≤ preço.
// Vai para o navegador: nunca importe aqui nada de api/, fila, semente ou chave. Usa só ES2020.

export const MAX_CHUTES = 6;
/** Maior chute aceito, em centavos (R$ 9.999.999,99). Fixo, para não revelar o preço. */
export const LIMITE_CENTAVOS = 999999999;

/**
 * Dica de um chute em relação ao preço (ambos em centavos inteiros).
 * `mais_caro`: o preço é maior que o chute. `mais_barato`: o preço é menor.
 * @param {number} centavos
 * @param {number} preco
 * @returns {'acertou' | 'mais_caro' | 'mais_barato'}
 */
export function dicaDoChute(centavos, preco) {
  if (20 * Math.abs(centavos - preco) <= preco) return 'acertou';
  return centavos < preco ? 'mais_caro' : 'mais_barato';
}

/**
 * Faixa que as dicas já deram: o maior chute que ficou abaixo e o menor que ficou acima do preço.
 * @param {readonly number[]} chutes
 * @param {number} preco
 * @returns {{ minimo: number | null, maximo: number | null }}
 */
export function faixaDosChutes(chutes, preco) {
  /** @type {number | null} */
  let minimo = null;
  /** @type {number | null} */
  let maximo = null;
  for (const c of chutes) {
    const dica = dicaDoChute(c, preco);
    if (dica === 'mais_caro' && (minimo === null || c > minimo)) minimo = c;
    if (dica === 'mais_barato' && (maximo === null || c < maximo)) maximo = c;
  }
  return { minimo, maximo };
}

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = Object.freeze({
  versao: 1,
  maxJogadas: MAX_CHUTES,
  estadoInicial: () => ({ chutes: [] }),
  lerJogada: (bruta) => {
    try {
      if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
      const centavos = /** @type {{ centavos?: unknown }} */ (bruta).centavos;
      if (typeof centavos !== 'number' || !Number.isSafeInteger(centavos) || centavos < 1 || centavos > LIMITE_CENTAVOS) return null;
      return { centavos };
    } catch {
      return null;
    }
  },
  aplicar: (estado, jogada, conteudo) => {
    const { centavos } = /** @type {{ centavos: number }} */ (jogada);
    const anteriores = /** @type {{ chutes: number[] }} */ (estado).chutes;
    if (anteriores.includes(centavos)) return { ok: false, codigo: 'repetido' };
    const chutes = [...anteriores, centavos];
    const dica = dicaDoChute(centavos, conteudo.preco);
    if (dica === 'acertou') return { ok: true, estado: { chutes }, fim: { codigo: String(chutes.length), valor: chutes.length }, ultimaAcao: 'acertou' };
    return { ok: true, estado: { chutes }, fim: chutes.length >= MAX_CHUTES ? { codigo: 'x' } : null, ultimaAcao: dica };
  },
});
