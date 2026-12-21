// @ts-check
// Imagem 9:16 do resultado de Colmeia: o nível enorme, a régua dos 10 níveis em favos e a colmeia do jogo com o percentual
// no favo central. Sem spoiler: nenhuma letra nem palavra do dia (os favos de fora ficam vazios).
import { MARGEM, FONTE_TITULO, espacarLetras, tamanhoQueCabe } from '../compartilhar/cartaz.js';
import {
  TEMAS_DIARIOS, caminhoHexagono, comunidadeDaImagem, desenharApoio, desenharEyebrow, desenharHeroi, montarImagemDiaria, plural,
} from '../compartilhar/cartaz-diario.js';
import { NIVEIS, resumoDaPartida } from './regras.js';

const TEMA = TEMAS_DIARIOS.colmeia;
const TOTAL_NIVEIS = NIVEIS.length;

/**
 * @typedef {{
 *   numero: number, nivelIndice: number, nivelNome: string, percentual: number, achadas: number, pangramas: number,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemColmeia
 */

/** @param {DadosImagemColmeia} d */
export function frasesDaImagem({ achadas, pangramas }) {
  const contagem = pangramas > 0 ? `${plural(achadas, 'palavra', 'palavras')} · ${plural(pangramas, 'pangrama', 'pangramas')}` : plural(achadas, 'palavra', 'palavras');
  return { eyebrow: 'Cheguei ao nível', apoio: contagem, pergunta: 'Quantas palavras você acha?' };
}

/** @param {DadosImagemColmeia} d */
export function textoAlternativo({ numero, nivelNome, percentual, achadas }) {
  return `Imagem de Colmeia #${numero}: nível ${nivelNome}, ${percentual}%, ${plural(achadas, 'palavra', 'palavras')}.`;
}

/**
 * Régua dos níveis: 10 favos pequenos, cheios até o nível alcançado.
 * @param {CanvasRenderingContext2D} ctx @param {number} indice @param {number} cy
 */
function desenharRegua(ctx, indice, cy) {
  const r = 34;
  const passo = (920 - 2 * r * 0.866) / (TOTAL_NIVEIS - 1);
  ctx.save();
  for (let i = 0; i < TOTAL_NIVEIS; i++) {
    const cx = MARGEM + r * 0.866 + i * passo;
    caminhoHexagono(ctx, cx, cy, r);
    if (i <= indice) {
      ctx.fillStyle = TEMA.destaque;
      ctx.fill();
    } else {
      ctx.lineWidth = 4;
      ctx.strokeStyle = TEMA.linha;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Colmeia de 7 favos (ponta para cima), como na tela do jogo, sem letras; o central traz o percentual.
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} r @param {number} percentual
 */
function desenharColmeia(ctx, cx, cy, r, percentual) {
  const d = Math.sqrt(3) * r + 16;
  /** @type {[number, number][]} */
  const centros = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    centros.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  ctx.save();
  for (const [dx, dy] of centros.slice(1)) {
    caminhoHexagono(ctx, cx + dx, cy + dy, r);
    ctx.fillStyle = TEMA.papel2;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(244, 241, 232, 0.55)';
    ctx.stroke();
  }
  // Favo central com sombra chapada.
  caminhoHexagono(ctx, cx + 12, cy + 12, r);
  ctx.fillStyle = '#05080F';
  ctx.fill();
  caminhoHexagono(ctx, cx, cy, r);
  ctx.fillStyle = TEMA.destaque;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = TEMA.tinta;
  ctx.stroke();
  ctx.fillStyle = TEMA.sobreDestaque;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const texto = `${percentual}%`;
  espacarLetras(ctx, -2);
  const tam = tamanhoQueCabe((t, s) => ((ctx.font = `800 ${s}px ${FONTE_TITULO}`), ctx.measureText(t).width), texto, Math.sqrt(3) * r - 34, 72, 36);
  ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
  ctx.fillText(texto, cx, cy + 4);
  ctx.restore();
}

/** @param {DadosImagemColmeia} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  const topo = d.nivelIndice >= TOTAL_NIVEIS - 1;
  return montarImagemDiaria({
    tema: TEMA, slug: 'colmeia', titulo: 'Colmeia', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      // Favos gigantes no fundo, cortados pela borda.
      ctx.save();
      ctx.lineWidth = 18;
      ctx.strokeStyle = TEMA.papel2;
      for (const [x, y] of [[1000, 440], [853, 695], [1147, 695]]) {
        caminhoHexagono(ctx, x, y, 170);
        ctx.stroke();
      }
      ctx.restore();
      desenharEyebrow(ctx, f.eyebrow, TEMA.destaque);
      desenharHeroi(ctx, `${d.nivelNome}.`, MARGEM, 590, { cor: topo ? TEMA.destaque : TEMA.tinta, maximo: 210 });
      desenharApoio(ctx, f.apoio, TEMA.suave, 662);
      desenharRegua(ctx, d.nivelIndice, 736);
      desenharColmeia(ctx, 540, 1012, 86, d.percentual);
    },
  });
}

/**
 * Dados da imagem a partir da partida: nível, percentual e contagens, nunca letra nem palavra.
 * @param {{ numero: number, conteudo: import('./regras.js').ConteudoColmeia, estado: any }} ctx @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemColmeia}
 */
export function dadosDaImagem({ numero, conteudo, estado }, extras) {
  const r = resumoDaPartida(conteudo, estado);
  return {
    numero,
    nivelIndice: r.nivel.indice,
    nivelNome: r.nivel.nome,
    percentual: r.percentual,
    achadas: r.achadas,
    pangramas: r.pangramasAchados,
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { percentil: 'ficaram abaixo de você' }),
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
