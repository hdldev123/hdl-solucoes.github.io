// @ts-check
// Imagem 9:16 do resultado do Quanto Custava?: uma etiqueta de preço gigante com o número do chute e a fileira de setas.
// Sem spoiler: não leva preço, item, ano nem valor chutado.
import { LARGURA, MARGEM, FONTE_TITULO, FONTE_TEXTO, caminhoArredondado, espacarLetras, tamanhoQueCabe } from '../compartilhar/cartaz.js';
import {
  TEMAS_DIARIOS, comunidadeDaImagem, desenharApoio, desenharEyebrow, desenharNoFundo, desenharSetaGirada, desenharVisto, montarImagemDiaria, plural,
} from '../compartilhar/cartaz-diario.js';
import { MAX_CHUTES, dicaDoChute } from './regras.js';

const TEMA = TEMAS_DIARIOS.quantoCustava;

/**
 * @typedef {'acertou' | 'mais_caro' | 'mais_barato'} Sinal
 * @typedef {{
 *   numero: number, sinais: Sinal[], acertou: boolean,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemQuantoCustava
 */

/** @param {DadosImagemQuantoCustava} d */
export function frasesDaImagem({ sinais, acertou }) {
  const n = sinais.length;
  if (acertou) {
    return {
      eyebrow: 'Acertei o preço no',
      etiqueta: `${n}º chute`,
      apoio: apoioDaVitoria(sinais),
      pergunta: 'Você acerta o preço?',
    };
  }
  return { eyebrow: 'O preço me escapou em', etiqueta: plural(n, 'chute', 'chutes'), apoio: 'Não foi dessa vez: amanhã tem outro item.', pergunta: 'Você acertaria o preço?' };
}

/** Frase de apoio de quem acertou, conforme as dicas recebidas antes. @param {Sinal[]} sinais */
function apoioDaVitoria(sinais) {
  const antes = sinais.filter((s) => s !== 'acertou');
  if (antes.length === 0) return 'Na mosca, de primeira.';
  const subiu = antes.includes('mais_caro');
  const desceu = antes.includes('mais_barato');
  if (subiu && desceu) return 'Mais caro, mais barato… e na mosca.';
  return subiu ? 'Fui subindo o preço até acertar.' : 'Fui baixando o preço até acertar.';
}

/** @param {DadosImagemQuantoCustava} d */
export function textoAlternativo({ numero, sinais, acertou }) {
  const situacao = acertou ? `acertei o preço no ${sinais.length}º chute` : `não acertei o preço em ${plural(sinais.length, 'chute', 'chutes')}`;
  return `Imagem do Quanto Custava? #${numero}: ${situacao}.`;
}

/**
 * Etiqueta de preço com furo e barbante, girada, com o texto dentro.
 * @param {CanvasRenderingContext2D} ctx @param {string} texto @param {boolean} acertou
 */
