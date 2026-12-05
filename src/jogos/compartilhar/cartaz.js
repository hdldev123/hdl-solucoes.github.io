// @ts-check
// Base visual das imagens de compartilhamento dos jogos (9:16, 1080×1920, desenhadas no navegador com <canvas>).
// Linguagem de cartaz impresso: cor chapada, formas com borda nítida, tipografia grande alinhada à esquerda,
// filetes editoriais e grão de papel. Sem brilho, sem desfoque e sem degradê (pedido do dev em 2026-12-05).
// Cabeçalho com o nome do jogo no topo e um bloco de chamada com o link do jogo embaixo (D33).
//
// Zonas seguras dos stories: o Instagram cobre ~250 px no topo (barra e perfil) e ~320 px na base (resposta).
// Tudo que importa fica entre SEGURA.topo e SEGURA.base; o crédito do Deezer pode ficar abaixo.
import { TEXTOS_COMPARTILHAR } from './textos.js';

export const LARGURA = 1080;
export const ALTURA = 1920;
export const MARGEM = 80;
export const SEGURA = Object.freeze({ topo: 250, base: 1600 });

export const FONTE_TITULO = 'Sora, system-ui, sans-serif';
export const FONTE_TEXTO = 'Inter, system-ui, sans-serif';

/**
 * @typedef {{
 *   papel: string, papel2: string, tinta: string, suave: string, linha: string,
 *   destaque: string, sobreDestaque: string, alerta: string, grao: 'claro' | 'escuro',
 * }} Tema
 */

