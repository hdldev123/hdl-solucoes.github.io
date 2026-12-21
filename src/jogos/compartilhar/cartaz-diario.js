// @ts-check
// Peças comuns das imagens 9:16 dos jogos diários (Panelinhas, Emojionário, Quanto Custava?, Rumo Certo, Coroas, Tarja Preta,
// Colmeia e Termômetro). Mesma linguagem de cartaz do Primeiro Acorde e do Disco de Ouro (cartaz.js): cor chapada, bordas
// nítidas, tipografia grande à esquerda, filetes e grão. Sem brilho, sem desfoque e sem degradê.
// Nunca desenha resposta, palavra, letra, preço, cidade, título ou tabuleiro do dia: todo mundo joga o mesmo desafio.
import {
  LARGURA, MARGEM, SEGURA, FONTE_TITULO, FONTE_TEXTO,
  carregarFontes, criarCanvas, paraBlob, espacarLetras, tamanhoQueCabe, caminhoArredondado,
  desenharFundo, desenharGrao, desenharCabecalho, desenharChamada,
} from './cartaz.js';
import { enderecoCurto } from './textos.js';
import { rotaDoJogo } from '../diario/contrato.js';

/** @typedef {import('./cartaz.js').Tema} Tema */

/**
 * Uma cor forte por jogo, para a imagem ser reconhecida de longe no feed dos stories.
 * @type {Record<'panelinhas' | 'emojionario' | 'quantoCustava' | 'rumoCerto' | 'coroas' | 'tarjaPreta' | 'colmeia' | 'termometro', Tema>}
 */
export const TEMAS_DIARIOS = {
  // Roxo de festa com os quatro níveis da Panelinhas (amarelo, verde, azul e lilás).
  panelinhas: {
    papel: '#35195A', papel2: '#432470', tinta: '#FFF4E0',
    suave: 'rgba(255, 244, 224, 0.66)', linha: 'rgba(255, 244, 224, 0.24)',
    destaque: '#F9DF6D', sobreDestaque: '#2A1247', alerta: '#FF8A7A', grao: 'claro',
  },
  // Amarelo-emoji, tinta de nanquim e rosa-chiclete.
  emojionario: {
    papel: '#FFD23F', papel2: '#F4C42A', tinta: '#1B1530',
    suave: 'rgba(27, 21, 48, 0.68)', linha: 'rgba(27, 21, 48, 0.24)',
    destaque: '#FF4F79', sobreDestaque: '#1B1530', alerta: '#E2342A', grao: 'escuro',
  },
  // Verde-cédula com etiqueta de preço amarela.
  quantoCustava: {
    papel: '#0E5A43', papel2: '#136A50', tinta: '#F6F1E3',
    suave: 'rgba(246, 241, 227, 0.66)', linha: 'rgba(246, 241, 227, 0.24)',
    destaque: '#FFC233', sobreDestaque: '#10291F', alerta: '#FF7A5C', grao: 'claro',
  },
  // Azul de mapa com laranja de rota.
  rumoCerto: {
    papel: '#123C8C', papel2: '#1A4AA3', tinta: '#F1F4FF',
    suave: 'rgba(241, 244, 255, 0.68)', linha: 'rgba(241, 244, 255, 0.24)',
    destaque: '#FF8A3D', sobreDestaque: '#0E1F45', alerta: '#FF6B6B', grao: 'claro',
  },
  // Anil real com ouro de coroa e as cores das regiões do tabuleiro.
  coroas: {
    papel: '#24124A', papel2: '#30195E', tinta: '#FFF5E6',
    suave: 'rgba(255, 245, 230, 0.66)', linha: 'rgba(255, 245, 230, 0.24)',
    destaque: '#FFC93C', sobreDestaque: '#24124A', alerta: '#FF7A6B', grao: 'claro',
  },
  // Papel de dossiê, tarja preta e carimbo vermelho.
  tarjaPreta: {
    papel: '#F4F0E6', papel2: '#E8E2D3', tinta: '#111111',
    suave: 'rgba(17, 17, 17, 0.64)', linha: 'rgba(17, 17, 17, 0.22)',
    destaque: '#111111', sobreDestaque: '#F4F0E6', alerta: '#E3342F', grao: 'escuro',
  },
  // Noite azul-marinho com mel (as cores da tela do jogo).
  colmeia: {
    papel: '#0C1424', papel2: '#152036', tinta: '#F4F1E8',
    suave: 'rgba(244, 241, 232, 0.64)', linha: 'rgba(244, 241, 232, 0.24)',
    destaque: '#F7B928', sobreDestaque: '#0C1424', alerta: '#FF7A6B', grao: 'claro',
  },
  // Pêssego quente com vermelho de febre.
  termometro: {
    papel: '#FFE6D0', papel2: '#FAD6B8', tinta: '#2A1209',
    suave: 'rgba(42, 18, 9, 0.66)', linha: 'rgba(42, 18, 9, 0.22)',
    destaque: '#E4402F', sobreDestaque: '#FFF4EA', alerta: '#E4402F', grao: 'escuro',
  },
};

