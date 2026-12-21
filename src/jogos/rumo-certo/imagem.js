// @ts-check
// Imagem 9:16 do resultado do Rumo Certo: placar "N/6" enorme, rosa dos ventos ao fundo e uma linha por palpite com a seta
// da direção e a distância. Sem spoiler: nenhum nome de município, estado nem região.
import { LARGURA, MARGEM, FONTE_TITULO, FONTE_TEXTO, caminhoArredondado, espacarLetras } from '../compartilhar/cartaz.js';
import { TEMAS_DIARIOS, comunidadeDaImagem, desenharEyebrow, desenharSetaGirada, montarImagemDiaria, plural } from '../compartilhar/cartaz-diario.js';
import { MAX_PALPITES } from './regras.js';
import { formatarKm } from './textos.js';

const TEMA = TEMAS_DIARIOS.rumoCerto;

/**
 * @typedef {{ setor: number, distancia: number, acertou: boolean }} PalpiteImagem setor 0 = norte, no sentido horário de 45 em 45°
 * @typedef {{
 *   numero: number, palpites: PalpiteImagem[], acertou: boolean, codigo?: string,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemRumoCerto
 */

/** Placar oficial: o código do fim (o mesmo do texto de compartilhar); sem ele, a quantidade de palpites. @param {DadosImagemRumoCerto} d */
const placarDe = ({ palpites, codigo }) => (codigo && codigo !== 'x' ? codigo : String(palpites.length));

/** @param {DadosImagemRumoCerto} d */
export function frasesDaImagem(d) {
  return d.acertou
    ? { eyebrow: 'Achei a cidade em', placar: placarDe(d), pergunta: 'Você acha a cidade?' }
    : { eyebrow: 'A cidade me escapou', placar: 'X', pergunta: 'Você acharia a cidade?' };
}

/** @param {DadosImagemRumoCerto} d */
export function textoAlternativo(d) {
  const { numero, acertou } = d;
  const situacao = acertou ? `achei a cidade em ${plural(Number(placarDe(d)), 'palpite', 'palpites')}` : 'não achei a cidade';
  return `Imagem do Rumo Certo #${numero}: ${situacao}.`;
}

/** Rosa dos ventos no tom do papel, cortada pela borda direita. @param {CanvasRenderingContext2D} ctx */
function desenharRosa(ctx) {
  const cx = 880;
  const cy = 600;
  const r = 340;
  ctx.save();
  ctx.strokeStyle = TEMA.papel2;
  ctx.fillStyle = TEMA.papel2;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  // Pontas: 4 longas e 4 curtas.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const comprimento = i % 2 === 0 ? r * 0.95 : r * 0.6;
    const base = i % 2 === 0 ? 46 : 30;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * comprimento, cy + Math.sin(a) * comprimento);
    ctx.lineTo(cx + Math.cos(a + Math.PI / 2) * base, cy + Math.sin(a + Math.PI / 2) * base);
    ctx.lineTo(cx + Math.cos(a - Math.PI / 2) * base, cy + Math.sin(a - Math.PI / 2) * base);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Alvo (círculos concêntricos). @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} r */
function desenharAlvo(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = TEMA.sobreDestaque;
  ctx.fillStyle = TEMA.sobreDestaque;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Uma faixa por palpite: seta da direção num círculo, distância e uma régua de proximidade (cheia = perto).
 * @param {CanvasRenderingContext2D} ctx @param {PalpiteImagem[]} palpites @param {number} topo @param {number} base
 */
function desenharPalpites(ctx, palpites, topo, base) {
  const espaco = 12;
  const altura = Math.min(80, (base - topo - espaco * (MAX_PALPITES - 1)) / MAX_PALPITES);
  const largura = LARGURA - MARGEM * 2;
  for (let i = 0; i < MAX_PALPITES; i++) {
    const y = topo + i * (altura + espaco);
    const p = palpites[i];
    const cy = y + altura / 2;
    ctx.save();
    if (!p) {
      caminhoArredondado(ctx, MARGEM, y, largura, altura, 14);
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = TEMA.linha;
      ctx.stroke();
      ctx.restore();
      continue;
    }
    caminhoArredondado(ctx, MARGEM, y, largura, altura, 14);
    ctx.fillStyle = p.acertou ? TEMA.destaque : TEMA.papel2;
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (p.acertou) {
      desenharAlvo(ctx, MARGEM + 44, cy, 24);
      ctx.fillStyle = TEMA.sobreDestaque;
      ctx.font = `800 38px ${FONTE_TITULO}`;
      ctx.fillText('Na mosca!', MARGEM + 92, cy + 2);
    } else {
      ctx.fillStyle = TEMA.tinta;
      ctx.beginPath();
      ctx.arc(MARGEM + 44, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      desenharSetaGirada(ctx, MARGEM + 44, cy, 30, (p.setor % 8) * 45, TEMA.papel, 6);
      ctx.fillStyle = TEMA.tinta;
      ctx.font = `700 36px ${FONTE_TITULO}`;
      ctx.fillText(formatarKm(p.distancia), MARGEM + 92, cy + 2);
      // Régua de proximidade em escala logarítmica: 0 km enche, 4.000 km quase some.
      const reguaX = MARGEM + 470;
      const reguaL = largura - 470 - 28;
      const fracao = Math.max(0.04, Math.min(1, 1 - Math.log10(1 + p.distancia) / Math.log10(4001)));
      caminhoArredondado(ctx, reguaX, cy - 9, reguaL, 18, 9);
      ctx.fillStyle = TEMA.linha;
      ctx.fill();
      caminhoArredondado(ctx, reguaX, cy - 9, reguaL * fracao, 18, 9);
      ctx.fillStyle = TEMA.destaque;
      ctx.fill();
    }
    ctx.restore();
  }
}

/** @param {DadosImagemRumoCerto} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  return montarImagemDiaria({
    tema: TEMA, slug: 'rumo-certo', titulo: 'Rumo Certo', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      desenharRosa(ctx);
      desenharEyebrow(ctx, f.eyebrow, d.acertou ? TEMA.destaque : TEMA.alerta);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const tam = 340;
      ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
      espacarLetras(ctx, -Math.round(tam * 0.05));
      const x0 = MARGEM - 14;
      ctx.fillStyle = d.acertou ? TEMA.tinta : TEMA.alerta;
      ctx.fillText(f.placar, x0, 720);
      const l = ctx.measureText(f.placar).width;
      ctx.fillStyle = TEMA.suave;
      ctx.fillText(`/${MAX_PALPITES}`, x0 + l, 720);
      ctx.restore();
      ctx.save();
      ctx.font = `600 34px ${FONTE_TEXTO}`;
      ctx.fillStyle = TEMA.suave;
      ctx.fillText(d.acertou ? 'palpites até o destino' : 'palpites e nada da cidade', MARGEM, 782);
      ctx.restore();
      desenharPalpites(ctx, d.palpites, 830, 1232);
    },
  });
}

/**
 * Dados da imagem a partir das pistas de cada palpite: direção e distância, nunca o município.
 * @param {{ numero: number, fim: import('../diario/contrato.js').FimDePartida, pistas: { setor: number, distancia: number, acertou: boolean }[] }} ctx
 * @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemRumoCerto}
 */
export function dadosDaImagem({ numero, fim, pistas }, extras) {
  return {
    numero,
    palpites: pistas.map((p) => ({ setor: p.setor, distancia: p.distancia, acertou: p.acertou === true })),
    acertou: fim.codigo !== 'x',
    codigo: fim.codigo,
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { vitorias: 'acharam a cidade' }),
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
