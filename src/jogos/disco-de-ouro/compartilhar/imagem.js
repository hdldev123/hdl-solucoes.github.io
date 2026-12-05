// @ts-check
// Imagem de compartilhamento do Disco de Ouro, 9:16 (1080×1920), desenhada no navegador com <canvas>.
// Visual comum aos jogos vem de ../../compartilhar/cartaz.js; aqui ficam só as composições deste jogo.
// As capas vêm do servidor de imagens do Deezer, que libera CORS; capa que falhar vira arte própria.
import {
  ALTURA, LARGURA, MARGEM, SUAVE, TEMAS, TINTA, FONTE_TEXTO, FONTE_TITULO,
  carregarFontes, carregarImagem, caminhoArredondado, comAlfa, corMedia, criarCanvas, desenharChamada,
  desenharFundo, desenharImagemArredondada, desenharPilula, desfocar, paraBlob, quebrarLinhas, textoAceso,
} from '../../compartilhar/cartaz.js';
import { enderecoCurto } from '../../compartilhar/textos.js';
import { coresDaArte } from '../arte.js';
import { ANOS, ROTAS } from '../contrato.js';
import { TEXTOS } from '../textos.js';

export { LARGURA, ALTURA };

const TEMA = TEMAS.discoDeOuro;

/**
 * @typedef {{ ano: number, musica: import('../contrato.js').Musica }} ItemImagem
 * @typedef {{ tipo: 'escolhas' | 'campea', itens: ItemImagem[], totalAnos?: number }} OpcoesImagem
 */

// Área da grade de capas no tipo 'escolhas' (tudo dentro da zona segura, entre o subtítulo e a chamada).
const GRADE = { topo: 540, altura: 820 };

/**
 * Grade de capas: o MENOR número de colunas em que tudo cabe na altura (capas o maior possível).
 * @param {number} n quantidade de capas @param {number} largura @param {number} altura
 * @returns {{ colunas: number, lado: number, gap: number, linhas: number }}
 */
export function layoutGrade(n, largura, altura) {
  const total = Math.max(1, Math.floor(n));
  if (total === 1) return { colunas: 1, lado: Math.floor(Math.min(640, largura, altura)), gap: 0, linhas: 1 };
  /** @param {number} c */
  const medidas = (c) => {
    const gap = c <= 3 ? 24 : c <= 6 ? 16 : 12;
    const lado = Math.floor((largura - gap * (c - 1)) / c);
    const linhas = Math.ceil(total / c);
    return { colunas: c, lado, gap, linhas };
  };
  for (let c = 1; c <= 10; c++) {
    const m = medidas(c);
    if (m.linhas * m.lado + (m.linhas - 1) * m.gap <= altura) return m;
  }
  return medidas(10);
}

/**
 * Disco de arte própria (música sem capa), recortado com cantos arredondados.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} lado @param {string} id
 */
function desenharArteSemCapa(ctx, x, y, lado, id) {
  const c = coresDaArte(id);
  const cx = x + lado / 2;
  const cy = y + lado / 2;
  ctx.save();
  caminhoArredondado(ctx, x, y, lado, lado, lado * 0.1);
  ctx.clip();
  ctx.fillStyle = c.vinil;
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
  ctx.fillStyle = TEMA.fundoBase;
  ctx.fill();
  ctx.restore();
}

/**
 * Capa (ou arte própria) com cantos arredondados e sombra.
 * @param {CanvasRenderingContext2D} ctx @param {ItemImagem} item @param {number} x @param {number} y @param {number} lado
 * @param {Map<string, HTMLImageElement>} imagens @param {{ raio?: number, sombra?: number, deslocamento?: number }} [opcoes]
 */
function desenharCapa(ctx, item, x, y, lado, imagens, { raio = lado * 0.1, sombra = lado * 0.12, deslocamento = lado * 0.04 } = {}) {
  const img = item.musica.capa ? imagens.get(item.musica.capa) : null;
  // Sombra: desenhada uma vez no formato da capa, antes do conteúdo recortado.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = sombra;
  ctx.shadowOffsetY = deslocamento;
  caminhoArredondado(ctx, x, y, lado, lado, raio);
  ctx.fillStyle = '#05080D';
  ctx.fill();
  ctx.restore();
  if (img) desenharImagemArredondada(ctx, img, x, y, lado, lado, raio);
  else desenharArteSemCapa(ctx, x, y, lado, item.musica.id);
}

/** Estrela de 4 pontas (só o caminho). @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} r */
function caminhoEstrela(ctx, cx, cy, r) {
  const f = r * 0.28;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const raio = i % 2 === 0 ? r : f;
    const px = cx + Math.cos(ang) * raio;
    const py = cy + Math.sin(ang) * raio;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Disco de vinil que sai de trás da capa. @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} raio */
