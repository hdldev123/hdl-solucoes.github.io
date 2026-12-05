// Regras de um jogo falso (adivinhar um número de 1 a 9 em até 3 tentativas), só para os testes e para a página de teste.
// Não é um jogo do site: o arquivo não termina em .test.mjs para o `node --test` não o tratar como teste.

/** @type {import('./contrato.js').RegrasJogoDiario} */
export const REGRAS_FALSAS = {
  versao: 1,
  maxJogadas: 3,
  estadoInicial: () => ({ tentativas: [] }),
  lerJogada: (bruta) => {
    const n = /** @type {{ n?: unknown } | null} */ (bruta)?.n;
    return Number.isInteger(n) && /** @type {number} */ (n) >= 1 && /** @type {number} */ (n) <= 9 ? { n } : null;
  },
  aplicar: (estado, jogada, conteudo) => {
    const n = /** @type {{ n: number }} */ (jogada).n;
    const tentativas = [.../** @type {{ tentativas: number[] }} */ (estado).tentativas, n];
    if (n === conteudo.alvo) return { ok: true, estado: { tentativas }, fim: { codigo: String(tentativas.length), valor: tentativas.length }, ultimaAcao: 'acertou' };
    if (tentativas.length >= 3) return { ok: true, estado: { tentativas }, fim: { codigo: 'x' }, ultimaAcao: 'errou' };
    return { ok: true, estado: { tentativas }, fim: null, ultimaAcao: n < conteudo.alvo ? 'maior' : 'menor' };
  },
};
