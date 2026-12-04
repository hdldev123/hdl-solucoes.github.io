// @ts-check
// Imagem de compartilhamento 9:16 (1080×1920) gerada no navegador (PLANO D12).
// As capas vêm do servidor de imagens do Deezer, que libera CORS; capa que falhar vira arte própria.
import { coresDaArte } from '../arte.js';
import { ANOS } from '../contrato.js';
import { TEXTOS } from '../textos.js';

export const LARGURA = 1080;
export const ALTURA = 1920;
const MARGEM = 72;
const AZUL = '#111926';
const AZUL_FUNDO = '#0B1019';
const AMBAR = '#F9BC20';
const TINTA = '#F1F3F7';
const SUAVE = '#AEB6C5';

/**
 * @typedef {{ ano: number, musica: import('../contrato.js').Musica }} ItemImagem
 * @typedef {{ tipo: 'escolhas' | 'campea', itens: ItemImagem[], totalAnos?: number }} OpcoesImagem
 */

/** @param {string} url @returns {Promise<HTMLImageElement | null>} */
function carregarImagem(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Disco de arte própria.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} lado @param {string} id
 */
function desenharDisco(ctx, x, y, lado, id) {
  const c = coresDaArte(id);
  const cx = x + lado / 2;
  const cy = y + lado / 2;
  ctx.fillStyle = AZUL;
  ctx.fillRect(x, y, lado, lado);
  ctx.beginPath();
  ctx.arc(cx, cy, lado * 0.46, 0, Math.PI * 2);
  ctx.fillStyle = '#05080D';
  ctx.fill();
  ctx.strokeStyle = c.sulco;
  ctx.lineWidth = Math.max(1, lado / 120);
  for (let r = 0.2; r < 0.45; r += 0.05) {
    ctx.beginPath();
    ctx.arc(cx, cy, lado * r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, lado * 0.17);
  g.addColorStop(0, c.rotulo);
  g.addColorStop(1, c.rotuloEscuro);
  ctx.beginPath();
  ctx.arc(cx, cy, lado * 0.17, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, lado * 0.02, 0, Math.PI * 2);
  ctx.fillStyle = AZUL_FUNDO;
  ctx.fill();
}

/**
 * Quebra texto em até `max` linhas, com reticências.
 * @param {CanvasRenderingContext2D} ctx @param {string} texto @param {number} largura @param {number} max
 */
function linhas(ctx, texto, largura, max) {
  const palavras = String(texto).split(/\s+/);
  /** @type {string[]} */
  const saida = [];
  let atual = '';
  for (const p of palavras) {
    const tentativa = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(tentativa).width <= largura) atual = tentativa;
    else {
      if (atual) saida.push(atual);
      atual = p;
    }
  }
  if (atual) saida.push(atual);
  if (saida.length > max) {
    const cortadas = saida.slice(0, max);
    let ultima = cortadas[max - 1];
    while (ultima.length > 1 && ctx.measureText(`${ultima}…`).width > largura) ultima = ultima.slice(0, -1);
    cortadas[max - 1] = `${ultima}…`;
    return cortadas;
  }
  return saida;
}

/**
 * @param {CanvasRenderingContext2D} ctx @param {ItemImagem} item @param {number} x @param {number} y @param {number} lado
 * @param {Map<string, HTMLImageElement>} imagens
 */
async function desenharCapa(ctx, item, x, y, lado, imagens) {
  const img = item.musica.capa ? imagens.get(item.musica.capa) : null;
  if (img) ctx.drawImage(img, x, y, lado, lado);
  else desenharDisco(ctx, x, y, lado, item.musica.id);
}

/** @param {CanvasRenderingContext2D} ctx */
function desenharFundo(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, ALTURA);
  g.addColorStop(0, AZUL);
  g.addColorStop(1, AZUL_FUNDO);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = AMBAR;
  ctx.fillRect(MARGEM, MARGEM, 96, 10);
}

// Rodapé só com o crédito do Deezer: sem endereço nem marca da HDL (decisão do dev, D23).
/** @param {CanvasRenderingContext2D} ctx */
function desenharRodape(ctx) {
  ctx.textAlign = 'left';
  ctx.fillStyle = SUAVE;
  ctx.font = '500 26px Inter, system-ui, sans-serif';
  ctx.fillText(`${TEXTOS.creditos.previas} Deezer`, MARGEM, ALTURA - MARGEM);
}

