// Arte dos stories de datas comemorativas da HDL (JPEG 1080x1920).
//
// Todas as datas usam a mesma linguagem: desenhos feitos com os quadradinhos da "escadinha" do logo
// da HDL, a paleta da data predominando e o laranja da marca no detalhe. Em cima, o desenho; embaixo,
// uma faixa com borda em degraus e a mensagem.
import {
  LARGURA, ALTURA_STORY, MARGEM, CORES, limpar, div, logo, selo, manchete, partesMarcadas, renderizarJpeg,
} from './instagram-base.js';
import { TEMAS } from '../../src/cms/datas.js';

// O Instagram cobre o topo e o rodapé do story com a interface dele.
const SEGURA_TOPO = 250;
const TOPO_FAIXA = 1120;
const FIM_TEXTO = 1660;
const BRANCO = '#FFFFFF';

// Cada letra do desenho é uma cor de `cores`; "." é vazio.
const VISUAIS = {
  natal: {
    fundo: '#0B3B2A',
    faixa: '#A61E22',
    destaque: '#F5C542',
    respingo: CORES.creme,
    cores: {
      V: '#2E9E5B', v: '#46B873', R: '#D8322F', D: '#F5C542', O: CORES.laranja, T: '#8A5A2B',
    },
    desenho: [
      '......O......',
      '......v......',
      '.....vVV.....',
      '....vvRVV....',
      '.....vVV.....',
      '....vvVVV....',
      '...vDvVVRV...',
      '..vvvvVVVVV..',
      '...vvvVVVV...',
      '..vvRvVVDVV..',
      '.vvvvvVVVVVV.',
      'vvDvvvRVVVVDV',
      '.....TTT.....',
      '.....TTT.....',
    ],
  },
  'ano-novo': {
    fundo: '#101B3D',
    faixa: '#E9C46A',
    destaque: '#8A3A0E',
    texto: CORES.tinta,
    respingo: '#F5C542',
    cores: { D: '#F5C542', C: CORES.creme, O: CORES.laranja, A: '#6FA8FF' },
    desenho: [
      '......D......',
      '.D....C....D.',
      '..C...D...C..',
      '...D..A..D...',
      '....C.D.C....',
      '.....DOD.....',
      'DCDADOOODADCD',
      '.....DOD.....',
      '....C.D.C....',
      '...D..A..D...',
      '..C...D...C..',
      '.D....C....D.',
      '......D......',
    ],
  },
  amor: {
    fundo: '#5B1235',
    faixa: '#F7D9DF',
    destaque: '#B3204D',
    texto: CORES.tinta,
    respingo: '#F7B8C6',
    cores: { R: '#E5446D', r: '#F27C98', O: CORES.laranja, C: BRANCO },
    desenho: [
      '..RRR...RRR..',
      '.RrrRR.RRRRR.',
      'RrCrRRRRRRRRR',
      'RrrRRRRRRRRRR',
      'RrRRRRRRRRRRR',
      'RRRRRRRRRRRRR',
      '.RRRRRRRRRRR.',
      '..RRRRRRRRR..',
      '...RRRRRRR...',
      '....RRRRR....',
      '.....RRR.....',
      '......O......',
    ],
  },
  pascoa: {
    fundo: '#4B2E83',
    faixa: '#F6E7C1',
    destaque: '#6B3FB5',
    texto: CORES.tinta,
    respingo: '#CDB8F2',
    cores: { L: '#F4A6C6', A: '#7ED0C3', D: '#F5C542', O: CORES.laranja, C: BRANCO },
    desenho: [
      '....CCC....',
      '...CCCCC...',
      '..LLLLLLL..',
      '..LDLDLDL..',
      '.LLLLLLLLL.',
      '.CCCCCCCCC.',
      'AAOAAOAAOAA',
      'AAAAAAAAAAA',
      'ACACACACACA',
      'CCCCCCCCCCC',
      '.LLLLLLLLL.',
      '.LDLLDLLDL.',
      '..LLLLLLL..',
      '...CCCCC...',
    ],
  },
  brasil: {
    fundo: '#0A5C36',
    faixa: '#F7C600',
    destaque: '#0B3D91',
    texto: CORES.tinta,
    respingo: '#F7C600',
    cores: { V: '#12A150', Y: '#F7C600', B: '#1F4FB5', C: BRANCO },
    desenho: [
      'VVVVVVVVVVVVVVV',
      'VVVVVVVYVVVVVVV',
      'VVVVVYYYYYVVVVV',
      'VVVYYYBBBYYYVVV',
      'VYYYYCCBBBYYYYV',
      'VVVYYYBCCYYYVVV',
      'VVVVVYYYYYVVVVV',
      'VVVVVVVYVVVVVVV',
      'VVVVVVVVVVVVVVV',
    ],
  },
  junina: {
    fundo: '#1D2559',
    faixa: '#C8421F',
    destaque: '#FFD34D',
    respingo: '#FFD34D',
    cores: { R: '#E5442E', D: '#FFD34D', O: CORES.laranja, V: '#35B06A', A: '#5AA9F0', T: '#8A5A2B' },
    desenho: [
      'RRR.DDD.VVV.AAA',
      'RRR.DDD.VVV.AAA',
      'R.R.D.D.V.V.A.A',
      '...............',
      '.......O.......',
      '......OO.......',
      '......OOO......',
      '.....OODOO.....',
      '....OODDDOO....',
      '....ODDDDDO....',
      '.....ODDDO.....',
      '...TTTTTTTTT...',
      '..TT..TTT..TT..',
    ],
  },
  festa: {
    fundo: '#0E5E6F',
    faixa: '#F0592A',
    destaque: BRANCO,
    texto: '#1A0B04',
    respingo: '#FFE08A',
    cores: { R: '#E5442E', r: '#C2331F', D: '#FFD34D', O: CORES.laranja },
    desenho: [
      '...DD...DD...',
      '..D..D.D..D..',
      '..DD..D..DD..',
      '....DDDDD....',
      'RRRRRDDDRRRRR',
      'RRRRRDDDRRRRR',
      'rrrrrDDDrrrrr',
      '.RRRRDDDRRRR.',
      '.RRRRDDDRRRR.',
      '.RRRRDDDRRRR.',
      '.RRRRDDDRRRR.',
      '.RRRRDDDRRRR.',
    ],
  },
  hdl: {
    fundo: CORES.escuro,
    faixa: CORES.creme,
    destaque: '#A8620A',
    texto: CORES.tinta,
    respingo: CORES.laranja,
    cores: { C: CORES.creme, O: CORES.laranja },
    desenho: [
      '.........OOO',
      '.........OOO',
      '.........OOO',
      '......CCCCCC',
      '......CCCCCC',
      '......CCCCCC',
      '...CCCCCCCCC',
      '...CCCCCCCCC',
      '...CCCCCCCCC',
      'CCCCCCCCCCCC',
      'CCCCCCCCCCCC',
      'CCCCCCCCCCCC',
    ],
  },
};

