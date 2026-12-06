// @ts-check
// Regras puras de Coroas (docs/jogos/coroas/PLANO.md, seção 4). As mesmas rodam no aparelho e no servidor.
// Vai para o navegador: não importa nada de api/. Só ES2020 (a lib do tsconfig.app.json).
// A solução nunca está aqui: com solução única, qualquer posição que cumpre as restrições é a solução (CR-03).
import { codigoDaFaixa } from '../diario/comunidade.js';

export const TAMANHO_MINIMO = 7;
export const TAMANHO_MAXIMO = 10;

/** Tempo mínimo plausível por tamanho, em ms: n − 4 segundos (CR-07). */
export const TEMPO_MINIMO_MS = Object.freeze({ 7: 3000, 8: 4000, 9: 5000, 10: 6000 });
/** Tempo máximo aceito: 24 horas. */
export const TEMPO_MAXIMO_MS = 24 * 60 * 60 * 1000;
/** Limites das faixas da comunidade, em segundos (CR-08): 17 faixas, a última aberta. */
export const LIMITES_S = Object.freeze([15, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1800, 2700, 3600]);

/**
 * @typedef {{ n: number, regioes: string }} ConteudoCoroas  `regioes`: n² letras (A a J), linha a linha
 * @typedef {{ coroas: number[], ms: number }} JogadaCoroas  `coroas[r]` = coluna da coroa na linha r
 * @typedef {{ coroas: number[], ms: number } | Record<string, never>} EstadoCoroas
 * @typedef {{ tipo: 'linha' | 'coluna' | 'regiao' | 'encostadas', indice: number, casas: number[] }} MotivoDeConflito
 *   `indice` começa em 0; em `encostadas` é a linha de cima do par
 */

/** Dia da semana de `dia` (AAAA-MM-DD), de 0 (domingo) a 6, em UTC ao meio-dia. @param {string} dia */
export function diaDaSemana(dia) {
  return new Date(`${dia}T12:00:00Z`).getUTCDay();
}

/**
 * Conteúdo válido: n de 7 a 10 e `regioes` com n² letras de A até a n-ésima, todas presentes.
 * @param {unknown} conteudo
 * @returns {conteudo is ConteudoCoroas}
 */
export function conteudoValido(conteudo) {
  if (typeof conteudo !== 'object' || conteudo === null) return false;
  const { n, regioes } = /** @type {{ n?: unknown, regioes?: unknown }} */ (conteudo);
  if (typeof n !== 'number' || !Number.isInteger(n) || n < TAMANHO_MINIMO || n > TAMANHO_MAXIMO) return false;
  if (typeof regioes !== 'string' || regioes.length !== n * n) return false;
  const vistas = new Set();
  for (let i = 0; i < regioes.length; i++) {
    const g = regioes.charCodeAt(i) - 65;
    if (g < 0 || g >= n) return false;
    vistas.add(g);
  }
  return vistas.size === n;
}

/** Região de cada casa, de 0 a n − 1, na ordem de leitura. @param {ConteudoCoroas} conteudo @returns {number[]} */
export function lerRegioes(conteudo) {
  return Array.from(conteudo.regioes, (ch) => ch.charCodeAt(0) - 65);
}

/**
 * Confere as restrições de uma posição completa: uma coroa por linha, por coluna e por região, sem coroas encostadas.
 * @param {ConteudoCoroas} conteudo @param {readonly number[]} coroas coluna da coroa em cada linha
 */
export function solucaoValida(conteudo, coroas) {
  const { n } = conteudo;
  if (!Array.isArray(coroas) || coroas.length !== n) return false;
  const regioes = lerRegioes(conteudo);
  const colunas = new Set();
  const grupos = new Set();
  for (let r = 0; r < n; r++) {
    const c = coroas[r];
    if (!Number.isInteger(c) || c < 0 || c >= n) return false;
    if (colunas.has(c)) return false;
    colunas.add(c);
    if (r > 0 && Math.abs(c - coroas[r - 1]) <= 1) return false;
    const g = regioes[r * n + c];
    if (grupos.has(g)) return false;
    grupos.add(g);
  }
  return true;
}

