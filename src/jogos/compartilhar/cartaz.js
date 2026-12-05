// @ts-check
// Base visual das imagens de compartilhamento dos jogos (9:16, 1080×1920, desenhadas no navegador com <canvas>).
// Linguagem comum: fundo escuro com brilhos coloridos do tema, sulcos de vinil, grão de papel, pílula com o
// nome do jogo no topo e um cartão de chamada com o link do jogo embaixo (D23 revisto em 2026-12-05).
//
// Zonas seguras dos stories: o Instagram cobre ~250 px no topo (barra e perfil) e ~340 px na base (resposta).
// Tudo que importa fica entre SEGURA.topo e SEGURA.base; o crédito do Deezer pode ficar abaixo.
import { TEXTOS_COMPARTILHAR } from './textos.js';

export const LARGURA = 1080;
export const ALTURA = 1920;
export const MARGEM = 80;
export const SEGURA = Object.freeze({ topo: 250, base: 1600 });

export const TINTA = '#F5F7FB';
export const SUAVE = '#AEB6C5';
export const APAGADO = 'rgba(245, 247, 251, 0.42)';

export const FONTE_TITULO = 'Sora, system-ui, sans-serif';
export const FONTE_TEXTO = 'Inter, system-ui, sans-serif';

/**
 * @typedef {{ cor: string, x: number, y: number, raio: number, forca?: number }} Brilho
 * @typedef {{
 *   fundo: string, fundoBase: string, brilhos: Brilho[],
 *   destaque: string, destaque2: string, tintaDestaque: string,
 *   sulcos: { x: number, y: number },
 * }} Tema
 */

/** @type {Record<'primeiroAcorde' | 'discoDeOuro', Tema>} */
export const TEMAS = {
  // Elétrico: verde-limão e ciano sobre violeta, como um equalizador aceso.
  primeiroAcorde: {
    fundo: '#070B16',
    fundoBase: '#04060C',
    brilhos: [
      { cor: '#22D3EE', x: 0.05, y: 0.12, raio: 0.95, forca: 0.72 },
      { cor: '#4ADE80', x: 1.02, y: 0.46, raio: 0.9, forca: 0.62 },
      { cor: '#8B5CF6', x: 0.0, y: 0.98, raio: 1.05, forca: 0.8 },
    ],
    destaque: '#4ADE80',
    destaque2: '#22D3EE',
    tintaDestaque: '#04130A',
    sulcos: { x: 1.1, y: -0.05 },
  },
  // Dourado: âmbar e laranja sobre magenta, como luz de palco num disco de ouro.
  discoDeOuro: {
    fundo: '#0E0912',
    fundoBase: '#060407',
    brilhos: [
      { cor: '#F9BC20', x: 0.95, y: 0.08, raio: 0.95, forca: 0.72 },
      { cor: '#F97316', x: -0.05, y: 0.5, raio: 0.85, forca: 0.6 },
      { cor: '#EC4899', x: 0.9, y: 1.0, raio: 1.0, forca: 0.72 },
    ],
    destaque: '#F9BC20',
    destaque2: '#F97316',
    tintaDestaque: '#1A1000',
    sulcos: { x: -0.1, y: 1.05 },
  },
};

// ---------- Utilitários puros (testáveis no Node) ----------