/** Linhas de base comuns (px). Herói e desenho de cada jogo cabem entre `eyebrow` e `numeros`. */
export const Y_DIARIO = Object.freeze({ eyebrow: 400, numeros: 1262, chamada: SEGURA.base - 200 });

/**
 * @typedef {{ valor: string, rotulo: string, destaque?: boolean }} Coluna
 * @typedef {{ atual: number, melhor: number } | null | undefined} SequenciaImagem
 * @typedef {{ valor: string, rotulo: string } | null | undefined} ComunidadeImagem frase pronta, ex.: { valor: '62%', rotulo: 'acertaram hoje' }
 */

/** Com menos jogadas que isto, a imagem não traz número da comunidade (o mesmo corte do Primeiro Acorde). */
export const MINIMO_COMUNIDADE = 10;

/**
 * O que a casca dos jogos diários entrega ao gerador da imagem, além do contexto da partida.
 * @typedef {{
 *   sequencia: { atual: number, melhor: number },
 *   comunidade: import('../diario/contrato.js').Comunidade | null,
 *   percentil: number | null,
 * }} ExtrasDaImagem
 */

/**
 * Frase da comunidade para a imagem. Em categorias: a parte de quem venceu hoje (todo código que não é 'x').
 * Em faixas: o percentil de quem venceu (a parte que ficou atrás), só acima de 0. Null com poucas jogadas ou sem dado.
 * @param {ExtrasDaImagem['comunidade']} comunidade @param {number | null} percentil
 * @param {{ vitorias?: string, percentil?: string }} rotulos ex.: { vitorias: 'acertaram hoje' } ou { percentil: 'foram mais lentos' }
 * @returns {ComunidadeImagem}
 */
export function comunidadeDaImagem(comunidade, percentil, rotulos) {
  if (!comunidade || !(comunidade.total >= MINIMO_COMUNIDADE)) return null;
  if (comunidade.tipo === 'faixas') {
    if (!rotulos.percentil || typeof percentil !== 'number' || !(percentil > 0)) return null;
    return { valor: `${Math.min(100, Math.round(percentil))}%`, rotulo: rotulos.percentil };
  }
  if (!rotulos.vitorias || comunidade.codigos.length !== comunidade.pessoas.length) return null;
  const vitorias = comunidade.codigos.reduce((soma, codigo, i) => (codigo === 'x' ? soma : soma + (comunidade.pessoas[i] ?? 0)), 0);
  const parte = Math.round((vitorias / comunidade.total) * 100);
  return { valor: `${Math.min(100, Math.max(0, parte))}%`, rotulo: rotulos.vitorias };
}

/**
 * Colunas da faixa de números: comunidade (em destaque) e sequência.
 * @param {ComunidadeImagem} comunidade @param {SequenciaImagem} sequencia
 * @returns {Coluna[]}
 */
export function colunasDeNumeros(comunidade, sequencia) {
  /** @type {Coluna[]} */
  const colunas = [];
  if (comunidade) colunas.push({ valor: comunidade.valor, rotulo: comunidade.rotulo, destaque: true });
  const atual = sequencia?.atual ?? 0;
  const melhor = sequencia?.melhor ?? 0;
  if (atual > 0 || melhor > 0) {
    colunas.push({ valor: String(atual), rotulo: atual === 1 ? 'dia seguido' : 'dias seguidos' });
    colunas.push({ valor: String(melhor), rotulo: 'melhor sequência' });
  }
  return colunas;
}

/**
 * Faixa de números em colunas separadas por filetes (mesmo desenho do Primeiro Acorde).
 * @param {CanvasRenderingContext2D} ctx @param {Tema} tema @param {Coluna[]} colunas @param {number} [topo]
 */
