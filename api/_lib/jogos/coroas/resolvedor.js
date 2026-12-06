// @ts-check
// Resolvedor por busca de Coroas (docs/jogos/coroas/PLANO.md, seção 5 e CR-05): conta as soluções de um tabuleiro
// até um limite. Busca linha a linha, com máscaras de bits para as colunas e as regiões usadas, a coluna da linha
// anterior (coroas encostadas ficam de fora) e as colunas em ordem crescente. A ordem é fixa: o resultado é sempre o
// mesmo. Corta o ramo em que uma região sem coroa já não tem casa nas linhas que restam.
// Puro, sem `node:crypto` e sem aleatório.

/**
 * @param {number} n tamanho do tabuleiro (até 10)
 * @param {readonly number[]} regioes região (0 a n − 1) de cada casa, em ordem de leitura
 * @param {number} [limite] para de contar ao chegar nele
 * @returns {{ total: number, solucoes: number[][] }} `solucoes[k][r]` = coluna da coroa na linha r
 */
export function contarSolucoes(n, regioes, limite = 2) {
  // perdidas[r]: regiões cuja última linha é anterior a r (se ainda sem coroa na linha r, não têm mais como receber).
  const ultimaLinha = new Array(n).fill(-1);
  for (let i = 0; i < n * n; i++) ultimaLinha[regioes[i]] = Math.max(ultimaLinha[regioes[i]], Math.floor(i / n));
  const perdidas = Array.from({ length: n + 1 }, (_, r) => ultimaLinha.reduce((m, ultima, g) => (ultima < r ? m | (1 << g) : m), 0));

  /** @type {number[][]} */
  const solucoes = [];
  const colunas = new Array(n).fill(0);

  /** @param {number} r @param {number} usadasCol @param {number} usadasReg @returns {boolean} true ao atingir o limite */
  const buscar = (r, usadasCol, usadasReg) => {
    if (r === n) {
      solucoes.push([...colunas]);
      return solucoes.length >= limite;
    }
    if (perdidas[r] & ~usadasReg) return false;
    for (let c = 0; c < n; c++) {
      if (usadasCol & (1 << c)) continue;
      if (r > 0 && Math.abs(colunas[r - 1] - c) <= 1) continue;
      const g = regioes[r * n + c];
      if (usadasReg & (1 << g)) continue;
      colunas[r] = c;
      if (buscar(r + 1, usadasCol | (1 << c), usadasReg | (1 << g))) return true;
    }
    return false;
  };

  buscar(0, 0, 0);
  return { total: solucoes.length, solucoes };
}