/** '#RRGGBB' → 'rgba(r, g, b, a)'. @param {string} hex @param {number} alfa */
export function comAlfa(hex, alfa) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`;
}

/**
 * Quebra texto em até `max` linhas que caibam em `largura`, com reticências na última.
 * @param {(t: string) => number} medir @param {string} texto @param {number} largura @param {number} max
 */
export function quebrarLinhas(medir, texto, largura, max) {
  const palavras = String(texto).trim().split(/\s+/).filter(Boolean);
  /** @type {string[]} */
  const saida = [];
  let atual = '';
  for (const p of palavras) {
    const tentativa = atual ? `${atual} ${p}` : p;
    if (medir(tentativa) <= largura) atual = tentativa;
    else {
      if (atual) saida.push(atual);
      atual = p;
    }
  }
  if (atual) saida.push(atual);
  const cortar = (/** @type {string} */ l) => {
    let s = l;
    while (s.length > 1 && medir(`${s}…`) > largura) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  };
  if (saida.length > max) {
    const cortadas = saida.slice(0, max);
    cortadas[max - 1] = cortar(cortadas[max - 1]);
    return cortadas;
  }
  // Palavra sozinha maior que a largura: corta com reticências.
  return saida.map((l) => (medir(l) > largura ? cortar(l) : l));
}

/**
 * Maior tamanho de fonte (entre `minimo` e `maximo`) em que o texto cabe em uma linha.
 * @param {(t: string, tamanho: number) => number} medir @param {string} texto @param {number} largura
 * @param {number} maximo @param {number} minimo
 */
export function tamanhoQueCabe(medir, texto, largura, maximo, minimo) {
  for (let t = maximo; t > minimo; t -= 2) if (medir(texto, t) <= largura) return t;
  return minimo;
}

/** Gerador pseudoaleatório determinístico (mulberry32). @param {number} semente */
export function sorteador(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Navegador ----------

/** Espera as fontes do site; sem elas, o canvas usa a fonte do sistema. */
export async function carregarFontes() {
  try {
    await Promise.all([
      document.fonts?.load(`800 120px ${FONTE_TITULO}`),
      document.fonts?.load(`700 60px ${FONTE_TITULO}`),
      document.fonts?.load(`700 40px ${FONTE_TEXTO}`),
      document.fonts?.load(`600 40px ${FONTE_TEXTO}`),
      document.fonts?.load(`500 30px ${FONTE_TEXTO}`),
    ]);
  } catch {
    // Segue com a fonte do sistema.
  }
}

/** Carrega imagem com CORS (capas do Deezer). Falha ou demora vira null. @param {string} url @param {number} [espera] */
export function carregarImagem(url, espera = 8000) {
  return /** @type {Promise<HTMLImageElement | null>} */ (
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = window.setTimeout(() => resolve(null), espera);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      img.src = url;
    })
  );
}

/** @returns {{ canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D }} */
export function criarCanvas(largura = LARGURA, altura = ALTURA) {
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas indisponível');
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  return { canvas, ctx };
}

/** @param {HTMLCanvasElement} canvas @returns {Promise<Blob>} */
export function paraBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('imagem vazia'))), 'image/png');
  });
}

/**
 * Caminho de retângulo arredondado (não preenche nem contorna).
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} l @param {number} a @param {number} r
 */
export function caminhoArredondado(ctx, x, y, l, a, r) {
  const raio = Math.max(0, Math.min(r, l / 2, a / 2));
  ctx.beginPath();
  ctx.moveTo(x + raio, y);
  ctx.arcTo(x + l, y, x + l, y + a, raio);
  ctx.arcTo(x + l, y + a, x, y + a, raio);
  ctx.arcTo(x, y + a, x, y, raio);
  ctx.arcTo(x, y, x + l, y, raio);
  ctx.closePath();
}

/**
 * Desenha a imagem recortada como "cover" dentro do retângulo arredondado.
 * @param {CanvasRenderingContext2D} ctx @param {CanvasImageSource & { width: number, height: number }} img
 * @param {number} x @param {number} y @param {number} l @param {number} a @param {number} r
 */
export function desenharImagemArredondada(ctx, img, x, y, l, a, r) {
  ctx.save();
  caminhoArredondado(ctx, x, y, l, a, r);
  ctx.clip();
  const escala = Math.max(l / img.width, a / img.height);
  const lw = img.width * escala;
  const ah = img.height * escala;
  ctx.drawImage(img, x + (l - lw) / 2, y + (a - ah) / 2, lw, ah);
  ctx.restore();
}

/**
 * Versão desfocada da imagem (reduz e amplia: funciona em todo navegador, sem ctx.filter).
 * @param {CanvasImageSource & { width: number, height: number }} img @param {number} [lado] lado reduzido em px
 */
export function desfocar(img, lado = 18) {
  const { canvas, ctx } = criarCanvas(lado, lado);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, lado, lado);
  return canvas;
}

/**
 * Cor média da imagem, ou null se o navegador não deixar ler os pixels.
 * @param {CanvasImageSource & { width: number, height: number }} img @returns {[number, number, number] | null}
 */
export function corMedia(img) {
  try {
    const { ctx } = criarCanvas(8, 8);
    ctx.drawImage(img, 0, 0, 8, 8);
    const d = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  } catch {
    return null;
  }
}

/**
 * Fundo completo: base escura, brilhos do tema, sulcos de vinil, faixa de luz, vinheta e grão.
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema @param {{ semente?: number, brilhosExtras?: Brilho[] }} [opcoes]
 */
export function desenharFundo(ctx, tema, { semente = 1, brilhosExtras = [] } = {}) {
  const base = ctx.createLinearGradient(0, 0, 0, ALTURA);
  base.addColorStop(0, tema.fundo);
  base.addColorStop(1, tema.fundoBase);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of [...tema.brilhos, ...brilhosExtras]) {
    const cx = b.x * LARGURA;
    const cy = b.y * ALTURA;
    const r = b.raio * LARGURA;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const f = b.forca ?? 0.5;
    g.addColorStop(0, comAlfa(b.cor, f));
    g.addColorStop(0.45, comAlfa(b.cor, f * 0.35));
    g.addColorStop(1, comAlfa(b.cor, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, LARGURA, ALTURA);
  }
  ctx.restore();

  // Sulcos de vinil: anéis finos a partir de um centro fora da tela.
  ctx.save();
  const sx = tema.sulcos.x * LARGURA;
  const sy = tema.sulcos.y * ALTURA;
  ctx.lineWidth = 1.5;
  for (let r = 180; r < 1500; r += 16) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${r % 96 === 0 ? 0.075 : 0.035})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Faixa de luz diagonal.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const faixa = ctx.createLinearGradient(0, ALTURA * 0.3, LARGURA, ALTURA * 0.55);
  faixa.addColorStop(0, 'rgba(255, 255, 255, 0)');
  faixa.addColorStop(0.5, 'rgba(255, 255, 255, 0.045)');
  faixa.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = faixa;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.restore();

  // Vinheta.
  const v = ctx.createRadialGradient(LARGURA / 2, ALTURA / 2, ALTURA * 0.3, LARGURA / 2, ALTURA / 2, ALTURA * 0.75);
  v.addColorStop(0, 'rgba(0, 0, 0, 0)');
  v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  desenharGrao(ctx, semente);
}

/** Grão fino por cima de tudo (textura de impresso). @param {CanvasRenderingContext2D} ctx @param {number} semente */
export function desenharGrao(ctx, semente = 1) {
  const lado = 160;
  const { canvas, ctx: c } = criarCanvas(lado, lado);
  const dados = c.createImageData(lado, lado);
  const aleatorio = sorteador(semente);
  for (let i = 0; i < dados.data.length; i += 4) {
    const v = aleatorio() > 0.5 ? 255 : 0;
    dados.data[i] = v;
    dados.data[i + 1] = v;
    dados.data[i + 2] = v;
    dados.data[i + 3] = Math.floor(aleatorio() * 16);
  }
  c.putImageData(dados, 0, 0);
  const padrao = ctx.createPattern(canvas, 'repeat');
  if (!padrao) return;
  ctx.save();
  ctx.fillStyle = padrao;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  ctx.restore();
}

/**
 * Pílula com ponto colorido e texto em caixa alta. Devolve a largura desenhada.
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema @param {string} texto @param {number} x @param {number} y topo
 * @param {{ alinhar?: 'esquerda' | 'centro' }} [opcoes]
 */
export function desenharPilula(ctx, tema, texto, x, y, { alinhar = 'esquerda' } = {}) {
  const altura = 76;
  ctx.save();
  ctx.font = `700 30px ${FONTE_TEXTO}`;
  if ('letterSpacing' in ctx) /** @type {any} */ (ctx).letterSpacing = '4px';
  const rotulo = texto.toUpperCase();
  const largura = ctx.measureText(rotulo).width + 36 + 28 + 34;
  const x0 = alinhar === 'centro' ? x - largura / 2 : x;
  caminhoArredondado(ctx, x0, y, largura, altura, altura / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();
  // Ponto aceso.
  ctx.shadowColor = tema.destaque;
  ctx.shadowBlur = 24;
  ctx.fillStyle = tema.destaque;
  ctx.beginPath();
  ctx.arc(x0 + 36 + 7, y + altura / 2, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = TINTA;
  ctx.textBaseline = 'middle';
  ctx.fillText(rotulo, x0 + 36 + 28, y + altura / 2 + 2);
  ctx.restore();
  return largura;
}

/**
 * Texto com preenchimento em degradê e brilho do tema.
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema @param {string} texto @param {number} x @param {number} y linha de base
 * @param {{ brilho?: number, cores?: string[] }} [opcoes]
 */
export function textoAceso(ctx, tema, texto, x, y, { brilho = 60, cores } = {}) {
  const m = ctx.measureText(texto);
  const alinhamento = ctx.textAlign;
  const inicio = alinhamento === 'center' ? x - m.width / 2 : alinhamento === 'right' ? x - m.width : x;
  const alto = m.actualBoundingBoxAscent || 100;
  const g = ctx.createLinearGradient(inicio, y - alto, inicio + m.width, y);
  const lista = cores ?? ['#FFFFFF', tema.destaque, tema.destaque2];
  lista.forEach((c, i) => g.addColorStop(lista.length === 1 ? 0 : i / (lista.length - 1), c));
  ctx.save();
  if (brilho > 0) {
    ctx.shadowColor = comAlfa(tema.destaque, 0.55);
    ctx.shadowBlur = brilho;
  }
  ctx.fillStyle = g;
  ctx.fillText(texto, x, y);
  ctx.restore();
}

/**
 * Cartão de chamada com a pergunta e o link do jogo; crédito do Deezer embaixo.
 * Ocupa de `topo` até topo+200 (por padrão termina em SEGURA.base).
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema
 * @param {{ pergunta: string, endereco: string, credito?: string | null, topo?: number }} dados
 */
export function desenharChamada(ctx, tema, { pergunta, endereco, credito = TEXTOS_COMPARTILHAR.credito, topo = SEGURA.base - 200 }) {
  const x = MARGEM;
  const largura = LARGURA - MARGEM * 2;
  const altura = 200;
  const raio = 44;
  ctx.save();
  // Corpo de vidro.
  caminhoArredondado(ctx, x, topo, largura, altura, raio);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fill();
  const borda = ctx.createLinearGradient(x, topo, x + largura, topo + altura);
  borda.addColorStop(0, comAlfa(tema.destaque, 0.9));
  borda.addColorStop(0.5, 'rgba(255, 255, 255, 0.18)');
  borda.addColorStop(1, comAlfa(tema.destaque2, 0.9));
  ctx.lineWidth = 3;
  ctx.strokeStyle = borda;
  ctx.stroke();

  // Botão redondo com seta.
  const r = 52;
  const bx = x + largura - 40 - r;
  const by = topo + altura / 2;
  const fundoBotao = ctx.createLinearGradient(bx - r, by - r, bx + r, by + r);
  fundoBotao.addColorStop(0, tema.destaque);
  fundoBotao.addColorStop(1, tema.destaque2);
  ctx.shadowColor = comAlfa(tema.destaque, 0.6);
  ctx.shadowBlur = 40;
  ctx.fillStyle = fundoBotao;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = tema.tintaDestaque;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx - 20, by);
  ctx.lineTo(bx + 18, by);
  ctx.moveTo(bx + 4, by - 15);
  ctx.lineTo(bx + 19, by);
  ctx.lineTo(bx + 4, by + 15);
  ctx.stroke();

  // Textos.
  const larguraTexto = bx - r - 28 - (x + 48);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = TINTA;
  const tamPergunta = tamanhoQueCabe((t, s) => ((ctx.font = `700 ${s}px ${FONTE_TITULO}`), ctx.measureText(t).width), pergunta, larguraTexto, 46, 30);
  ctx.font = `700 ${tamPergunta}px ${FONTE_TITULO}`;
  ctx.fillText(pergunta, x + 48, topo + 88);
  const tamEndereco = tamanhoQueCabe((t, s) => ((ctx.font = `600 ${s}px ${FONTE_TEXTO}`), ctx.measureText(t).width), endereco, larguraTexto, 34, 22);
  ctx.font = `600 ${tamEndereco}px ${FONTE_TEXTO}`;
  ctx.fillStyle = tema.destaque;
  ctx.fillText(endereco, x + 48, topo + 146);

  if (credito) {
    ctx.textAlign = 'center';
    ctx.fillStyle = APAGADO;
    ctx.font = `500 24px ${FONTE_TEXTO}`;
    ctx.fillText(credito, LARGURA / 2, topo + altura + 64);
  }
  ctx.restore();
}