/** @param {OpcoesImagem} opcoes @returns {Promise<Blob>} */
export async function gerarImagem({ tipo, itens, totalAnos = ANOS.length }) {
  try {
    await Promise.all([
      document.fonts?.load('800 80px Sora'),
      document.fonts?.load('600 40px Inter'),
    ]);
  } catch {
    // Sem as fontes do site, o canvas usa a fonte do sistema.
  }
  const urls = [...new Set(itens.map((i) => (tipo === 'campea' ? i.musica.capa?.replace('/250x250-', '/500x500-') : i.musica.capa)).filter(Boolean))];
  const carregadas = await Promise.all(urls.map(async (u) => [u, await carregarImagem(/** @type {string} */ (u))]));
  /** @type {Map<string, HTMLImageElement>} */
  const imagens = new Map();
  for (const [u, img] of carregadas) if (img) imagens.set(/** @type {string} */ (u), /** @type {HTMLImageElement} */ (img));
  if (tipo === 'campea') for (const i of itens) if (i.musica.capa) {
    const grande = imagens.get(i.musica.capa.replace('/250x250-', '/500x500-'));
    if (grande) imagens.set(i.musica.capa, grande);
  }

  const canvas = document.createElement('canvas');
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas indisponível');
  desenharFundo(ctx);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  if (tipo === 'campea') {
    const item = itens[0];
    ctx.fillStyle = AMBAR;
    ctx.font = '700 40px Inter, system-ui, sans-serif';
    ctx.fillText(TEXTOS.compartilhar.tituloCampea.toUpperCase(), MARGEM, 200);
    ctx.fillStyle = TINTA;
    ctx.font = '800 76px Sora, system-ui, sans-serif';
    ctx.fillText(TEXTOS.jogo.nome, MARGEM, 290);
    const lado = LARGURA - MARGEM * 2;
    await desenharCapa(ctx, item, MARGEM, 360, lado, imagens);
    let y = 360 + lado + 110;
    ctx.fillStyle = TINTA;
    ctx.font = '800 72px Sora, system-ui, sans-serif';
    for (const l of linhas(ctx, item.musica.titulo, lado, 2)) {
      ctx.fillText(l, MARGEM, y);
      y += 84;
    }
    ctx.fillStyle = SUAVE;
    ctx.font = '600 44px Inter, system-ui, sans-serif';
    ctx.fillText(linhas(ctx, `${item.musica.artista} · ${item.ano}`, lado, 1)[0], MARGEM, y + 10);
  } else {
    ctx.fillStyle = TINTA;
    ctx.font = '800 76px Sora, system-ui, sans-serif';
    ctx.fillText(TEXTOS.compartilhar.tituloEscolhas, MARGEM, 200);
    ctx.fillStyle = SUAVE;
    ctx.font = '600 36px Inter, system-ui, sans-serif';
    ctx.fillText(TEXTOS.jogo.progresso(itens.length, totalAnos), MARGEM, 262);
    // Poucas escolhas, capas grandes; muitas, grade mais fina (até 7 colunas para os 57 anos).
    const n = Math.min(itens.length, ANOS.length);
    const colunas = n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : n <= 30 ? 5 : n <= 42 ? 6 : 7;
    const espaco = colunas <= 3 ? 24 : 14;
    const lado = Math.floor((LARGURA - MARGEM * 2 - espaco * (colunas - 1)) / colunas);
    const alturaCelula = lado + (colunas <= 3 ? 60 : 40);
    // Com poucas escolhas, a grade fica no meio do espaço livre (sem um buraco embaixo).
    const linhasGrade = Math.ceil(n / colunas);
    const alturaGrade = linhasGrade * (alturaCelula + 6);
    const espacoLivre = ALTURA - MARGEM - 120 - 320;
    const y0 = 320 + Math.max(0, Math.floor((espacoLivre - alturaGrade) / 2));
    for (let i = 0; i < itens.length && i < ANOS.length; i++) {
      const x = MARGEM + (i % colunas) * (lado + espaco);
      const y = y0 + Math.floor(i / colunas) * (alturaCelula + 6);
      await desenharCapa(ctx, itens[i], x, y, lado, imagens);
      ctx.fillStyle = SUAVE;
      ctx.font = `600 ${colunas <= 3 ? 34 : 24}px Inter, system-ui, sans-serif`;
      ctx.fillText(String(itens[i].ano), x, y + lado + (colunas <= 3 ? 44 : 30));
    }
  }
  desenharRodape(ctx);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('imagem vazia'))), 'image/png');
  });
}