function desenharEtiqueta(ctx, texto, acertou) {
  const l = 900;
  const a = 380;
  const ponta = 150;
  const cx = LARGURA / 2 + 10;
  const cy = 660;
  const cor = acertou ? TEMA.destaque : TEMA.tinta;
  const forma = (/** @type {CanvasRenderingContext2D} */ c, /** @type {number} */ dx, /** @type {number} */ dy) => {
    const x0 = -l / 2 + dx;
    const y0 = -a / 2 + dy;
    c.beginPath();
    c.moveTo(x0 + ponta, y0);
    c.lineTo(x0 + l - 24, y0);
    c.arcTo(x0 + l, y0, x0 + l, y0 + 24, 24);
    c.lineTo(x0 + l, y0 + a - 24);
    c.arcTo(x0 + l, y0 + a, x0 + l - 24, y0 + a, 24);
    c.lineTo(x0 + ponta, y0 + a);
    c.lineTo(x0, y0 + a / 2);
    c.closePath();
  };
  desenharNoFundo(ctx, cx, cy, -6, (c) => {
    // Barbante saindo do furo até fora da imagem.
    c.strokeStyle = TEMA.tinta;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(-l / 2 + 92, 0);
    c.bezierCurveTo(-l / 2 + 20, -260, -l / 2 - 60, -300, -l / 2 - 140, -330);
    c.stroke();
    forma(c, 14, 14);
    c.fillStyle = TEMA.sobreDestaque;
    c.fill();
    forma(c, 0, 0);
    c.fillStyle = cor;
    c.fill();
    // Filete interno tracejado.
    c.save();
    c.setLineDash([16, 12]);
    c.lineWidth = 4;
    c.strokeStyle = acertou ? 'rgba(16, 41, 31, 0.35)' : 'rgba(16, 41, 31, 0.3)';
    c.beginPath();
    c.moveTo(-l / 2 + ponta + 40, -a / 2 + 34);
    c.lineTo(l / 2 - 34, -a / 2 + 34);
    c.moveTo(-l / 2 + ponta + 40, a / 2 - 34);
    c.lineTo(l / 2 - 34, a / 2 - 34);
    c.stroke();
    c.restore();
    // Furo.
    c.fillStyle = TEMA.papel;
    c.beginPath();
    c.arc(-l / 2 + 92, 0, 30, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = TEMA.sobreDestaque;
    c.stroke();
    // Texto.
    const larguraTexto = l - ponta - 120;
    const tam = tamanhoQueCabe((t, s) => ((c.font = `800 ${s}px ${FONTE_TITULO}`), c.measureText(t).width), texto, larguraTexto, 210, 100);
    c.font = `800 ${tam}px ${FONTE_TITULO}`;
    espacarLetras(c, -Math.round(tam * 0.04));
    c.fillStyle = TEMA.sobreDestaque;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(texto, -l / 2 + ponta + 50, 8);
  });
}

/**
 * Fileira dos 6 chutes: ▲ quando o preço era mais caro, ▼ quando era mais barato, ✓ no acerto.
 * @param {CanvasRenderingContext2D} ctx @param {Sinal[]} sinais @param {number} topo @param {boolean} acertou
 */
function desenharChutes(ctx, sinais, topo, acertou) {
  const lado = 124;
  const espaco = (LARGURA - MARGEM * 2 - lado * MAX_CHUTES) / (MAX_CHUTES - 1);
  for (let i = 0; i < MAX_CHUTES; i++) {
    const x = MARGEM + i * (lado + espaco);
    const s = sinais[i];
    const cx = x + lado / 2;
    const cy = topo + lado / 2;
    ctx.save();
    if (!s) {
      caminhoArredondado(ctx, x, topo, lado, lado, 18);
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 4;
      ctx.strokeStyle = TEMA.linha;
      ctx.stroke();
    } else {
      caminhoArredondado(ctx, x + 8, topo + 8, lado, lado, 18);
      ctx.fillStyle = TEMA.sobreDestaque;
      ctx.fill();
      caminhoArredondado(ctx, x, topo, lado, lado, 18);
      ctx.fillStyle = s === 'acertou' ? TEMA.destaque : TEMA.tinta;
      ctx.fill();
      if (s === 'acertou') desenharVisto(ctx, cx, cy, 58, TEMA.sobreDestaque, 13);
      else desenharSetaGirada(ctx, cx, cy, 62, s === 'mais_caro' ? 0 : 180, TEMA.papel, 12);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.font = `600 26px ${FONTE_TEXTO}`;
  ctx.fillStyle = TEMA.suave;
  ctx.textAlign = 'left';
  ctx.fillText(acertou ? '↑ era mais caro   ↓ era mais barato   ✓ acertei' : '↑ era mais caro   ↓ era mais barato', MARGEM, topo + lado + 62);
  ctx.restore();
}

/** @param {DadosImagemQuantoCustava} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  return montarImagemDiaria({
    tema: TEMA, slug: 'quanto-custava', titulo: 'Quanto Custava?', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      // Cifrão gigante no fundo, no tom do papel.
      ctx.save();
      ctx.font = `800 1100px ${FONTE_TITULO}`;
      ctx.fillStyle = TEMA.papel2;
      ctx.textAlign = 'right';
      ctx.fillText('$', LARGURA + 120, 1250);
      ctx.restore();
      desenharEyebrow(ctx, f.eyebrow, d.acertou ? TEMA.destaque : TEMA.alerta);
      desenharEtiqueta(ctx, f.etiqueta, d.acertou);
      desenharApoio(ctx, f.apoio, TEMA.suave, 960);
      desenharChutes(ctx, d.sinais, 1010, d.acertou);
    },
  });
}

/**
 * Dados da imagem a partir da partida: só a direção de cada chute (mais caro, mais barato, acertou), nunca o valor.
 * @param {{ numero: number, conteudo: { preco: number }, estado: { chutes: number[] }, fim: import('../diario/contrato.js').FimDePartida }} ctx
 * @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemQuantoCustava}
 */
export function dadosDaImagem({ numero, conteudo, estado, fim }, extras) {
  return {
    numero,
    sinais: estado.chutes.map((c) => /** @type {Sinal} */ (dicaDoChute(c, conteudo.preco))),
    acertou: fim.codigo !== 'x',
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { vitorias: 'acertaram o preço' }),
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
