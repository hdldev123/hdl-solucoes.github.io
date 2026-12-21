// @ts-check
// Imagem 9:16 do resultado do Termômetro: número de palpites enorme, um termômetro grande e as barras de quantos palpites
// caíram em cada temperatura. Sem spoiler: nenhuma palavra (nem a do dia, nem os palpites).
import { MARGEM, FONTE_TITULO, FONTE_TEXTO, caminhoArredondado, espacarLetras } from '../compartilhar/cartaz.js';
import { TEMAS_DIARIOS, comunidadeDaImagem, desenharApoio, desenharEyebrow, montarImagemDiaria, plural } from '../compartilhar/cartaz-diario.js';
import { contarPorTemperatura } from './compartilhar.js';
import { VALOR_NAO_ACERTOU } from './regras.js';
import { ROTULOS } from './temperatura.js';

const TEMA = TEMAS_DIARIOS.termometro;
const ORDEM = /** @type {const} */ (['fervendo', 'muito-quente', 'quente', 'morno', 'frio', 'gelado']);
/** Cores das temperaturas sobre o papel claro (as da tela do jogo, um pouco mais vivas nas barras). */
const CORES = Object.freeze({ fervendo: '#C0261B', 'muito-quente': '#E0661A', quente: '#E3AE12', morno: '#2D8548', frio: '#2A6FC4', gelado: '#8A96A8' });

/**
 * @typedef {Record<typeof ORDEM[number], number>} Contagem
 * @typedef {{
 *   numero: number, palpites: number, dicas: number, venceu: boolean, contagem: Contagem,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemTermometro
 */

/** @param {DadosImagemTermometro} d */
export function frasesDaImagem({ dicas, venceu }) {
  return venceu
    ? { eyebrow: 'Acertei a palavra em', apoio: dicas > 0 ? `com ${plural(dicas, 'dica', 'dicas')}` : 'sem nenhuma dica', pergunta: 'Você acha a palavra?' }
    : { eyebrow: 'A palavra escapou em', apoio: 'e ficou para a próxima', pergunta: 'Você acharia a palavra?' };
}

/** @param {DadosImagemTermometro} d */
export function textoAlternativo({ numero, palpites, dicas, venceu }) {
  const situacao = venceu ? `acertei em ${plural(palpites, 'palpite', 'palpites')}` : `não acertei em ${plural(palpites, 'palpite', 'palpites')}`;
  return `Imagem do Termômetro #${numero}: ${situacao}${dicas > 0 ? `, com ${plural(dicas, 'dica', 'dicas')}` : ''}.`;
}

/**
 * Termômetro grande: tubo com marcas, mercúrio e bulbo. `nivel` de 0 a 1.
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} topo @param {number} base @param {number} nivel
 */
function desenharTermometro(ctx, cx, topo, base, nivel) {
  const largura = 96;
  const rBulbo = 92;
  const cyBulbo = base - rBulbo;
  const fimTubo = cyBulbo - rBulbo * 0.6;
  ctx.save();
  // Sombra chapada.
  ctx.fillStyle = TEMA.tinta;
  caminhoArredondado(ctx, cx - largura / 2 + 14, topo + 14, largura, fimTubo - topo + 40, largura / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 14, cyBulbo + 14, rBulbo, 0, Math.PI * 2);
  ctx.fill();
  // Vidro.
  ctx.fillStyle = '#FFF8F1';
  caminhoArredondado(ctx, cx - largura / 2, topo, largura, fimTubo - topo + 40, largura / 2);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = TEMA.tinta;
  ctx.stroke();
  // Mercúrio.
  const interno = largura - 40;
  const alturaUtil = fimTubo - (topo + 28);
  const yMercurio = fimTubo - alturaUtil * Math.max(0.06, Math.min(1, nivel));
  ctx.fillStyle = TEMA.destaque;
  caminhoArredondado(ctx, cx - interno / 2, yMercurio, interno, fimTubo - yMercurio + 40, interno / 2);
  ctx.fill();
  // Bulbo.
  ctx.beginPath();
  ctx.arc(cx, cyBulbo, rBulbo, 0, Math.PI * 2);
  ctx.fillStyle = TEMA.destaque;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = TEMA.tinta;
  ctx.stroke();
  // Marcas na lateral esquerda do tubo.
  ctx.fillStyle = TEMA.tinta;
  for (let y = topo + 60, i = 0; y < fimTubo - 10; y += 52, i++) {
    const comprimento = i % 2 === 0 ? 44 : 26;
    ctx.fillRect(cx - largura / 2 - 18 - comprimento, y, comprimento, 6);
  }
  ctx.restore();
}