function desenharVinil(ctx, cx, cy, raio) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, raio, 0, Math.PI * 2);
  ctx.fillStyle = '#07060A';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, raio, 0, Math.PI * 2);
  ctx.clip();
  // Sulcos finos.
  ctx.lineWidth = 1.2;
  for (let r = raio * 0.36; r < raio * 0.97; r += 6) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${Math.round(r) % 24 === 0 ? 0.1 : 0.04})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Reflexo em cone, como luz de palco sobre o vinil.
  for (const base of [-Math.PI / 4, (Math.PI * 3) / 4]) {
    const g = ctx.createRadialGradient(cx, cy, raio * 0.3, cx, cy, raio);
    g.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.09)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, raio, base - 0.28, base + 0.28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Borda do disco.
  ctx.beginPath();
  ctx.arc(cx, cy, raio - 1, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  // Rótulo com degradê do tema e furo central.
  const lr = raio * 0.3;
  const g = ctx.createLinearGradient(cx - lr, cy - lr, cx + lr, cy + lr);
  g.addColorStop(0, TEMA.destaque);
  g.addColorStop(1, TEMA.destaque2);
  ctx.beginPath();
  ctx.arc(cx, cy, lr, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, lr * 0.82, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = comAlfa('#1A1000', 0.25);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, raio * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = TEMA.fundoBase;
  ctx.fill();
}

/** '[r, g, b]' → '#RRGGBB'. @param {[number, number, number]} rgb */
function paraHex([r, g, b]) {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** @param {string | null} capa @param {boolean} grande */
function urlDaCapa(capa, grande) {
  return grande && capa ? capa.replace('/250x250-', '/500x500-') : capa;
}

/** Carrega as capas únicas, indexadas pela URL original da música. @param {ItemImagem[]} itens @param {boolean} grande */
async function carregarCapas(itens, grande) {
  /** @type {Map<string, HTMLImageElement>} */
  const imagens = new Map();
  const originais = [...new Set(itens.map((i) => i.musica.capa).filter((c) => typeof c === 'string'))];
  await Promise.all(
    originais.map(async (original) => {
      const img = await carregarImagem(/** @type {string} */ (urlDaCapa(original, grande)));
      if (img) imagens.set(/** @type {string} */ (original), img);
    }),
  );
  return imagens;
}

/** @param {CanvasRenderingContext2D} ctx @param {ItemImagem} item @param {Map<string, HTMLImageElement>} imagens */
function desenharCampea(ctx, item, imagens) {
  const centro = LARGURA / 2;
  const capa = item.musica.capa ? imagens.get(item.musica.capa) : null;

  // Capa desfocada esticada no fundo, em "screen", para o cartaz ganhar a cor da música.
  if (capa) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.globalCompositeOperation = 'screen';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(desfocar(capa), 0, 0, LARGURA, ALTURA);
    ctx.restore();
  }

  // Eyebrow com estrelas.
  ctx.save();
  ctx.font = `800 40px ${FONTE_TEXTO}`;
  if ('letterSpacing' in ctx) /** @type {any} */ (ctx).letterSpacing = '8px';
  ctx.textAlign = 'center';
  ctx.fillStyle = TEMA.destaque;
  ctx.shadowColor = comAlfa(TEMA.destaque, 0.6);
  ctx.shadowBlur = 24;
  const rotulo = TEXTOS.compartilhar.tituloCampea.toUpperCase();
  // O espaçamento de letras soma 8 px depois da última letra: compensa para centralizar de verdade.
  ctx.fillText(rotulo, centro + 4, 410);
  const meia = ctx.measureText(rotulo).width / 2;
  for (const lado of [-1, 1]) {
    caminhoEstrela(ctx, centro + lado * (meia + 56), 397, 17);
    ctx.fill();
    caminhoEstrela(ctx, centro + lado * (meia + 100), 385, 9);
    ctx.fill();
  }
  ctx.restore();

  // Herói: vinil saindo de trás da capa.
  const lado = 600;
  const capaX = centro - lado / 2 - 60;
  const capaY = 470;
  const vinilCx = capaX + lado / 2 + 150;
  const vinilCy = capaY + lado / 2;
  desenharVinil(ctx, vinilCx, vinilCy, 300);

  ctx.save();
  ctx.translate(capaX + lado / 2, capaY + lado / 2);
  ctx.rotate((-3 * Math.PI) / 180);
  const x = -lado / 2;
  const y = -lado / 2;
  desenharCapa(ctx, item, x, y, lado, imagens, { raio: 36, sombra: 60, deslocamento: 24 });
  caminhoArredondado(ctx, x, y, lado, lado, 36);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.stroke();
  ctx.restore();

  // Título e artista.
  ctx.textAlign = 'center';
  const largura = LARGURA - MARGEM * 2;
  const titulo = item.musica.titulo;
  let tam = 76;
  /** @type {string[]} */
  let linhas = [];
  for (; tam >= 56; tam -= 4) {
    ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
    linhas = quebrarLinhas((t) => ctx.measureText(t).width, titulo, largura, 2);
    if (!linhas.some((l) => l.endsWith('…')) || tam === 56) break;
  }
  ctx.font = `800 ${Math.max(tam, 56)}px ${FONTE_TITULO}`;
  let base = 1180;
  for (const l of linhas) {
    textoAceso(ctx, TEMA, l, centro, base, { brilho: 30, cores: ['#FFFFFF', '#FFE7A3'] });
    base += Math.round(tam * 1.12);
  }
  ctx.font = `600 40px ${FONTE_TEXTO}`;
  ctx.fillStyle = SUAVE;
  const [subtitulo] = quebrarLinhas((t) => ctx.measureText(t).width, `${item.musica.artista} · ${item.ano}`, largura, 1);
  ctx.fillText(subtitulo, centro, base + 4);
}

/** @param {CanvasRenderingContext2D} ctx @param {ItemImagem[]} itens @param {Map<string, HTMLImageElement>} imagens */
function desenharEscolhas(ctx, itens, imagens) {
  const centro = LARGURA / 2;
  const n = itens.length;
  ctx.textAlign = 'center';
  ctx.font = `800 88px ${FONTE_TITULO}`;
  textoAceso(ctx, TEMA, TEXTOS.compartilhar.tituloEscolhas, centro, 430, { brilho: 50 });
  ctx.font = `600 38px ${FONTE_TEXTO}`;
  ctx.fillStyle = SUAVE;
  ctx.fillText(`${n} ${n === 1 ? 'música' : 'músicas'} · uma por ano`, centro, 490);

  const largura = LARGURA - MARGEM * 2;
  const { colunas, lado, gap, linhas } = layoutGrade(n, largura, GRADE.altura);
  const alturaGrade = linhas * lado + (linhas - 1) * gap;
  const y0 = GRADE.topo + Math.floor((GRADE.altura - alturaGrade) / 2);
  for (let i = 0; i < n; i++) {
    const linha = Math.floor(i / colunas);
    const naLinha = linha === linhas - 1 ? n - linha * colunas : colunas;
    const larguraLinha = naLinha * lado + (naLinha - 1) * gap;
    const x = MARGEM + Math.floor((largura - larguraLinha) / 2) + (i % colunas) * (lado + gap);
    const y = y0 + linha * (lado + gap);
    desenharCapa(ctx, itens[i], x, y, lado, imagens, { sombra: Math.max(8, lado * 0.1), deslocamento: Math.max(3, lado * 0.03) });
    if (lado >= 70) desenharAno(ctx, itens[i].ano, x, y, lado);
  }
}

/** Pílula escura com o ano no canto inferior esquerdo da capa. @param {CanvasRenderingContext2D} ctx @param {number} ano @param {number} x @param {number} y @param {number} lado */
function desenharAno(ctx, ano, x, y, lado) {
  const tam = Math.max(16, lado * 0.16);
  ctx.save();
  ctx.font = `700 ${tam}px ${FONTE_TEXTO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const texto = String(ano);
  const padX = tam * 0.5;
  const alt = tam * 1.6;
  const larg = ctx.measureText(texto).width + padX * 2;
  const margem = Math.max(6, lado * 0.05);
  const px = x + margem;
  const py = y + lado - margem - alt;
  caminhoArredondado(ctx, px, py, larg, alt, alt / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fill();
  ctx.fillStyle = TINTA;
  ctx.fillText(texto, px + padX, py + alt / 2 + 1);
  ctx.restore();
}

/** @param {OpcoesImagem} opcoes @returns {Promise<Blob>} */
export async function gerarImagem({ tipo, itens, totalAnos = ANOS.length }) {
  void totalAnos;
  await carregarFontes();
  const lista = tipo === 'campea' ? itens.slice(0, 1) : itens.slice(0, ANOS.length);
  const grande = tipo === 'campea' || (lista.length > 0 && layoutGrade(lista.length, LARGURA - MARGEM * 2, GRADE.altura).lado > 250);
  const imagens = await carregarCapas(lista, grande);

  const { canvas, ctx } = criarCanvas();
  if (tipo === 'campea') {
    const capa = lista[0].musica.capa ? imagens.get(lista[0].musica.capa) : null;
    const rgb = capa ? corMedia(capa) : null;
    desenharFundo(ctx, TEMA, {
      semente: 1,
      brilhosExtras: [{ cor: rgb ? paraHex(rgb) : TEMA.destaque, x: 0.5, y: 0.42, raio: 0.8, forca: 0.55 }],
    });
  } else {
    desenharFundo(ctx, TEMA, { semente: lista.length });
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.save();
  ctx.font = `700 30px ${FONTE_TEXTO}`;
  desenharPilula(ctx, TEMA, TEXTOS.jogo.nome, LARGURA / 2, 260, { alinhar: 'centro' });
  ctx.restore();

  if (tipo === 'campea') desenharCampea(ctx, lista[0], imagens);
  else desenharEscolhas(ctx, lista, imagens);

  desenharChamada(ctx, TEMA, {
    pergunta: tipo === 'campea' ? 'Qual seria a sua campeã?' : 'Monte o seu Disco de Ouro',
    endereco: enderecoCurto(ROTAS.jogo),
  });
  return paraBlob(canvas);
}
