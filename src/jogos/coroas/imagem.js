// @ts-check
// Imagem 9:16 do resultado de Coroas: o tempo enorme, a coroa e um tabuleiro decorativo. O tabuleiro da imagem é inventado
// a partir do número do dia (não é o do desafio) e não tem coroas: nada da solução aparece.
import { MARGEM, FONTE_TITULO, FONTE_TEXTO, sorteador } from '../compartilhar/cartaz.js';
import {
  TEMAS_DIARIOS, comunidadeDaImagem, desenharApoio, desenharCoroa, desenharEyebrow, desenharHeroi, montarImagemDiaria,
} from '../compartilhar/cartaz-diario.js';
import { formatarTempo } from './relogio.js';

const TEMA = TEMAS_DIARIOS.coroas;
/** As cores das regiões da tela do jogo. */
const CORES_REGIOES = Object.freeze(['#F4A5A0', '#F7C873', '#F2E27A', '#A9D98C', '#7FD1C0', '#8CC8F0', '#A3A9F2', '#CFA2EA', '#F3A6D0', '#C9B79C']);

/**
 * @typedef {{
 *   numero: number, n: number, ms: number,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemCoroas
 */

/** @param {DadosImagemCoroas} d */
export function frasesDaImagem({ n, ms }) {
  return { eyebrow: `Resolvi o ${n}×${n} em`, tempo: formatarTempo(ms), apoio: 'Uma coroa por linha, coluna e região.', pergunta: 'Você resolve mais rápido?' };
}

/** @param {DadosImagemCoroas} d */
export function textoAlternativo({ numero, n, ms }) {
  return `Imagem de Coroas #${numero}: resolvi o tabuleiro ${n}×${n} em ${formatarTempo(ms)}.`;
}

/**
 * Regiões decorativas: cada casa vai para a semente mais perto (distância de Manhattan), o que dá blocos contíguos.
 * @param {number} n @param {number} semente @returns {number[][]}
 */
export function regioesDecorativas(n, semente) {
  const aleatorio = sorteador(semente * 7919 + n);
  const sementes = Array.from({ length: n }, () => [Math.floor(aleatorio() * n), Math.floor(aleatorio() * n)]);
  return Array.from({ length: n }, (_, l) =>
    Array.from({ length: n }, (_, c) => {
      let melhor = 0;
      let menor = Infinity;
      sementes.forEach(([sl, sc], i) => {
        const dist = Math.abs(sl - l) + Math.abs(sc - c) + aleatorio() * 0.9;
        if (dist < menor) {
          menor = dist;
          melhor = i;
        }
      });
      return melhor;
    }),
  );
}

/**
 * Tabuleiro decorativo com bordas grossas entre regiões.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} lado @param {number} n @param {number} semente
 */
function desenharTabuleiro(ctx, x, y, lado, n, semente) {
  const mapa = regioesDecorativas(n, semente);
  const casa = lado / n;
  ctx.save();
  ctx.fillStyle = '#14181F';
  ctx.fillRect(x + 12, y + 12, lado, lado);
  for (let l = 0; l < n; l++) {
    for (let c = 0; c < n; c++) {
      ctx.fillStyle = CORES_REGIOES[mapa[l][c] % CORES_REGIOES.length];
      ctx.fillRect(x + c * casa, y + l * casa, casa, casa);
    }
  }
  // Linhas finas entre casas e grossas entre regiões.
  ctx.fillStyle = 'rgba(20, 24, 31, 0.35)';
  for (let i = 1; i < n; i++) {
    ctx.fillRect(x + i * casa - 1, y, 2, lado);
    ctx.fillRect(x, y + i * casa - 1, lado, 2);
  }
  ctx.fillStyle = '#14181F';
  for (let l = 0; l < n; l++) {
    for (let c = 0; c < n; c++) {
      if (c < n - 1 && mapa[l][c] !== mapa[l][c + 1]) ctx.fillRect(x + (c + 1) * casa - 3, y + l * casa - 1, 6, casa + 2);
      if (l < n - 1 && mapa[l][c] !== mapa[l + 1][c]) ctx.fillRect(x + c * casa - 1, y + (l + 1) * casa - 3, casa + 2, 6);
    }
  }
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#14181F';
  ctx.strokeRect(x, y, lado, lado);
  ctx.restore();
}

/** @param {DadosImagemCoroas} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  return montarImagemDiaria({
    tema: TEMA, slug: 'coroas', titulo: 'Coroas', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      desenharCoroa(ctx, 900, 500, 200, TEMA.destaque, TEMA.papel);
      desenharEyebrow(ctx, f.eyebrow, TEMA.destaque);
      desenharHeroi(ctx, f.tempo, MARGEM, 780, { cor: TEMA.tinta, largura: 920, maximo: 360, minimo: 160, aperto: 0.05 });
      desenharApoio(ctx, f.apoio, TEMA.suave, 852);
      const lado = 330;
      desenharTabuleiro(ctx, MARGEM, 892, lado, d.n, d.numero);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = TEMA.destaque;
      ctx.font = `800 170px ${FONTE_TITULO}`;
      ctx.fillText(`${d.n}×${d.n}`, MARGEM + lado + 60, 892 + 200);
      ctx.fillStyle = TEMA.suave;
      ctx.font = `600 32px ${FONTE_TEXTO}`;
      ctx.fillText('o tamanho de hoje', MARGEM + lado + 64, 892 + 258);
      ctx.restore();
    },
  });
}

/**
 * Dados da imagem a partir da partida: tamanho do tabuleiro e tempo (o valor do fim, em segundos). Sem tempo, sem imagem.
 * @param {{ numero: number, conteudo: { n: number }, fim: import('../diario/contrato.js').FimDePartida }} ctx @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemCoroas | null}
 */
export function dadosDaImagem({ numero, conteudo, fim }, extras) {
  if (typeof fim.valor !== 'number' || !Number.isFinite(fim.valor)) return null;
  return {
    numero,
    n: conteudo.n,
    ms: fim.valor * 1000,
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { percentil: 'foram mais lentos' }),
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
