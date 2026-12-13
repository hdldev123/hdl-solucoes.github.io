// @ts-check
// Gerador v1 de Colmeia (docs/jogos/colmeia/PLANO.md, seção 7.2 e CM-06): a partir da semente do dia, sorteia um pangrama
// escolhível do dicionário e a letra central, e aceita o dia se houver de 20 a 70 palavras.
// Determinístico: só `criarAleatorio` (SHA-256 da semente) e inteiros. Nada de Math.random, relógio, localeCompare nem
// ordem de chaves de objeto; a ordem das palavras é a do dicionário (comparação simples de textos).
// A v1 é imutável (CM-07): dicionário e algoritmo valem juntos. Para mudar qualquer um deles, copie para a v2 e acrescente a
// versão em jogo.js com `desde` num dia futuro (docs/jogos/adr-010-colmeia.md).
import { createHash } from 'node:crypto';
import { criarAleatorio } from '../diario/aleatorio.js';
import { chaveDe, mascaraDe } from '../../../../src/jogos/colmeia/letras.js';
import { DICIONARIO_V1 } from './dicionario.gerado.js';

export const MIN_PALAVRAS_DIA = 20;
export const MAX_PALAVRAS_DIA = 70;
export const MAX_TENTATIVAS = 300;

/** @typedef {{ formas: string[], masks: Int32Array, pangramas: number[] }} DicionarioPreparado */
/** @type {DicionarioPreparado | null} */
let preparado = null;

/**
 * Lê o dicionário uma vez por instância: forma, máscara e a lista dos pangramas escolhíveis. Confere o SHA-256 do texto,
 * para um dicionário mexido à mão nunca gerar dia.
 * @returns {DicionarioPreparado}
 */
export function prepararDicionario() {
  if (preparado) return preparado;
  const { texto, sha256, total } = DICIONARIO_V1;
  if (createHash('sha256').update(texto, 'utf8').digest('hex') !== sha256) throw new Error('Colmeia: dicionário não confere com o SHA-256.');
  const linhas = texto.split('\n');
  if (linhas.length !== total) throw new Error('Colmeia: total do dicionário não confere.');
  const formas = new Array(linhas.length);
  const masks = new Int32Array(linhas.length);
  /** @type {number[]} */
  const pangramas = [];
  for (let i = 0; i < linhas.length; i++) {
    const escolhivel = linhas[i][0] === '*';
    formas[i] = escolhivel ? linhas[i].slice(1) : linhas[i];
    masks[i] = mascaraDe(chaveDe(formas[i]));
    if (escolhivel) pangramas.push(i);
  }
  preparado = { formas, masks, pangramas };
  return preparado;
}

/** Só para os testes: força a próxima chamada a ler o dicionário de novo. */
export function _limparDicionarioPreparado() {
  preparado = null;
}

/**
 * Sorteia o dia. `tentativas` conta os sorteios feitos (só para medir).
 * @param {Buffer} semente
 * @returns {{ conteudo: { versao: 1, letras: string, centro: string, palavras: string[] }, tentativas: number }}
 */
export function sortearDia(semente) {
  const { formas, masks, pangramas } = prepararDicionario();
  const a = criarAleatorio(semente);
  for (let t = 1; t <= MAX_TENTATIVAS; t++) {
    const p = pangramas[a.inteiro(pangramas.length)];
    const m = masks[p];
    /** @type {number[]} */
    const letras = [];
    for (let i = 0; i < 26; i++) if ((m >> i) & 1) letras.push(i);
    if (letras.length !== 7) throw new Error('Colmeia: pangrama com número de letras inesperado.');
    const centro = letras[a.inteiro(7)];
    /** @type {string[]} */
    const validas = [];
    for (let i = 0; i < masks.length; i++) {
      const w = masks[i];
      if ((w & ~m) === 0 && ((w >> centro) & 1) === 1) validas.push(formas[i]);
    }
    if (validas.length < MIN_PALAVRAS_DIA || validas.length > MAX_PALAVRAS_DIA) continue;
    return {
      conteudo: {
        versao: 1,
        letras: letras.map((i) => String.fromCharCode(97 + i)).join(''),
        centro: String.fromCharCode(97 + centro),
        palavras: validas,
      },
      tentativas: t,
    };
  }
  throw new Error('Colmeia: nenhum sorteio coube na faixa de palavras.');
}

/**
 * Dia gerado pela v1.
 * @param {Buffer} semente
 */
export function gerarV1(semente) {
  return sortearDia(semente).conteudo;
}