/**
 * Conflitos entre as coroas de um tabuleiro parcial (usada pela tela, CR-11): mesma linha, coluna ou região, ou
 * encostadas (inclusive na diagonal). `marcas` tem n² caracteres: `.` vazio, `x` marca e `c` coroa.
 * @param {ConteudoCoroas} conteudo @param {string} marcas
 * @returns {{ casas: number[], motivos: MotivoDeConflito[] }} `casas`: as casas em conflito, em ordem crescente
 */
export function conflitos(conteudo, marcas) {
  const { n } = conteudo;
  const regioes = lerRegioes(conteudo);
  /** @type {number[]} */
  const coroas = [];
  for (let i = 0; i < n * n; i++) if (marcas[i] === 'c') coroas.push(i);
  /** @type {MotivoDeConflito[]} */
  const motivos = [];
  /** @type {(tipo: 'linha' | 'coluna' | 'regiao', chave: (i: number) => number) => void} */
  const porGrupo = (tipo, chave) => {
    /** @type {Map<number, number[]>} */
    const grupos = new Map();
    for (const i of coroas) grupos.set(chave(i), [...(grupos.get(chave(i)) ?? []), i]);
    for (const [indice, casas] of [...grupos].sort((a, b) => a[0] - b[0])) if (casas.length > 1) motivos.push({ tipo, indice, casas });
  };
  porGrupo('linha', (i) => Math.floor(i / n));
  porGrupo('coluna', (i) => i % n);
  porGrupo('regiao', (i) => regioes[i]);
  for (let a = 0; a < coroas.length; a++) {
    for (let b = a + 1; b < coroas.length; b++) {
      const ra = Math.floor(coroas[a] / n);
      const rb = Math.floor(coroas[b] / n);
      // Só os pares na diagonal: o mesmo vizinho de linha ou coluna já é conflito de linha ou de coluna.
      if (Math.abs(ra - rb) === 1 && Math.abs((coroas[a] % n) - (coroas[b] % n)) === 1) {
        motivos.push({ tipo: 'encostadas', indice: Math.min(ra, rb), casas: [coroas[a], coroas[b]] });
      }
    }
  }
  const casas = [...new Set(motivos.flatMap((m) => m.casas))].sort((a, b) => a - b);
  return { casas, motivos };
}

/** @returns {EstadoCoroas} */
function estadoInicial() {
  return {};
}

/**
 * Aceita `{ coroas, ms }`: n colunas inteiras de 0 a n − 1 e o tempo em ms, inteiro de 0 a 24 h.
 * @param {unknown} bruta
 * @param {ConteudoCoroas} conteudo
 * @returns {JogadaCoroas | null}
 */
function lerJogada(bruta, conteudo) {
  if (!conteudoValido(conteudo)) return null;
  if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
  const { coroas, ms } = /** @type {{ coroas?: unknown, ms?: unknown }} */ (bruta);
  if (!Array.isArray(coroas) || coroas.length !== conteudo.n) return null;
  for (const c of coroas) if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c >= conteudo.n) return null;
  if (typeof ms !== 'number' || !Number.isInteger(ms) || ms < 0 || ms > TEMPO_MAXIMO_MS) return null;
  return { coroas: [...coroas], ms };
}

/**
 * @param {object} _estado
 * @param {object} jogadaLida
 * @param {ConteudoCoroas} conteudo
 * @returns {import('../diario/contrato.js').ResultadoAplicar}
 */
function aplicar(_estado, jogadaLida, conteudo) {
  const { coroas, ms } = /** @type {JogadaCoroas} */ (jogadaLida);
  if (!conteudoValido(conteudo) || !solucaoValida(conteudo, coroas)) return { ok: false, codigo: 'invalida' };
  const minimo = TEMPO_MINIMO_MS[/** @type {7 | 8 | 9 | 10} */ (conteudo.n)];
  if (ms < minimo) return { ok: false, codigo: 'tempo' };
  const s = Math.floor(ms / 1000);
  return { ok: true, estado: { coroas, ms }, fim: { codigo: codigoDaFaixa(LIMITES_S, s), valor: s }, ultimaAcao: 'resolveu' };
}

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = Object.freeze({
  versao: 1,
  maxJogadas: 1,
  estadoInicial,
  lerJogada,
  aplicar,
});
