// @ts-check
// Valores em reais do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, QC-10). Puro.
import { LIMITE_CENTAVOS } from './regras.js';

const FORMATO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Lê o que a pessoa digitou. Aceita `1234`, `1234,5`, `1.234,56` e `1234.56` (com ou sem "R$"). Um ponto seguido de 1 ou 2
 * dígitos no fim vale como vírgula decimal; ponto seguido de 3 dígitos é separador de milhar. Devolve centavos inteiros,
 * ou null se não for um valor positivo legível (mais de 2 casas, letras, sinal). Valor enorme vira `LIMITE_CENTAVOS + 1`,
 * para a tela poder dizer "acima do máximo".
 * @param {unknown} texto
 * @returns {number | null}
 */
export function lerReais(texto) {
  if (typeof texto !== 'string') return null;
  const s = texto.replace(/[\s ]/g, '').replace(/^R\$/i, '');
  /** @type {string} */
  let inteiro;
  /** @type {string} */
  let fracao = '';
  let m;
  if (/^\d+$/.test(s)) inteiro = s;
  else if ((m = /^(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})$/.exec(s))) { inteiro = m[1].replace(/\./g, ''); fracao = m[2]; }
  else if ((m = /^(\d+)\.(\d{1,2})$/.exec(s))) { inteiro = m[1]; fracao = m[2]; }
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) inteiro = s.replace(/\./g, '');
  else return null;
  inteiro = inteiro.replace(/^0+(?=\d)/, '');
  if (inteiro.length > 10) return LIMITE_CENTAVOS + 1;
  const centavos = Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'));
  if (centavos < 1) return null;
  return Math.min(centavos, LIMITE_CENTAVOS + 1);
}

/** "R$ 1.234,56" (com espaço inseparável, o do `Intl`). @param {number} centavos */
export function formatarReais(centavos) {
  return FORMATO.format(centavos / 100);
}

/**
 * O chute mais perto do preço e a distância dele, em %. Menos de 1% vira 'menos'; 0 centavos de diferença vira `exato`.
 * @param {readonly number[]} chutes
 * @param {number} preco
 * @returns {{ exato: true } | { exato: false, pct: number | 'menos', sentido: 'acima' | 'abaixo' } | null}
 */
export function distanciaDoMaisPerto(chutes, preco) {
  if (chutes.length === 0) return null;
  const perto = chutes.reduce((a, c) => (Math.abs(c - preco) < Math.abs(a - preco) ? c : a));
  const dif = Math.abs(perto - preco);
  if (dif === 0) return { exato: true };
  const pct = (dif * 100) / preco;
  return { exato: false, pct: pct < 1 ? 'menos' : Math.round(pct), sentido: perto > preco ? 'acima' : 'abaixo' };
}