/**
 * Barras por temperatura: rótulo, barra proporcional ao maior número e a contagem.
 * @param {CanvasRenderingContext2D} ctx @param {Contagem} contagem @param {number} topo @param {number} largura
 */
function desenharBarras(ctx, contagem, topo, largura) {
  const altura = 40;
  const espaco = 12;
  const xBarra = MARGEM + 230;
  const larguraBarra = largura - 230 - 70;
  const maior = Math.max(1, ...ORDEM.map((t) => contagem[t] ?? 0));
  ctx.save();
  ORDEM.forEach((t, i) => {
    const y = topo + i * (altura + espaco);
    const n = contagem[t] ?? 0;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 28px ${FONTE_TEXTO}`;
    ctx.fillStyle = TEMA.tinta;
    ctx.fillText(ROTULOS[t], MARGEM, y + altura / 2 + 1);
    caminhoArredondado(ctx, xBarra, y, larguraBarra, altura, 8);
    ctx.fillStyle = 'rgba(42, 18, 9, 0.08)';
    ctx.fill();
    if (n > 0) {
      caminhoArredondado(ctx, xBarra, y, Math.max(altura, (larguraBarra * n) / maior), altura, 8);
      ctx.fillStyle = CORES[t];
      ctx.fill();
    }
    ctx.font = `800 32px ${FONTE_TITULO}`;
    ctx.fillStyle = n > 0 ? TEMA.tinta : TEMA.suave;
    ctx.fillText(String(n), xBarra + larguraBarra + 18, y + altura / 2 + 2);
  });
  ctx.restore();
}

/** @param {DadosImagemTermometro} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  return montarImagemDiaria({
    tema: TEMA, slug: 'termometro', titulo: 'Termômetro', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      desenharTermometro(ctx, 900, 380, 1230, d.venceu ? 1 : 0.62);
      desenharEyebrow(ctx, f.eyebrow, TEMA.destaque);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const numero = String(d.palpites);
      const tam = numero.length >= 4 ? 230 : numero.length === 3 ? 300 : 400;
      ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
      espacarLetras(ctx, -Math.round(tam * 0.05));
      ctx.fillStyle = TEMA.tinta;
      ctx.fillText(numero, MARGEM - 18, 730);
      ctx.font = `800 104px ${FONTE_TITULO}`;
      espacarLetras(ctx, -3);
      ctx.fillStyle = TEMA.destaque;
      ctx.fillText(d.palpites === 1 ? 'palpite' : 'palpites', MARGEM - 4, 836);
      ctx.restore();
      desenharApoio(ctx, f.apoio, TEMA.suave, 900, 36);
      desenharBarras(ctx, d.contagem, 940, 680);
    },
  });
}

/**
 * Dados da imagem a partir da partida: quantos palpites em cada temperatura, nunca uma palavra.
 * @param {{ numero: number, fim: import('../diario/contrato.js').FimDePartida, ids: number[], dicas: number, posicaoDe: (id: number) => number }} ctx
 * @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemTermometro}
 */
export function dadosDaImagem({ numero, fim, ids, dicas, posicaoDe }, extras) {
  return {
    numero,
    palpites: ids.length,
    dicas,
    venceu: typeof fim.valor === 'number' && fim.valor !== VALOR_NAO_ACERTOU,
    contagem: /** @type {Contagem} */ (contarPorTemperatura(ids, posicaoDe)),
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { percentil: 'usaram mais palpites' }),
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
