// @ts-check
// Gerador v1 de Coroas (docs/jogos/coroas/PLANO.md, seção 5.2 e CR-04): a partir da semente do dia, sorteia a posição
// das coroas, cresce as regiões a partir delas e ajusta até a solução ser única; depois filtra por qualidade
// (no máximo 1 região de 1 casa e resolvível por dedução, sem chute).
// Determinístico: só `criarAleatorio` (SHA-256 da semente) e inteiros. Nada de Math.random, relógio ou ordem de chaves.
// A v1 é imutável (CR-02). Dependem dela, e não podem mudar: `criarAleatorio` e `sementeDoDia` da base, a tabela de
// tamanhos daqui, a ordem de busca de `contarSolucoes` (decide qual é "a outra solução"), as regras de `deduzir` e
// `diaDaSemana`. Para mudar qualquer um deles, copie para um arquivo da v2 e acrescente a versão em jogo.js com `desde`
// num dia futuro (docs/jogos/adr-008-coroas.md).
import { criarAleatorio } from '../diario/aleatorio.js';
import { diaDaSemana } from '../../../../src/jogos/coroas/regras.js';
import { contarSolucoes } from './resolvedor.js';
import { deduzir } from './deducao.js';

/** Tamanho do tabuleiro da v1 pelo dia da semana, indexado por `getUTCDay()` (CR-01): domingo é 0. Parte da v1: não muda. */
export const TAMANHO_V1_POR_DIA = Object.freeze([10, 7, 7, 8, 8, 9, 9]);

/** @param {string} dia */
export const tamanhoV1DoDia = (dia) => TAMANHO_V1_POR_DIA[diaDaSemana(dia)];

export const MAX_TENTATIVAS = 300;
export const MAX_AJUSTES = 300;

/** @typedef {{ versao: number, n: number, regioes: string, solucao: number[] }} TabuleiroCoroas */
/** @typedef {ReturnType<typeof criarAleatorio>} Aleatorio */

/**
 * Vizinhas por lado (cima, baixo, esquerda, direita), nesta ordem.
 * @param {number} n @param {number} i @returns {number[]}
 */
export function vizinhasDeLado(n, i) {
  const r = Math.floor(i / n);
  const c = i % n;
  /** @type {number[]} */
  const v = [];
  if (r > 0) v.push(i - n);
  if (r < n - 1) v.push(i + n);
  if (c > 0) v.push(i - 1);
  if (c < n - 1) v.push(i + 1);
  return v;
}

/**
 * Posição das coroas: busca com volta atrás, linha a linha, com a ordem das colunas sorteada. Toda coluna é usada
 * uma vez, e linhas seguidas não têm colunas a 1 de distância.
 * @param {number} n @param {Aleatorio} a @returns {number[]}
 */
function plantarCoroas(n, a) {
  const colunas = new Array(n).fill(0);
  const usadas = new Array(n).fill(false);
  const todas = Array.from({ length: n }, (_, c) => c);
  /** @param {number} r */
  const ir = (r) => {
    if (r === n) return true;
    for (const c of a.embaralhar(todas)) {
      if (usadas[c] || (r > 0 && Math.abs(colunas[r - 1] - c) <= 1)) continue;
      colunas[r] = c;
      usadas[c] = true;
      if (ir(r + 1)) return true;
      usadas[c] = false;
    }
    return false;
  };
  if (!ir(0)) throw new Error('Coroas: sem posição para as coroas.');
  return colunas;
}

/**
 * Regiões crescidas a partir das coroas plantadas: sorteia uma casa da fronteira (casas sem região ao lado de alguma
 * região, em ordem de leitura) e uma das regiões vizinhas dela (sem repetir, em ordem fixa).
 * @param {number} n @param {readonly number[]} coroas @param {Aleatorio} a @returns {number[]}
 */
function crescerRegioes(n, coroas, a) {
  const regioes = new Array(n * n).fill(-1);
  coroas.forEach((c, r) => { regioes[r * n + c] = r; });
  for (let faltam = n * n - n; faltam > 0; faltam--) {
    /** @type {number[]} */
    const fronteira = [];
    for (let i = 0; i < n * n; i++) {
      if (regioes[i] === -1 && vizinhasDeLado(n, i).some((j) => regioes[j] !== -1)) fronteira.push(i);
    }
    const i = fronteira[a.inteiro(fronteira.length)];
    const opcoes = [...new Set(vizinhasDeLado(n, i).map((j) => regioes[j]).filter((g) => g !== -1))];
    regioes[i] = opcoes[a.inteiro(opcoes.length)];
  }
  return regioes;
}

