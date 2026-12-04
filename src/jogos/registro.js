// @ts-check
// Registro de minigames (C8). Um jogo novo = uma entrada aqui + uma pasta em src/jogos/<slug>/.
import { ROTAS } from './disco-de-ouro/contrato.js';
import { TEXTOS } from './disco-de-ouro/textos.js';
import { ROTAS as ROTAS_PA } from './primeiro-acorde/contrato.js';
import { TEXTOS as TEXTOS_PA } from './primeiro-acorde/textos.js';

/** @typedef {{ slug: string, titulo: string, resumo: string, rota: string, status: 'disponivel' | 'em-breve' }} Minigame */

/** @type {Minigame[]} */
export const JOGOS = [
  { slug: 'disco-de-ouro', titulo: TEXTOS.jogo.nome, resumo: TEXTOS.jogo.resumo, rota: ROTAS.jogo, status: 'disponivel' },
  { slug: 'primeiro-acorde', titulo: TEXTOS_PA.jogo.nome, resumo: TEXTOS_PA.jogo.resumo, rota: ROTAS_PA.jogo, status: 'disponivel' },
];
