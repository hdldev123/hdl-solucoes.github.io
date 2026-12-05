// @ts-check
// Imagem de compartilhamento do Disco de Ouro, 9:16 (1080×1920), desenhada no navegador com <canvas>.
// Visual de capa de disco: papel creme, tinta preta e dourado, bordas nítidas, sem brilho nem desfoque.
// A base comum vem de ../../compartilhar/cartaz.js; aqui ficam só as composições deste jogo.
// As capas vêm do servidor de imagens do Deezer, que libera CORS; capa que falhar vira arte própria.
import {
  ALTURA, LARGURA, MARGEM, SEGURA, TEMAS, FONTE_TEXTO, FONTE_TITULO,
  carregarFontes, carregarImagem, caminhoArredondado, criarCanvas, desenharCabecalho, desenharChamada,
  desenharFundo, desenharGrao, desenharImagemArredondada, desenharVinil, espacarLetras, paraBlob, quebrarLinhas,
} from '../../compartilhar/cartaz.js';
import { enderecoCurto } from '../../compartilhar/textos.js';
import { coresDaArte } from '../arte.js';
import { ANOS, ROTAS } from '../contrato.js';
import { TEXTOS } from '../textos.js';

export { LARGURA, ALTURA };

const TEMA = TEMAS.discoDeOuro;
const VINIL = '#17130F';

/**
 * @typedef {{ ano: number, musica: import('../contrato.js').Musica }} ItemImagem
 * @typedef {{ tipo: 'escolhas' | 'campea', itens: ItemImagem[], totalAnos?: number }} OpcoesImagem
 */

// Área da grade de capas no tipo 'escolhas' (entre o título e a chamada).
const GRADE = { topo: 700, altura: 660 };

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
 * Arte própria (música sem capa): um vinil com rótulo na cor derivada do id, sobre fundo escuro.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} lado @param {string} id
 */
function desenharArteSemCapa(ctx, x, y, lado, id) {
  const c = coresDaArte(id);
  ctx.save();
  ctx.fillStyle = '#2A241D';
  ctx.fillRect(x, y, lado, lado);
  desenharVinil(ctx, x + lado / 2, y + lado / 2, lado * 0.44, { corpo: VINIL, rotulo: c.rotulo, furo: '#2A241D' });
  ctx.restore();
}

/**
 * Capa (ou arte própria) com cantos levemente arredondados.
 * @param {CanvasRenderingContext2D} ctx @param {ItemImagem} item @param {number} x @param {number} y @param {number} lado
 * @param {Map<string, HTMLImageElement>} imagens
 */
function desenharCapa(ctx, item, x, y, lado, imagens) {
  const img = item.musica.capa ? imagens.get(item.musica.capa) : null;
  const raio = Math.max(2, lado * 0.02);
  if (img) desenharImagemArredondada(ctx, img, x, y, lado, lado, raio);
  else {
    ctx.save();
    caminhoArredondado(ctx, x, y, lado, lado, raio);
    ctx.clip();
    desenharArteSemCapa(ctx, x, y, lado, item.musica.id);
    ctx.restore();
  }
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

/**
 * Selo redondo de loja de discos, levemente girado, com texto em duas linhas.
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} raio @param {string[]} linhas
 */
function desenharSelo(ctx, cx, cy, raio, linhas) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0, 0, raio, 0, Math.PI * 2);
  ctx.fillStyle = TEMA.destaque;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, raio - 10, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = TEMA.tinta;
  ctx.stroke();
  ctx.fillStyle = TEMA.tinta;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(raio * 0.3)}px ${FONTE_TITULO}`;
  const passo = raio * 0.34;
  linhas.forEach((l, i) => ctx.fillText(l, 0, (i - (linhas.length - 1) / 2) * passo + 2));
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {ItemImagem} item @param {Map<string, HTMLImageElement>} imagens */
function desenharCampea(ctx, item, imagens) {
  const lado = 680;
  const capaX = MARGEM;
  const capaY = 360;

  // Vinil saindo da capa para a direita (fica atrás dela).
  desenharVinil(ctx, capaX + lado - 70, capaY + lado / 2, 320, { corpo: VINIL, rotulo: TEMA.destaque, furo: TEMA.papel });
  // Sombra dura deslocada, como impressão em offset.
  ctx.fillStyle = TEMA.tinta;
  ctx.fillRect(capaX + 16, capaY + 16, lado, lado);
  desenharCapa(ctx, item, capaX, capaY, lado, imagens);
  desenharSelo(ctx, capaX + lado + 40, capaY + 40, 96, ['MINHA', 'CAMPEÃ']);

  // Título e artista, alinhados à esquerda.
  const largura = LARGURA - MARGEM * 2;
  const titulo = item.musica.titulo;
  let tam = 88;
  /** @type {string[]} */
  let linhas = [];
  for (; tam >= 60; tam -= 4) {
    ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
    linhas = quebrarLinhas((t) => ctx.measureText(t).width, titulo, largura, 2);
    if (!linhas.some((l) => l.endsWith('…'))) break;
  }
  tam = Math.max(tam, 60);
  ctx.save();
  ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
  espacarLetras(ctx, -2);
  ctx.textAlign = 'left';
  ctx.fillStyle = TEMA.tinta;
  let base = capaY + lado + 16 + 32 + tam;
  for (const l of linhas) {
    ctx.fillText(l, MARGEM - 3, base);
    base += Math.round(tam * 1.05);
  }
  espacarLetras(ctx, 0);
  ctx.font = `600 40px ${FONTE_TEXTO}`;
  ctx.fillStyle = TEMA.suave;
  const artista = quebrarLinhas((t) => ctx.measureText(t).width, item.musica.artista, largura - 200, 1)[0] ?? '';
  const yArtista = base - Math.round(tam * 1.05) + 64;
  ctx.fillText(artista, MARGEM, yArtista);
  ctx.font = `800 40px ${FONTE_TITULO}`;
  ctx.fillStyle = TEMA.tinta;
  ctx.textAlign = 'right';
  ctx.fillText(String(item.ano), LARGURA - MARGEM, yArtista);
  ctx.restore();
}

/** Etiqueta reta com o ano no canto inferior esquerdo da capa. @param {CanvasRenderingContext2D} ctx @param {number} ano @param {number} x @param {number} y @param {number} lado */
function desenharAno(ctx, ano, x, y, lado) {
  const tam = Math.max(15, Math.round(lado * 0.15));
  ctx.save();
  ctx.font = `700 ${tam}px ${FONTE_TEXTO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const texto = String(ano);
  const padX = Math.round(tam * 0.4);
  const alt = Math.round(tam * 1.5);
  const larg = Math.ceil(ctx.measureText(texto).width) + padX * 2;
  ctx.fillStyle = TEMA.tinta;
  ctx.fillRect(x, y + lado - alt, larg, alt);
  ctx.fillStyle = TEMA.papel;
  ctx.fillText(texto, x + padX, y + lado - alt / 2 + 1);
  ctx.restore();
}

