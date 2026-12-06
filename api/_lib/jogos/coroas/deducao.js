// @ts-check
// Resolvedor por dedução de Coroas (docs/jogos/coroas/PLANO.md, seção 5.3 e CR-05): usa só raciocínio de quem joga,
// sem chute. Regras corretas, aplicadas em ordem até nada mudar:
//   D1  única casa: linha, coluna ou região sem coroa e com uma só casa candidata recebe a coroa;
//   D2  ataque: sai a candidata cuja coroa eliminaria todas as candidatas de outro grupo;
//   D3  confinamento k (k de 1 a kMax): k regiões cujas candidatas ficam em k linhas (ou colunas) liberam as outras
//       casas dessas linhas; e k linhas (ou colunas) cujas candidatas ficam em k regiões liberam as outras casas
//       dessas regiões.
// Se as n coroas saem, a solução é única (cada passo é uma consequência necessária). Puro, sem aleatório.

/**
 * Subconjuntos de tamanho k de `lista`, em ordem fixa.
 * @param {readonly number[]} lista @param {number} k @returns {number[][]}
 */
function subconjuntos(lista, k) {
  /** @type {number[][]} */
  const saida = [];
  /** @type {number[]} */
  const atual = [];
  /** @param {number} ini */
  const ir = (ini) => {
    if (atual.length === k) {
      saida.push([...atual]);
      return;
    }
    for (let x = ini; x < lista.length; x++) {
      atual.push(lista[x]);
      ir(x + 1);
      atual.pop();
    }
  };
  ir(0);
  return saida;
}

/**
 * @param {number} n tamanho do tabuleiro
 * @param {readonly number[]} regioes região (0 a n − 1) de cada casa
 * @param {{ kMax?: number }} [opcoes] `kMax`: maior k do confinamento (padrão 3)
 * @returns {{ resolvido: boolean, coroas: number[] | null, passos: number, regraMax: number }}
 *   `coroas[r]` = coluna da coroa na linha r (só se resolvido); `regraMax`: 1 = D1 e D2, 1 + k = confinamento k
 */
export function deduzir(n, regioes, { kMax = 3 } = {}) {
  const total = n * n;
  /** @type {boolean[]} */
  const candidata = new Array(total).fill(true);
  /** @type {boolean[]} */
  const coroa = new Array(total).fill(false);

  // Grupos: 0..n−1 linhas, n..2n−1 colunas, 2n..3n−1 regiões.
  /** @type {number[][]} */
  const grupos = [];
  for (let r = 0; r < n; r++) grupos.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) grupos.push(Array.from({ length: n }, (_, r) => r * n + c));
  for (let g = 0; g < n; g++) grupos.push(Array.from({ length: total }, (_, i) => i).filter((i) => regioes[i] === g));
  const linhaDe = (/** @type {number} */ i) => Math.floor(i / n);
  const colunaDe = (/** @type {number} */ i) => i % n;

  // O que uma coroa em i elimina: a linha, a coluna, a região e as 8 vizinhas (menos a própria casa).
  /** @type {Set<number>[]} */
  const alcance = Array.from({ length: total }, (_, i) => {
    const eliminadas = new Set([...grupos[linhaDe(i)], ...grupos[n + colunaDe(i)], ...grupos[2 * n + regioes[i]]]);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = linhaDe(i) + dr;
        const c = colunaDe(i) + dc;
        if (r >= 0 && r < n && c >= 0 && c < n) eliminadas.add(r * n + c);
      }
    }
    eliminadas.delete(i);
    return eliminadas;
  });

  let colocadas = 0;
  let passos = 0;
  let regraMax = 0;
  const resposta = () => {
    const resolvido = colocadas === n;
    const coroas = resolvido ? Array.from({ length: n }, (_, r) => grupos[r].findIndex((i) => coroa[i])) : null;
    return { resolvido, coroas, passos, regraMax };
  };
  /** @param {number} i */
  const colocar = (i) => {
    coroa[i] = true;
    candidata[i] = false;
    for (const j of alcance[i]) candidata[j] = false;
    colocadas++;
    passos++;
  };
  /** Grupo ainda sem coroa. @param {number} g */
  const aberto = (g) => !grupos[g].some((i) => coroa[i]);
  /** Elimina as candidatas de `casas` que `cond` aceita; devolve se mudou algo. @param {readonly number[]} casas @param {(i: number) => boolean} cond */
  const eliminar = (casas, cond) => {
    let mudou = false;
    for (const i of casas) {
      if (candidata[i] && cond(i)) {
        candidata[i] = false;
        mudou = true;
      }
    }
    if (mudou) passos++;
    return mudou;
  };

  for (let volta = 0; volta < 1000; volta++) {
    // D1: única casa. Grupo aberto sem candidata é contradição.
    let mudou = false;
    for (let g = 0; g < grupos.length; g++) {
      if (!aberto(g)) continue;
      const cs = grupos[g].filter((i) => candidata[i]);
      if (cs.length === 0) return resposta();
      if (cs.length === 1) {
        colocar(cs[0]);
        regraMax = Math.max(regraMax, 1);
        mudou = true;
      }
    }
    if (colocadas === n) return resposta();
    if (mudou) continue;

    // D2: ataque.
    for (let i = 0; i < total && !mudou; i++) {
      if (!candidata[i]) continue;
      for (let g = 0; g < grupos.length; g++) {
        if (!aberto(g) || grupos[g].includes(i)) continue;
        if (grupos[g].every((x) => !candidata[x] || alcance[i].has(x))) {
          candidata[i] = false;
          passos++;
          regraMax = Math.max(regraMax, 1);
          mudou = true;
          break;
        }
      }
    }
    if (mudou) continue;

    // D3: confinamento.
    const regioesAbertas = Array.from({ length: n }, (_, g) => 2 * n + g).filter(aberto);
    const linhasAbertas = Array.from({ length: n }, (_, r) => r).filter(aberto);
    const colunasAbertas = Array.from({ length: n }, (_, c) => n + c).filter(aberto);
    for (let k = 1; k <= kMax && !mudou; k++) {
      for (const [eixo, linhas] of /** @type {[(i: number) => number, number[]][]} */ ([[linhaDe, linhasAbertas], [colunaDe, colunasAbertas]])) {
        // k regiões confinadas a k linhas (ou colunas).
        for (const S of subconjuntos(regioesAbertas, k)) {
          const faixas = new Set(S.flatMap((g) => grupos[g].filter((i) => candidata[i]).map(eixo)));
          if (faixas.size !== k) continue;
          const regiaoDoS = new Set(S.map((g) => g - 2 * n));
          if (eliminar(Array.from({ length: total }, (_, i) => i), (i) => faixas.has(eixo(i)) && !regiaoDoS.has(regioes[i]))) {
            regraMax = Math.max(regraMax, 1 + k);
            mudou = true;
            break;
          }
        }
        if (mudou) break;
        // k linhas (ou colunas) confinadas a k regiões.
        for (const S of subconjuntos(linhas, k)) {
          const rs = new Set(S.flatMap((g) => grupos[g].filter((i) => candidata[i]).map((i) => regioes[i])));
          if (rs.size !== k) continue;
          const faixasDoS = new Set(S.map((g) => (g >= n ? g - n : g)));
          if (eliminar(Array.from({ length: total }, (_, i) => i), (i) => rs.has(regioes[i]) && !faixasDoS.has(eixo(i)))) {
            regraMax = Math.max(regraMax, 1 + k);
            mudou = true;
            break;
          }
        }
        if (mudou) break;
      }
    }
    if (!mudou) return resposta();
  }
  return resposta();
}