export function desenharNumeros(ctx, tema, colunas, topo = Y_DIARIO.numeros) {
  if (colunas.length === 0) return;
  const largura = LARGURA - MARGEM * 2;
  const larguraColuna = largura / colunas.length;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = tema.linha;
  ctx.fillRect(MARGEM, topo, largura, 2);
  colunas.forEach((c, i) => {
    const x = MARGEM + i * larguraColuna;
    const xTexto = i === 0 ? x : x + 28;
    if (i > 0) {
      ctx.fillStyle = tema.linha;
      ctx.fillRect(x, topo + 22, 2, 96);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = c.destaque ? corDeNumeroEmDestaque(tema) : tema.tinta;
    ctx.font = `800 72px ${FONTE_TITULO}`;
    ctx.fillText(c.valor, xTexto, topo + 86);
    ctx.fillStyle = tema.suave;
    ctx.font = `600 24px ${FONTE_TEXTO}`;
    ctx.fillText(c.rotulo, xTexto, topo + 122);
  });
  ctx.restore();
}

/** No papel claro o destaque pode ser a própria tinta (Tarja Preta): usa o alerta para o número saltar. @param {Tema} tema */
function corDeNumeroEmDestaque(tema) {
  return tema.destaque === tema.tinta ? tema.alerta : tema.destaque;
}

/**
 * Eyebrow em caixa alta, com espaçamento.
 * @param {CanvasRenderingContext2D} ctx @param {string} texto @param {string} cor @param {number} [y]
 */
export function desenharEyebrow(ctx, texto, cor, y = Y_DIARIO.eyebrow) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 34px ${FONTE_TEXTO}`;
  espacarLetras(ctx, 4);
  ctx.fillStyle = cor;
  ctx.fillText(texto.toUpperCase(), MARGEM, y);
  ctx.restore();
}

/**
 * Texto do herói (Sora 800) no maior tamanho até `maximo` que caiba em `largura`. Devolve o tamanho usado.
 * @param {CanvasRenderingContext2D} ctx @param {string} texto @param {number} x @param {number} y
 * @param {{ cor: string, largura?: number, maximo?: number, minimo?: number, aperto?: number }} opcoes
 */
export function desenharHeroi(ctx, texto, x, y, { cor, largura = LARGURA - MARGEM * 2, maximo = 200, minimo = 90, aperto = 0.04 }) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const tam = tamanhoQueCabe((t, s) => ((ctx.font = `800 ${s}px ${FONTE_TITULO}`), ctx.measureText(t).width), texto, largura, maximo, minimo);
  ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
  espacarLetras(ctx, -Math.round(tam * aperto));
  ctx.fillStyle = cor;
  ctx.fillText(texto, x - Math.round(tam * aperto), y);
  ctx.restore();
  return tam;
}

/**
 * Frase de apoio abaixo do herói.
 * @param {CanvasRenderingContext2D} ctx @param {string} texto @param {string} cor @param {number} y @param {number} [tamanho]
 */
export function desenharApoio(ctx, texto, cor, y, tamanho = 40) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${tamanho}px ${FONTE_TEXTO}`;
  ctx.fillStyle = cor;
  ctx.fillText(texto, MARGEM, y);
  ctx.restore();
}

/**
 * Esqueleto comum: fundo, cabeçalho, o desenho do jogo, números, chamada com o link do jogo e grão.
 * @param {{
 *   tema: Tema, slug: string, titulo: string, numero: number, pergunta: string,
 *   comunidade?: ComunidadeImagem, sequencia?: SequenciaImagem, credito?: string | null,
 *   desenhar: (ctx: CanvasRenderingContext2D) => void,
 * }} dados
 * @returns {Promise<Blob>}
 */
export async function montarImagemDiaria({ tema, slug, titulo, numero, pergunta, comunidade, sequencia, credito = null, desenhar }) {
  await carregarFontes();
  const { canvas, ctx } = criarCanvas();
  desenharFundo(ctx, tema);
  desenhar(ctx);
  desenharCabecalho(ctx, tema, titulo, `Nº ${numero}`);
  desenharNumeros(ctx, tema, colunasDeNumeros(comunidade, sequencia));
  desenharChamada(ctx, tema, { pergunta, endereco: enderecoCurto(rotaDoJogo(slug)), credito, topo: Y_DIARIO.chamada });
  desenharGrao(ctx, tema, numero);
  return paraBlob(canvas);
}

/** "1 palpite" / "2 palpites". @param {number} n @param {string} um @param {string} varios */
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ---------- Formas ----------

/**
 * Hexágono com a ponta para cima.
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} r
 */