/** @param {CanvasRenderingContext2D} ctx @param {ItemImagem[]} itens @param {Map<string, HTMLImageElement>} imagens */
function desenharEscolhas(ctx, itens, imagens) {
  const n = itens.length;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = `800 124px ${FONTE_TITULO}`;
  espacarLetras(ctx, -4);
  ctx.fillStyle = TEMA.tinta;
  ctx.fillText('Meu Disco', MARGEM - 4, 470);
  // "de Ouro" com "Ouro" sobre uma faixa dourada, como marca-texto.
  const de = 'de ';
  const larguraDe = ctx.measureText(de).width;
  const larguraOuro = ctx.measureText('Ouro').width;
  ctx.fillStyle = TEMA.destaque;
  ctx.fillRect(MARGEM - 4 + larguraDe - 14, 600 - 92, larguraOuro + 28, 110);
  ctx.fillStyle = TEMA.tinta;
  ctx.fillText(de, MARGEM - 4, 600);
  ctx.fillText('Ouro', MARGEM - 4 + larguraDe, 600);
  espacarLetras(ctx, 0);
  ctx.font = `600 38px ${FONTE_TEXTO}`;
  ctx.fillStyle = TEMA.suave;
  ctx.fillText(`${n} ${n === 1 ? 'música' : 'músicas'}, uma por ano`, MARGEM, 668);
  ctx.restore();

  const largura = LARGURA - MARGEM * 2;
  const { colunas, lado, gap, linhas } = layoutGrade(n, largura, GRADE.altura);
  const alturaGrade = linhas * lado + (linhas - 1) * gap;
  const y0 = GRADE.topo + Math.floor((GRADE.altura - alturaGrade) / 2);
  for (let i = 0; i < n; i++) {
    const linha = Math.floor(i / colunas);
    const x = MARGEM + (i % colunas) * (lado + gap);
    const y = y0 + linha * (lado + gap);
    desenharCapa(ctx, itens[i], x, y, lado, imagens);
    if (lado >= 70) desenharAno(ctx, itens[i].ano, x, y, lado);
  }
}

/** @param {OpcoesImagem} opcoes @returns {Promise<Blob>} */
export async function gerarImagem({ tipo, itens }) {
  await carregarFontes();
  const lista = tipo === 'campea' ? itens.slice(0, 1) : itens.slice(0, ANOS.length);
  const grande = tipo === 'campea' || (lista.length > 0 && layoutGrade(lista.length, LARGURA - MARGEM * 2, GRADE.altura).lado > 250);
  const imagens = await carregarCapas(lista, grande);

  const { canvas, ctx } = criarCanvas();
  desenharFundo(ctx, TEMA);

  if (tipo === 'campea') {
    desenharCabecalho(ctx, TEMA, TEXTOS.jogo.nome);
    if (lista[0]) desenharCampea(ctx, lista[0], imagens);
  } else {
    const anos = lista.map((i) => i.ano);
    const faixa = anos.length > 1 ? `${Math.min(...anos)}–${Math.max(...anos)}` : String(anos[0] ?? '');
    desenharCabecalho(ctx, TEMA, TEXTOS.jogo.nome, faixa);
    desenharEscolhas(ctx, lista, imagens);
  }

  desenharChamada(ctx, TEMA, {
    pergunta: tipo === 'campea' ? 'Qual seria a sua campeã?' : 'Monte o seu Disco de Ouro',
    endereco: enderecoCurto(ROTAS.jogo),
    topo: SEGURA.base - 200,
  });
  desenharGrao(ctx, TEMA, lista.length || 1);
  return paraBlob(canvas);
}