/** @type {Record<'primeiroAcorde' | 'discoDeOuro', Tema>} */
export const TEMAS = {
  // Cartaz de show: grafite, off-white e verde-limão.
  primeiroAcorde: {
    papel: '#141414',
    papel2: '#1D1D1D',
    tinta: '#F2EEE4',
    suave: 'rgba(242, 238, 228, 0.62)',
    linha: 'rgba(242, 238, 228, 0.24)',
    destaque: '#C8F031',
    sobreDestaque: '#141414',
    alerta: '#FF5B3A',
    grao: 'claro',
  },
  // Capa de disco: papel creme, tinta preta e dourado.
  discoDeOuro: {
    papel: '#F1E8D6',
    papel2: '#E7DCC6',
    tinta: '#1B1712',
    suave: 'rgba(27, 23, 18, 0.64)',
    linha: 'rgba(27, 23, 18, 0.28)',
    destaque: '#F2AE14',
    sobreDestaque: '#1B1712',
    alerta: '#D8361F',
    grao: 'escuro',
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

/** Espaçamento entre letras, onde o navegador suporta. @param {CanvasRenderingContext2D} ctx @param {number} px */
export function espacarLetras(ctx, px) {
  if ('letterSpacing' in ctx) /** @type {any} */ (ctx).letterSpacing = `${px}px`;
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

/** Fundo chapado (o grão vem por último, com desenharGrao). @param {CanvasRenderingContext2D} ctx @param {Tema} tema */
export function desenharFundo(ctx, tema) {
  ctx.fillStyle = tema.papel;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
}

/**
 * Grão fino por cima de tudo (textura de impresso). Chame por último.
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema @param {number} [semente]
 */
export function desenharGrao(ctx, tema, semente = 1) {
  const lado = 192;
  const { canvas, ctx: c } = criarCanvas(lado, lado);
  const dados = c.createImageData(lado, lado);
  const aleatorio = sorteador(semente);
  const claro = tema.grao === 'claro';
  for (let i = 0; i < dados.data.length; i += 4) {
    const v = claro ? (aleatorio() > 0.5 ? 255 : 0) : 0;
    dados.data[i] = v;
    dados.data[i + 1] = v;
    dados.data[i + 2] = v;
    dados.data[i + 3] = Math.floor(aleatorio() * (claro ? 14 : 18));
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
 * Disco de vinil com borda nítida: corpo, sulcos, rótulo e furo.
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} raio
 * @param {{ corpo?: string, sulco?: string, rotulo?: string, furo?: string }} [cores]
 */
export function desenharVinil(ctx, cx, cy, raio, { corpo = '#111111', sulco = 'rgba(255, 255, 255, 0.07)', rotulo = '#F2AE14', furo = '#F1E8D6' } = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, raio, 0, Math.PI * 2);
  ctx.fillStyle = corpo;
  ctx.fill();
  ctx.lineWidth = Math.max(1, raio / 260);
  ctx.strokeStyle = sulco;
  for (let r = raio * 0.38; r < raio * 0.96; r += Math.max(4, raio / 60)) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, raio * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = rotulo;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, raio * 0.04, 0, Math.PI * 2);
  ctx.fillStyle = furo;
  ctx.fill();
  ctx.restore();
}

/**
 * Cabeçalho editorial: nome do jogo à esquerda, complemento à direita e um filete grosso embaixo.
 * Ocupa de SEGURA.topo até SEGURA.topo + 64.
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema @param {string} esquerda @param {string} [direita]
 */
export function desenharCabecalho(ctx, tema, esquerda, direita = '') {
  const base = SEGURA.topo + 34;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 30px ${FONTE_TEXTO}`;
  espacarLetras(ctx, 5);
  ctx.fillStyle = tema.tinta;
  ctx.textAlign = 'left';
  ctx.fillText(esquerda.toUpperCase(), MARGEM, base);
  if (direita) {
    ctx.textAlign = 'right';
    espacarLetras(ctx, 2);
    // O espaçamento entra depois da última letra: compensa para alinhar com a margem.
    ctx.fillText(direita.toUpperCase(), LARGURA - MARGEM + 2, base);
  }
  ctx.fillRect(MARGEM, base + 26, LARGURA - MARGEM * 2, 4);
  ctx.restore();
}

/** Seta desenhada com linhas, apontando para a direita. */
function desenharSeta(/** @type {CanvasRenderingContext2D} */ ctx, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {string} */ cor) {
  ctx.save();
  ctx.strokeStyle = cor;
  ctx.lineWidth = 7;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy);
  ctx.lineTo(cx + 16, cy);
  ctx.moveTo(cx + 2, cy - 16);
  ctx.lineTo(cx + 18, cy);
  ctx.lineTo(cx + 2, cy + 16);
  ctx.stroke();
  ctx.restore();
}

/**
 * Bloco de chamada em cor sólida com a pergunta e o link do jogo; crédito do Deezer embaixo.
 * Ocupa de `topo` até topo+200 (por padrão termina em SEGURA.base).
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema
 * @param {{ pergunta: string, endereco: string, credito?: string | null, topo?: number }} dados
 */
export function desenharChamada(ctx, tema, { pergunta, endereco, credito = TEXTOS_COMPARTILHAR.credito, topo = SEGURA.base - 200 }) {
  const x = MARGEM;
  const largura = LARGURA - MARGEM * 2;
  const altura = 200;
  ctx.save();
  caminhoArredondado(ctx, x, topo, largura, altura, 10);
  ctx.fillStyle = tema.destaque;
  ctx.fill();

  // Botão redondo com seta.
  const r = 50;
  const bx = x + largura - 44 - r;
  const by = topo + altura / 2;
  ctx.fillStyle = tema.sobreDestaque;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  desenharSeta(ctx, bx, by, tema.destaque);

  // Textos.
  const xTexto = x + 48;
  const larguraTexto = bx - r - 32 - xTexto;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = tema.sobreDestaque;
  const tamPergunta = tamanhoQueCabe((t, s) => ((ctx.font = `800 ${s}px ${FONTE_TITULO}`), ctx.measureText(t).width), pergunta, larguraTexto, 48, 30);
  ctx.font = `800 ${tamPergunta}px ${FONTE_TITULO}`;
  ctx.fillText(pergunta, xTexto, topo + 90);
  const tamEndereco = tamanhoQueCabe((t, s) => ((ctx.font = `600 ${s}px ${FONTE_TEXTO}`), ctx.measureText(t).width), endereco, larguraTexto, 32, 22);
  ctx.font = `600 ${tamEndereco}px ${FONTE_TEXTO}`;
  ctx.fillText(endereco, xTexto, topo + 148);
  // Sublinhado do link.
  const larguraEndereco = ctx.measureText(endereco).width;
  ctx.fillRect(xTexto, topo + 158, larguraEndereco, 3);

  if (credito) {
    ctx.textAlign = 'left';
    ctx.fillStyle = tema.suave;
    ctx.font = `500 24px ${FONTE_TEXTO}`;
    ctx.fillText(credito, MARGEM, topo + altura + 56);
  }
  ctx.restore();
}
