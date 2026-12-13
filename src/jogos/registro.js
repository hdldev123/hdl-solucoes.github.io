// @ts-check
// Registro de minigames (C8). Um jogo novo = uma entrada aqui + uma pasta em src/jogos/<slug>/.
// Os 8 jogos diários entram como vagas pré-declaradas (docs/jogos/diario/PLANO.md, D-03 e seção 4.9):
// cada um traz o próprio meta.js, e este arquivo nunca muda por causa deles. Sem React: o Node o lê nos testes e no build.
import { ROTAS } from './disco-de-ouro/contrato.js';
import { TEXTOS } from './disco-de-ouro/textos.js';
import { ROTAS as ROTAS_PA, CHAVES_LOCAIS as CHAVES_PA } from './primeiro-acorde/contrato.js';
import { TEXTOS as TEXTOS_PA } from './primeiro-acorde/textos.js';
import { JOGOS_DIARIOS, rotaDoJogo, chaveLocal } from './diario/contrato.js';
import { META as META_PANELINHAS } from './panelinhas/meta.js';
import { META as META_EMOJIONARIO } from './emojionario/meta.js';
import { META as META_QUANTO_CUSTAVA } from './quanto-custava/meta.js';
import { META as META_RUMO_CERTO } from './rumo-certo/meta.js';
import { META as META_COROAS } from './coroas/meta.js';
import { META as META_TARJA_PRETA } from './tarja-preta/meta.js';
import { META as META_COLMEIA } from './colmeia/meta.js';
import { META as META_TERMOMETRO } from './termometro/meta.js';

/**
 * @typedef {{
 *   slug: string, titulo: string, resumo: string, rota: string, grupo: import('./diario/contrato.js').Grupo, icone: string,
 *   diario: boolean, estreiaConjunta: boolean, inicio?: string | null, pronto: boolean, chaveHistorico: string | null, status: 'disponivel' | 'em-breve',
 * }} Minigame
 */

/** @param {import('./diario/contrato.js').MetaJogoDiario} meta @returns {Minigame} */
function jogoDiario(meta) {
  return {
    slug: meta.slug,
    titulo: meta.titulo,
    resumo: meta.resumo,
    rota: rotaDoJogo(meta.slug),
    grupo: meta.grupo,
    icone: meta.icone,
    diario: true,
    estreiaConjunta: true,
    inicio: meta.inicio ?? null,
    pronto: meta.pronto,
    chaveHistorico: chaveLocal(JOGOS_DIARIOS[/** @type {keyof typeof JOGOS_DIARIOS} */ (meta.slug)], 'historico'),
    status: meta.pronto ? 'disponivel' : 'em-breve',
  };
}

/** Na ordem do hub (D-22): Música, Palavras, Brasil e cultura, Lógica. @type {Minigame[]} */
export const JOGOS = [
  {
    slug: 'disco-de-ouro', titulo: TEXTOS.jogo.nome, resumo: TEXTOS.jogo.resumo, rota: ROTAS.jogo, grupo: 'musica', icone: 'Disc3',
    diario: false, estreiaConjunta: false, pronto: true, chaveHistorico: null, status: 'disponivel',
  },
  {
    slug: 'primeiro-acorde', titulo: TEXTOS_PA.jogo.nome, resumo: TEXTOS_PA.jogo.resumo, rota: ROTAS_PA.jogo, grupo: 'musica', icone: 'AudioLines',
    diario: false, estreiaConjunta: false, pronto: true, chaveHistorico: CHAVES_PA.historico, status: 'disponivel',
  },
  jogoDiario(META_PANELINHAS),
  jogoDiario(META_COLMEIA),
  jogoDiario(META_TERMOMETRO),
  jogoDiario(META_TARJA_PRETA),
  jogoDiario(META_QUANTO_CUSTAVA),
  jogoDiario(META_RUMO_CERTO),
  jogoDiario(META_EMOJIONARIO),
  jogoDiario(META_COROAS),
];

/** Jogos com `pronto: true`: os que têm rota e tela. */
export const JOGOS_PRONTOS = JOGOS.filter((jogo) => jogo.pronto);
