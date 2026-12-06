// @ts-check
// Emojionário (docs/jogos/emojionario/PLANO.md): jogo diário pronto.
import { TEXTOS } from './textos.js';

/** @type {import('../diario/contrato.js').MetaJogoDiario} */
export const META = Object.freeze({
  slug: 'emojionario', titulo: 'Emojionário', resumo: TEXTOS.resumo, grupo: 'brasil', icone: 'Smile', pronto: true,
});