/**
 * Casas que mudam de região junto com `i` quando ele sai da região `g`: o próprio `i` e todo pedaço de `g` que
 * ficaria separado da casa da coroa plantada. Assim a região de origem continua ligada, e o destino também (cada
 * pedaço encosta em `i`, que encosta no destino).
 * @param {number} n @param {readonly number[]} regioes @param {number} i @param {ReadonlySet<number>} plantadas
 * @returns {number[]}
 */
function casasQueAcompanham(n, regioes, i, plantadas) {
  const g = regioes[i];
  const restantes = [];
  for (let j = 0; j < n * n; j++) if (regioes[j] === g && j !== i) restantes.push(j);
  const ancora = restantes.find((j) => plantadas.has(j));
  if (ancora === undefined) return [];
  const mantidas = new Set([ancora]);
  const pilha = [ancora];
  while (pilha.length > 0) {
    const j = /** @type {number} */ (pilha.pop());
    for (const k of vizinhasDeLado(n, j)) {
      if (k !== i && regioes[k] === g && !mantidas.has(k)) {
        mantidas.add(k);
        pilha.push(k);
      }
    }
  }
  return [i, ...restantes.filter((j) => !mantidas.has(j))];
}

/**
 * Ajusta as regiões até a solução plantada ser a única. Se há outra solução, move para uma região vizinha uma casa
 * dela que não é coroa plantada (com os pedaços que se soltariam da região de origem). Devolve false se nenhum
 * ajuste resolve.
 * @param {number} n @param {number[]} regioes alterado no lugar @param {readonly number[]} coroas @param {Aleatorio} a
 */
function ajustarAteSerUnica(n, regioes, coroas, a) {
  const plantadas = new Set(coroas.map((c, r) => r * n + c));
  for (let ajuste = 0; ajuste < MAX_AJUSTES; ajuste++) {
    const { total, solucoes } = contarSolucoes(n, regioes, 2);
    if (total === 1) return true;
    const outra = solucoes.find((s) => s.some((c, r) => c !== coroas[r]));
    if (!outra) return true;
    const candidatas = a.embaralhar(outra.map((c, r) => r * n + c).filter((i) => !plantadas.has(i)));
    let moveu = false;
    for (const i of candidatas) {
      const destinos = [...new Set(vizinhasDeLado(n, i).map((j) => regioes[j]).filter((g) => g !== regioes[i]))];
      if (destinos.length === 0) continue;
      const mover = casasQueAcompanham(n, regioes, i, plantadas);
      const destino = a.embaralhar(destinos)[0];
      for (const j of mover) regioes[j] = destino;
      moveu = true;
      break;
    }
    if (!moveu) return false;
  }
  return false;
}

/** Quantas regiões têm uma só casa. @param {number} n @param {readonly number[]} regioes */
export function regioesDeUmaCasa(n, regioes) {
  const contagem = new Array(n).fill(0);
  for (const g of regioes) contagem[g]++;
  return contagem.filter((x) => x === 1).length;
}

/**
 * Letras A, B, … na ordem em que as regiões aparecem na leitura.
 * @param {readonly number[]} regioes @returns {string}
 */
function renomear(regioes) {
  /** @type {Map<number, string>} */
  const letras = new Map();
  let texto = '';
  for (const g of regioes) {
    if (!letras.has(g)) letras.set(g, String.fromCharCode(65 + letras.size));
    texto += letras.get(g);
  }
  return texto;
}

/**
 * Gerador v1. Lança erro (o motor responde `indisponivel`) se esgotar as tentativas.
 * @param {Buffer} semente semente do dia (32 bytes)
 * @param {{ dia: string }} info
 * @returns {TabuleiroCoroas}
 */
export function gerarV1(semente, { dia }) {
  const n = tamanhoV1DoDia(dia);
  const a = criarAleatorio(semente);
  for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
    const coroas = plantarCoroas(n, a);
    const regioes = crescerRegioes(n, coroas, a);
    if (!ajustarAteSerUnica(n, regioes, coroas, a)) continue;
    if (regioesDeUmaCasa(n, regioes) > 1) continue;
    if (!deduzir(n, regioes, { kMax: 3 }).resolvido) continue;
    return { versao: 1, n, regioes: renomear(regioes), solucao: coroas };
  }
  throw new Error('Coroas: tentativas esgotadas.');
}
