// @ts-check
// Imagem 9:16 do resultado da Panelinhas para stories, status e Facebook: a grade de cores das tentativas, grande.
// Sem spoiler: nenhuma palavra nem tema dos grupos, só a cor do nível de cada palavra tocada.
import { LARGURA, MARGEM, caminhoArredondado } from '../compartilhar/cartaz.js';
import {
  TEMAS_DIARIOS, Y_DIARIO, blocoComSombra, comunidadeDaImagem, desenharApoio, desenharEyebrow, desenharHeroi, desenharNoFundo,
  montarImagemDiaria, plural,
} from '../compartilhar/cartaz-diario.js';
import { gruposAchados, niveisDaJogada } from './compartilhar.js';
import { MAX_ERROS } from './regras.js';

const TEMA = TEMAS_DIARIOS.panelinhas;
/** Cores dos níveis (as mesmas da tela do jogo). */
export const CORES_DOS_NIVEIS = Object.freeze({ 1: '#F9DF6D', 2: '#A0C35A', 3: '#B0C4EF', 4: '#BA81C5' });

/**
 * @typedef {{
 *   numero: number, tentativas: number[][], venceu: boolean, erros: number, achados: number,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemPanelinhas
 */

/** @param {DadosImagemPanelinhas} d */
export function frasesDaImagem({ venceu, erros, achados, tentativas }) {
  if (venceu) {
    return {
      eyebrow: 'Achei os 4 grupos',
      heroi: erros === 0 ? 'Sem erro.' : `${plural(erros, 'erro', 'erros')}.`,
      apoio: erros === 0 ? 'As 16 palavras no lugar, de primeira.' : `${tentativas.length} tentativas para fechar a grade.`,
      pergunta: 'Você acha os 4 grupos?',
    };
  }
  return {
    eyebrow: `Achei ${achados} de 4 grupos`,
    heroi: achados >= 2 ? 'Por pouco.' : 'Não foi hoje.',
    apoio: 'Os 4 erros chegaram antes da grade.',
    pergunta: 'Você acharia os 4 grupos?',
  };
}

/** @param {DadosImagemPanelinhas} d */
export function textoAlternativo(d) {
  const situacao = d.venceu ? (d.erros === 0 ? 'achei os 4 grupos sem erro' : `achei os 4 grupos com ${plural(d.erros, 'erro', 'erros')}`) : `achei ${d.achados} de 4 grupos`;
  return `Imagem da Panelinhas #${d.numero}: ${situacao}.`;
}

/**
 * Grade das tentativas: uma fileira de 4 blocos por tentativa, na cor do nível de cada palavra.
 * @param {CanvasRenderingContext2D} ctx @param {number[][]} tentativas @param {number} topo @param {number} base
 */
function desenharGrade(ctx, tentativas, topo, base) {
  const linhas = Math.max(1, tentativas.length);
  const espaco = 16;
  const altura = Math.min(108, (base - topo - espaco * (linhas - 1)) / linhas);
  const largura = (LARGURA - MARGEM * 2 - espaco * 3) / 4;
  const total = linhas * altura + (linhas - 1) * espaco;
  let y = topo + (base - topo - total) / 2;
  for (const t of tentativas) {
    for (let i = 0; i < 4; i++) {
      const nivel = /** @type {1 | 2 | 3 | 4} */ (t[i]);
      const x = MARGEM + i * (largura + espaco);
      blocoComSombra(ctx, x, y, largura, altura, 14, CORES_DOS_NIVEIS[nivel] ?? TEMA.linha, TEMA.sobreDestaque, 8);
    }
    y += altura + espaco;
  }
}

/** @param {DadosImagemPanelinhas} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  return montarImagemDiaria({
    tema: TEMA, slug: 'panelinhas', titulo: 'Panelinhas', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      // Quatro blocos gigantes girados no canto, no tom do papel.
      desenharNoFundo(ctx, 930, 470, 14, (c) => {
        for (const [dx, dy] of [[-250, -250], [10, -250], [-250, 10], [10, 10]]) {
          caminhoArredondado(c, dx, dy, 240, 240, 28);
          c.fillStyle = TEMA.papel2;
          c.fill();
        }
      });
      desenharEyebrow(ctx, f.eyebrow, d.venceu ? TEMA.destaque : TEMA.alerta);
      desenharHeroi(ctx, f.heroi, MARGEM, 600, { cor: TEMA.tinta, maximo: 190 });
      desenharApoio(ctx, f.apoio, TEMA.suave, 668);
      desenharGrade(ctx, d.tentativas, 712, Y_DIARIO.numeros - 34);
    },
  });
}

/**
 * Dados da imagem a partir da partida: o nível de cada palavra tocada, nunca a palavra.
 * @param {{ numero: number, conteudo: import('./regras.js').ConteudoPanelinhas, jogadas: unknown[], fim: import('../diario/contrato.js').FimDePartida }} ctx
 * @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemPanelinhas}
 */
export function dadosDaImagem({ numero, conteudo, jogadas, fim }, extras) {
  const tentativas = jogadas.map((j) => niveisDaJogada(conteudo, j)).filter((n) => n.length === 4);
  const venceu = fim.codigo !== 'x';
  return {
    numero,
    tentativas,
    venceu,
    erros: venceu ? (fim.valor ?? Number(fim.codigo)) : MAX_ERROS,
    achados: gruposAchados(tentativas),
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { vitorias: 'fecharam a grade hoje' }),
  };
}

/**
 * Gerador e texto alternativo para a casca (prop `imagemCompartilhar`).
 * @param {Parameters<typeof dadosDaImagem>[0]} ctx @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 */
export function imagemDoResultado(ctx, extras) {
  const d = dadosDaImagem(ctx, extras);
  return d ? { gerar: () => gerarImagem(d), alt: textoAlternativo(d) } : null;
}
