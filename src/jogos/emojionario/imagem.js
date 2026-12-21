// @ts-check
// Imagem 9:16 do resultado do Emojionário: o número do palpite enorme, uma carinha desenhada (não é emoji do dia) e as marcas
// dos palpites. Sem spoiler: nenhum emoji, categoria nem opção do desafio.
import { MARGEM, FONTE_TITULO, espacarLetras } from '../compartilhar/cartaz.js';
import {
  TEMAS_DIARIOS, comunidadeDaImagem, desenharApoio, desenharEyebrow, desenharVisto, desenharXis, montarImagemDiaria, plural,
} from '../compartilhar/cartaz-diario.js';

const TEMA = TEMAS_DIARIOS.emojionario;
const MAX_ERROS = 3;
const VERDE = '#14A35C';

/**
 * @typedef {{
 *   numero: number, codigo: string,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemEmojionario
 */

/** @param {DadosImagemEmojionario} d */
export function frasesDaImagem({ codigo }) {
  if (codigo === 'x') {
    return { eyebrow: 'Os emojis me venceram', apoio: 'Três erros e a rodada acabou.', pergunta: 'Você decifra os emojis?' };
  }
  const n = Number(codigo);
  return {
    eyebrow: n === 1 ? 'Acertei de primeira' : `Acertei no ${n}º palpite`,
    apoio: n === 1 ? 'Sem descartar nenhuma opção.' : `${plural(n - 1, 'erro', 'erros')} antes de acertar.`,
    pergunta: 'Você decifra os emojis?',
  };
}

/** @param {DadosImagemEmojionario} d */
export function textoAlternativo({ numero, codigo }) {
  const situacao = codigo === 'x' ? 'não acertei' : codigo === '1' ? 'acertei de primeira' : `acertei no ${codigo}º palpite`;
  return `Imagem do Emojionário #${numero}: ${situacao}.`;
}

/**
 * Carinha chapada: rosto, bochechas, olhos e boca. Feliz quando acertou, de boca torta quando não.
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} r @param {boolean} feliz
 */
function desenharCarinha(ctx, cx, cy, r, feliz) {
  ctx.save();
  // Sombra chapada.
  ctx.fillStyle = TEMA.tinta;
  ctx.beginPath();
  ctx.arc(cx + 16, cy + 16, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFF6DA';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = TEMA.tinta;
  ctx.stroke();
  // Bochechas.
  ctx.fillStyle = TEMA.destaque;
  for (const lado of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + lado * r * 0.55, cy + r * 0.2, r * 0.13, r * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Olhos.
  ctx.fillStyle = TEMA.tinta;
  if (feliz) {
    // Olhos de "riso": arcos para cima.
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    for (const lado of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + lado * r * 0.36, cy - r * 0.14, r * 0.13, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // Boca aberta com língua.
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.48, cy + r * 0.18);
    ctx.quadraticCurveTo(cx, cy + r * 0.2, cx + r * 0.48, cy + r * 0.18);
    ctx.quadraticCurveTo(cx + r * 0.42, cy + r * 0.72, cx, cy + r * 0.72);
    ctx.quadraticCurveTo(cx - r * 0.42, cy + r * 0.72, cx - r * 0.48, cy + r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = TEMA.destaque;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.7, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    for (const lado of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + lado * r * 0.34, cy - r * 0.12, r * 0.08, r * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.3, cy + r * 0.45);
    ctx.quadraticCurveTo(cx - r * 0.1, cy + r * 0.32, cx + r * 0.05, cy + r * 0.45);
    ctx.quadraticCurveTo(cx + r * 0.2, cy + r * 0.58, cx + r * 0.32, cy + r * 0.42);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Marcas dos palpites: ✕ rosa para cada erro, ✓ verde no acerto, contorno tracejado no que não foi usado.
 * @param {CanvasRenderingContext2D} ctx @param {string} codigo @param {number} cy
 */
function desenharMarcas(ctx, codigo, cy) {
  const erros = codigo === 'x' ? MAX_ERROS : Number(codigo) - 1;
  const acertou = codigo !== 'x';
  const r = 74;
  const passo = 2 * r + 44;
  for (let i = 0; i < MAX_ERROS; i++) {
    const cx = MARGEM + r + i * passo;
    const tipo = i < erros ? 'erro' : i === erros && acertou ? 'acerto' : 'vazio';
    ctx.save();
    if (tipo === 'vazio') {
      ctx.setLineDash([14, 12]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = TEMA.linha;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = TEMA.tinta;
      ctx.beginPath();
      ctx.arc(cx + 8, cy + 8, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tipo === 'erro' ? TEMA.destaque : VERDE;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = TEMA.tinta;
      ctx.stroke();
      if (tipo === 'erro') desenharXis(ctx, cx, cy, 52, '#FFFFFF', 14);
      else desenharVisto(ctx, cx, cy, 64, '#FFFFFF', 14);
    }
    ctx.restore();
  }
}

/** @param {DadosImagemEmojionario} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  const acertou = d.codigo !== 'x';
  return montarImagemDiaria({
    tema: TEMA, slug: 'emojionario', titulo: 'Emojionário', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      if (acertou) desenharCarinha(ctx, 790, 700, 250, true);
      else desenharCarinha(ctx, 872, 640, 205, false);
      desenharEyebrow(ctx, f.eyebrow, TEMA.tinta);
      ctx.save();
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      if (acertou) {
        // "2º": número na tinta e o "º" em rosa, colados, bem grandes.
        const tam = 560;
        ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
        espacarLetras(ctx, -Math.round(tam * 0.05));
        const x0 = MARGEM - 24;
        ctx.fillStyle = TEMA.tinta;
        ctx.fillText(d.codigo, x0, 900);
        const l = ctx.measureText(d.codigo).width;
        ctx.fillStyle = TEMA.destaque;
        ctx.font = `800 ${Math.round(tam * 0.55)}px ${FONTE_TITULO}`;
        ctx.fillText('º', x0 + l, 700);
      } else {
        ctx.font = `800 150px ${FONTE_TITULO}`;
        espacarLetras(ctx, -5);
        ctx.fillStyle = TEMA.tinta;
        ctx.fillText('Não foi', MARGEM - 6, 590);
        ctx.fillText('dessa', MARGEM - 6, 740);
        ctx.fillStyle = TEMA.destaque;
        ctx.fillText('vez.', MARGEM - 6, 890);
      }
      ctx.restore();
      desenharApoio(ctx, f.apoio, TEMA.suave, 1000);
      desenharMarcas(ctx, d.codigo, 1140);
    },
  });
}

/**
 * Dados da imagem a partir da partida: só o código do fim (em que palpite acertou, ou 'x').
 * @param {{ numero: number, fim: import('../diario/contrato.js').FimDePartida }} ctx @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemEmojionario}
 */
export function dadosDaImagem({ numero, fim }, extras) {
  return {
    numero,
    codigo: fim.codigo,
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { vitorias: 'acertaram hoje' }),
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
