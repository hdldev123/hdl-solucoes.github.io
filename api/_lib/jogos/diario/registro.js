// @ts-check
// Registro dos jogos diários no servidor (docs/jogos/diario/PLANO.md, seção 4.9). Imports literais, um por vaga:
// o bundler da Vercel só empacota o que enxerga, então nada de import() montado nem de leitura de arquivo.
import { reportarErro } from '../../monitoramento.js';
import { criarRotasDiarias } from './motor.js';
import { validarDefinicao } from './definicao.js';
import JOGO_PANELINHAS from '../panelinhas/jogo.js';
import JOGO_EMOJIONARIO from '../emojionario/jogo.js';
import JOGO_QUANTO_CUSTAVA from '../quanto-custava/jogo.js';
import JOGO_RUMO_CERTO from '../rumo-certo/jogo.js';
import JOGO_COROAS from '../coroas/jogo.js';
import JOGO_TARJA_PRETA from '../tarja-preta/jogo.js';
import JOGO_COLMEIA from '../colmeia/jogo.js';
import JOGO_TERMOMETRO from '../termometro/jogo.js';

/** Definições por slug; `null` = vaga ainda sem jogo. @type {Record<string, import('./definicao.js').DefinicaoJogoDiario | null>} */
export const DEFINICOES_DIARIAS = Object.freeze({
  panelinhas: JOGO_PANELINHAS,
  emojionario: JOGO_EMOJIONARIO,
  'quanto-custava': JOGO_QUANTO_CUSTAVA,
  'rumo-certo': JOGO_RUMO_CERTO,
  coroas: JOGO_COROAS,
  'tarja-preta': JOGO_TARJA_PRETA,
  colmeia: JOGO_COLMEIA,
  termometro: JOGO_TERMOMETRO,
});

/**
 * Rotas (desafio, resultado, comunidade) de cada jogo com definição válida. Vaga vazia fica de fora; definição
 * inválida também, com log, sem derrubar os outros.
 * @param {Record<string, import('./definicao.js').DefinicaoJogoDiario | null>} [definicoes]
 * @returns {Record<string, ReturnType<typeof criarRotasDiarias>>}
 */
export function rotasDosJogosDiarios(definicoes = DEFINICOES_DIARIAS) {
  /** @type {Record<string, ReturnType<typeof criarRotasDiarias>>} */
  const rotas = {};
  for (const [slug, def] of Object.entries(definicoes)) {
    if (!def) continue;
    const v = validarDefinicao(def);
    if (!v.ok || def.slug !== slug) {
      console.error(`[jogos-diarios] ${slug}: definição inválida`);
      reportarErro('O jogo está fora do ar: definição inválida.', { origem: `jogos:${slug}` });
      continue;
    }
    rotas[slug] = criarRotasDiarias(def);
  }
  return rotas;
}