export function caminhoHexagono(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/**
 * Seta reta com ponta, girada: 0 = norte (para cima), em graus no sentido horário.
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} tamanho @param {number} graus
 * @param {string} cor @param {number} [espessura]
 */
export function desenharSetaGirada(ctx, cx, cy, tamanho, graus, cor, espessura = 7) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((graus * Math.PI) / 180);
  ctx.strokeStyle = cor;
  ctx.lineWidth = espessura;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  const m = tamanho / 2;
  ctx.beginPath();
  ctx.moveTo(0, m);
  ctx.lineTo(0, -m + 2);
  ctx.moveTo(-m * 0.62, -m * 0.38);
  ctx.lineTo(0, -m);
  ctx.lineTo(m * 0.62, -m * 0.38);
  ctx.stroke();
  ctx.restore();
}

/**
 * ✓ desenhado com linhas, centrado em (cx, cy).
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} tamanho @param {string} cor @param {number} [espessura]
 */
export function desenharVisto(ctx, cx, cy, tamanho, cor, espessura = 8) {
  const m = tamanho / 2;
  ctx.save();
  ctx.strokeStyle = cor;
  ctx.lineWidth = espessura;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(cx - m, cy + m * 0.05);
  ctx.lineTo(cx - m * 0.3, cy + m * 0.7);
  ctx.lineTo(cx + m, cy - m * 0.65);
  ctx.stroke();
  ctx.restore();
}

/**
 * ✕ desenhado com linhas, centrado em (cx, cy).
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} tamanho @param {string} cor @param {number} [espessura]
 */
export function desenharXis(ctx, cx, cy, tamanho, cor, espessura = 8) {
  const m = tamanho / 2;
  ctx.save();
  ctx.strokeStyle = cor;
  ctx.lineWidth = espessura;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(cx - m, cy - m);
  ctx.lineTo(cx + m, cy + m);
  ctx.moveTo(cx + m, cy - m);
  ctx.lineTo(cx - m, cy + m);
  ctx.stroke();
  ctx.restore();
}

/**
 * Coroa chapada (base, três pontas e bolinhas), com a base centrada em (cx, base).
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} base @param {number} largura @param {string} cor @param {string} [furo]
 */
export function desenharCoroa(ctx, cx, base, largura, cor, furo) {
  const l = largura;
  const a = l * 0.72;
  const x0 = cx - l / 2;
  const topo = base - a;
  ctx.save();
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(x0, base);
  ctx.lineTo(x0, topo + a * 0.3);
  ctx.lineTo(x0 + l * 0.27, topo + a * 0.58);
  ctx.lineTo(cx, topo + a * 0.12);
  ctx.lineTo(x0 + l * 0.73, topo + a * 0.58);
  ctx.lineTo(x0 + l, topo + a * 0.3);
  ctx.lineTo(x0 + l, base);
  ctx.closePath();
  ctx.fill();
  const r = l * 0.075;
  for (const [x, y] of [[x0, topo + a * 0.3], [cx, topo + a * 0.12], [x0 + l, topo + a * 0.3]]) {
    ctx.beginPath();
    ctx.arc(x, y - r * 0.6, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (furo) {
    ctx.fillStyle = furo;
    ctx.fillRect(x0, base - a * 0.2, l, a * 0.06);
  }
  ctx.restore();
}

/**
 * Retângulo arredondado com sombra chapada (cópia deslocada, sem desfoque), para a peça "saltar" do papel.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} l @param {number} a @param {number} r
 * @param {string} cor @param {string} sombra @param {number} [deslocamento]
 */
export function blocoComSombra(ctx, x, y, l, a, r, cor, sombra, deslocamento = 10) {
  ctx.save();
  caminhoArredondado(ctx, x + deslocamento, y + deslocamento, l, a, r);
  ctx.fillStyle = sombra;
  ctx.fill();
  caminhoArredondado(ctx, x, y, l, a, r);
  ctx.fillStyle = cor;
  ctx.fill();
  ctx.restore();
}

/**
 * Peça decorativa grande no fundo, girada, no tom `papel2` (dá profundidade sem roubar a cena, como o vinil do Primeiro Acorde).
 * @param {CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} graus @param {(ctx: CanvasRenderingContext2D) => void} desenhar
 */
export function desenharNoFundo(ctx, cx, cy, graus, desenhar) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((graus * Math.PI) / 180);
  desenhar(ctx);
  ctx.restore();
}
