// @ts-check
// Temperatura de um palpite pela posição (docs/jogos/termometro/PLANO.md, TM-12): rótulo, emoji e largura da barra.
// Pura. A cor sozinha nunca é o sinal: o rótulo e a posição sempre aparecem junto.
import { TEMPERATURAS } from './regras.js';

/** Rótulo de cada temperatura, em português. */
export const ROTULOS = Object.freeze({
  acertou: 'Acertou',
  fervendo: 'Fervendo',
  'muito-quente': 'Muito quente',
  quente: 'Quente',
  morno: 'Morno',
  frio: 'Frio',
  gelado: 'Gelado',
});

/** Emoji de cada temperatura no texto de compartilhar (o acerto não entra na contagem). */
export const EMOJIS = Object.freeze({
  acertou: '🎯',
  fervendo: '🟥',
  'muito-quente': '🟧',
  quente: '🟨',
  morno: '🟩',
  frio: '🟦',
  gelado: '⬜',
});

/**
 * Id da temperatura de uma posição (1 é a palavra secreta).
 * @param {number} posicao
 * @returns {keyof typeof ROTULOS}
 */
export function temperaturaDa(posicao) {
  const faixa = TEMPERATURAS.find((t) => posicao <= t.ate) ?? TEMPERATURAS[TEMPERATURAS.length - 1];
  return /** @type {keyof typeof ROTULOS} */ (faixa.id);
}

/** Rótulo da temperatura de uma posição. @param {number} posicao */
export const rotuloDaPosicao = (posicao) => ROTULOS[temperaturaDa(posicao)];

/**
 * Largura da barra, de 3 a 100 (%), em escala logarítmica: a posição 1 enche a barra e a última deixa só uma marca.
 * @param {number} posicao @param {number} total
 */
export function larguraDaBarra(posicao, total) {
  if (!Number.isFinite(posicao) || !Number.isFinite(total) || total < 2 || posicao <= 1) return 100;
  const p = Math.min(posicao, total);
  const fracao = 1 - Math.log(p) / Math.log(total);
  return Math.max(3, Math.min(100, Math.round(fracao * 100)));
}