const quadrado = (left, top, lado, cor, extra = {}) => div({
  position: 'absolute', left, top, width: lado, height: lado, backgroundColor: cor, ...extra,
});

/** Quadradinhos do desenho, centralizados na área de cima: [{ left, top, lado, cor }]. */
function celulasDoDesenho({ desenho, cores }) {
  const colunas = Math.max(...desenho.map((l) => l.length));
  const inicio = SEGURA_TOPO + 130;
  const altura = TOPO_FAIXA - 90 - inicio;
  const passo = Math.min(Math.floor(760 / colunas), Math.floor(altura / desenho.length));
  const vao = Math.round(passo / 5);
  const esquerda = Math.round((LARGURA - (colunas * passo - vao)) / 2);
  const topo = inicio + Math.round((altura - (desenho.length * passo - vao)) / 2);
  return desenho.flatMap((linha, l) => [...linha].map((letra, c) => (cores[letra] ? {
    left: esquerda + c * passo, top: topo + l * passo, lado: passo - vao, cor: cores[letra],
  } : null))).filter(Boolean);
}

// Quadradinhos soltos ao redor do desenho (neve, confete, brilho). Posições fixas: a mesma data
// gera sempre a mesma imagem. [x, y, lado, opacidade]
const RESPINGOS = [
  [96, 470, 18, 0.7], [178, 610, 12, 0.45], [70, 760, 14, 0.5], [214, 860, 20, 0.6], [120, 960, 12, 0.4],
  [250, 440, 12, 0.5], [936, 450, 14, 0.6], [860, 560, 20, 0.7], [984, 660, 12, 0.45], [900, 790, 14, 0.5],
  [972, 900, 20, 0.65], [842, 960, 12, 0.4], [60, 130, 14, 0.4], [330, 190, 12, 0.35], [560, 110, 16, 0.4],
  [780, 180, 12, 0.35], [1000, 120, 16, 0.4],
];

// Borda da faixa em degraus, como a escadinha do logo.
const DEGRAUS = [0, 1, 2, 1, 0, 0, 1, 0, 1, 2, 1, 0];
function faixa(cor) {
  const largura = LARGURA / DEGRAUS.length;
  const degrau = 30;
  return [
    div({
      position: 'absolute', left: 0, top: TOPO_FAIXA, width: LARGURA, height: ALTURA_STORY - TOPO_FAIXA, backgroundColor: cor,
    }),
    ...DEGRAUS.map((n, i) => (n ? div({
      position: 'absolute', left: i * largura, top: TOPO_FAIXA - n * degrau, width: largura, height: n * degrau + 1, backgroundColor: cor,
    }) : null)),
  ];
}

// Largura aproximada de cada letra da Inter em peso alto, em frações do tamanho da fonte.
function larguraLetra(c) {
  const letra = c.normalize('NFD')[0];
  if (/[iljI!.,:;'|]/.test(letra)) return 0.29;
  if (/[tfr -]/.test(letra)) return 0.39;
  if (/[mwMW]/.test(letra)) return 0.88;
  return /[A-Z0-9]/.test(letra) ? 0.74 : 0.61;
}

const larguraPalavra = (palavra, tamanho, espacamento) => [...palavra].reduce((soma, c) => soma + larguraLetra(c) + espacamento, 0) * tamanho;

/** Quantas linhas o texto deve ocupar, quebrando só entre palavras. Infinity se uma palavra não couber na linha. */
function contarLinhas(texto, tamanho, largura, espacamento = 0) {
  let linhas = 1;
  let x = 0;
  for (const palavra of texto.split(' ')) {
    const w = larguraPalavra(palavra, tamanho, espacamento);
    if (w > largura) return Infinity;
    if (x && x + w > largura) {
      linhas += 1;
      x = 0;
    }
    x += w + 0.26 * tamanho;
  }
  return linhas;
}

const TAMANHOS_TITULO = [160, 124, 104, 88, 76, 66, 56, 48, 40, 32];
const TAMANHOS_TEXTO = [44, 40, 36, 32, 28];
const LINHAS_TEXTO = 4;
const ALTURA_MENSAGEM = FIM_TEXTO - TOPO_FAIXA - 50;

/** Maiores tamanhos de título e mensagem que cabem na faixa, com a assinatura e sem cortar palavra. */
export function medirTextos(titulo, texto) {
  const limpo = limpar(titulo).replace(/\*/g, '');
  const mensagem = limpar(texto);
  const tamanhoTexto = TAMANHOS_TEXTO.find((t) => contarLinhas(mensagem, t, 900) <= LINHAS_TEXTO) || TAMANHOS_TEXTO.at(-1);
  const linhasTexto = mensagem ? Math.min(LINHAS_TEXTO, contarLinhas(mensagem, tamanhoTexto, 900)) : 0;
  const livre = ALTURA_MENSAGEM - 28 - linhasTexto * tamanhoTexto * 1.34 - 80;
  const tamanhoTitulo = TAMANHOS_TITULO.find((t) => contarLinhas(limpo, t, 900, -0.03) * t * 1.04 <= livre) || TAMANHOS_TITULO.at(-1);
  return { titulo: tamanhoTitulo, texto: tamanhoTexto };
}

/** Renderiza o story de uma data ({ nome, tema, titulo, texto }). */
export async function renderizarStoryData(data) {
  const v = VISUAIS[TEMAS[data?.tema] ? data.tema : 'hdl'];
  const texto = v.texto || CORES.creme;
  const { destaque } = v;
  const mensagem = limpar(data.texto);
  const tamanhos = medirTextos(data.titulo, data.texto);
  const celulas = celulasDoDesenho(v);
  // Respingo por cima do desenho pareceria defeito: só entram os que não encostam nele.
  const livre = ([x, y, lado]) => !celulas.some((c) => x < c.left + c.lado + 8 && x + lado + 8 > c.left && y < c.top + c.lado + 8 && y + lado + 8 > c.top);
  return renderizarJpeg(div(
    {
      position: 'relative', width: LARGURA, height: ALTURA_STORY, backgroundColor: v.fundo, overflow: 'hidden',
    },
    ...RESPINGOS.filter(livre).map(([x, y, lado, opacity]) => quadrado(x, y, lado, v.respingo, { opacity })),
    ...celulas.map((c) => quadrado(c.left, c.top, c.lado, c.cor)),
    ...faixa(v.faixa),
    div({ position: 'absolute', left: MARGEM, top: SEGURA_TOPO + 10 }, selo(limpar(data.nome), { fundo: CORES.creme, cor: CORES.tinta })),
    logo({ cor: CORES.creme, posicao: { right: MARGEM, top: SEGURA_TOPO + 8 } }),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: TOPO_FAIXA + 50, height: ALTURA_MENSAGEM, flexDirection: 'column', justifyContent: 'space-between', overflow: 'hidden',
      },
      div(
        { flexDirection: 'column' },
        manchete(partesMarcadas(data.titulo), {
          tamanho: tamanhos.titulo, cor: texto, corDestaque: destaque, altura: 1.04, espacamento: '-0.03em',
        }),
        mensagem ? div({
          fontFamily: 'Inter', fontWeight: 600, fontSize: tamanhos.texto, lineHeight: 1.34, color: texto, marginTop: 28, maxWidth: 920, lineClamp: LINHAS_TEXTO,
        }, mensagem) : null,
      ),
      div(
        { alignItems: 'center' },
        div({
          width: 16, height: 16, backgroundColor: destaque, marginRight: 18,
        }),
        div({
          fontFamily: 'Inter', fontWeight: 700, fontSize: 32, color: texto,
        }, 'Equipe HDL Soluções · @hdlsolucoes'),
      ),
    ),
  ), { qualidade: 92, largura: LARGURA, altura: ALTURA_STORY });
}
