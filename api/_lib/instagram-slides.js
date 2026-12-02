// Slides do carrossel do Instagram para cada notícia do Caderno HDL.
//
// Identidade visual do perfil @hdlsolucoes (fundo creme, Inter, laranja de destaque).
// Pipeline: layout satori (SVG) → resvg (RGBA) → JPEG (jpeg-js). O Instagram só aceita JPEG
// por URL pública.
import { readFile } from 'node:fs/promises';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';

export const LARGURA = 1080;
export const ALTURA = 1350;

const MARGEM = 88;
const CREME = '#F5F1E8';
const TINTA = '#0C0902';
const LARANJA = '#E19F36';
const CINZA = '#7E7A70';
const FILETE = '#CFC9BC';

// Mesmos rótulos de src/caderno (dados.js usa import.meta.env, não roda em Node).
const CATEGORIAS = {
  ia: 'Inteligência Artificial',
  seguranca: 'Segurança',
  desenvolvimento: 'Desenvolvimento',
  nuvem: 'Nuvem & Infra',
  hardware: 'Hardware',
  mobile: 'Mobile',
  negocios: 'Negócios & Startups',
  ciencia: 'Ciência & Espaço',
};

const rotuloCategoria = (id) => CATEGORIAS[id] || 'Tecnologia';

/* ---------- Texto ---------- */

// As fontes embutidas são só o subset latin: troca por espaço tudo que ficar fora de
// U+0020-007E, U+00A0-00FF, pontuação geral U+2010-2027/2030-205E, € e ™.
function limpar(texto) {
  return String(texto ?? '')
    .replace(/[^ -~ -ÿ‐-‧‰-⁞€™]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Descreve (sem renderizar) os slides do carrossel: capa, 1-2 de pontos e CTA. */
export function descreverSlides(post) {
  const slides = [{
    tipo: 'capa',
    categoria: post?.categoria,
    rotulo: limpar(rotuloCategoria(post?.categoria)),
    titulo: limpar(post?.titulo),
    subtitulo: limpar(post?.subtitulo),
  }];

  const pontos = (Array.isArray(post?.pontosChave) ? post.pontosChave : [])
    .map(limpar)
    .filter(Boolean)
    .slice(0, 4);

  if (pontos.length === 0) {
    slides.push({
      tipo: 'pontos', titulo: 'Em resumo', pontos: [limpar(post?.resumo)], inicio: 1, numerar: false,
    });
  } else {
    for (let i = 0; i < pontos.length; i += 2) {
      slides.push({
        tipo: 'pontos', titulo: 'Pontos-chave', pontos: pontos.slice(i, i + 2), inicio: i + 1, numerar: true,
      });
    }
  }

  slides.push({
    tipo: 'cta',
    titulo: 'A notícia completa está no',
    destaque: 'link da bio.',
    newsletter: 'Assine a newsletter gratuita e receba o resumo do dia no seu e-mail, toda manhã.',
  });
  return slides;
}

export function contarSlides(post) {
  return descreverSlides(post).length;
}

/* ---------- Fontes ---------- */

let fontesCache = null;
function carregarFontes() {
  if (!fontesCache) {
    const ler = (nome) => readFile(new URL(`../_assets/fontes/${nome}`, import.meta.url));
    const pesos = [400, 600, 700, 800];
    fontesCache = Promise.all(pesos.map((p) => ler(`inter-latin-${p}-normal.woff`)))
      .then((dados) => dados.map((data, i) => ({
        name: 'Inter', data, weight: pesos[i], style: 'normal',
      })))
      .catch((erro) => {
        fontesCache = null;
        throw erro;
      });
  }
  return fontesCache;
}

/* ---------- Layout (vnodes do satori) ---------- */

const div = (style, ...filhos) => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children: filhos.length <= 1 ? filhos[0] : filhos },
});

const caixaAlta = (t) => t.toLocaleUpperCase('pt-BR');

// Rótulo: quadradinho laranja + texto em caixa alta com espaçamento largo.
function rotulo(texto) {
  return div(
    { alignItems: 'center' },
    div({
      width: 14, height: 14, backgroundColor: LARANJA, marginRight: 18,
    }),
    div({
      fontFamily: 'Inter', fontWeight: 700, fontSize: 22, letterSpacing: '0.3em', color: TINTA,
    }, caixaAlta(texto)),
  );
}

// Logo "escadinha": colunas de 1, 2, 3 e 3 quadrados pretos alinhadas pela base, com um
// quadrado laranja acima da 4ª coluna (4 linhas no total).
function logo() {
  const q = 22;
  const vao = 5;
  const colunas = [1, 2, 3, 4];
  const linhas = Math.max(...colunas);
  const quadrados = [];
  colunas.forEach((qtd, c) => {
    for (let i = 0; i < qtd; i += 1) {
      quadrados.push(div({
        position: 'absolute',
        left: c * (q + vao),
        top: (linhas - 1 - i) * (q + vao),
        width: q,
        height: q,
        backgroundColor: c === colunas.length - 1 && i === qtd - 1 ? LARANJA : TINTA,
      }));
    }
  });
  return div({
    position: 'absolute',
    right: MARGEM,
    top: 80,
    width: colunas.length * q + (colunas.length - 1) * vao,
    height: linhas * q + (linhas - 1) * vao,
  }, ...quadrados);
}

function topo() {
  return [
    div({ position: 'absolute', left: MARGEM, top: 80 }, rotulo('Caderno HDL')),
    logo(),
  ];
}

function rodape(indicador) {
  return div(
    {
      position: 'absolute', left: MARGEM, right: MARGEM, bottom: 80, justifyContent: 'space-between', alignItems: 'flex-end',
    },
    div(
      { flexDirection: 'column' },
      div({
        width: 240, height: 2, backgroundColor: FILETE, marginBottom: 26,
      }),
      div({
        fontFamily: 'Inter', fontWeight: 700, fontSize: 28, color: TINTA,
      }, '@hdlsolucoes'),
      div({
        fontFamily: 'Inter', fontWeight: 400, fontSize: 22, color: CINZA, marginTop: 8,
      }, 'Caderno HDL · notícias de tecnologia'),
    ),
    indicador ? div({
      fontFamily: 'Inter', fontWeight: 600, fontSize: 28, color: CINZA,
    }, indicador) : null,
  );
}

// Separa o título em palavras: a última (com ponto final) vai em laranja.
function partesTitulo(titulo) {
  const palavras = caixaAlta(titulo).split(' ').filter(Boolean);
  if (palavras.length === 0) return [];
  const ultima = palavras.pop();
  const fecha = /[.?!…]$/.test(ultima) ? ultima : `${ultima}.`;
  return [...palavras.map((texto) => ({ texto })), { texto: fecha, destaque: true }];
}

// Uma div por palavra, com flex-wrap, para colorir só o trecho de destaque.
function manchete(partes, tam) {
  return div(
    { flexWrap: 'wrap', columnGap: Math.round(tam * 0.26) },
    ...partes.map((p) => div({
      fontFamily: 'Inter',
      fontWeight: 800,
      fontSize: tam,
      lineHeight: 1.06,
      letterSpacing: '-0.02em',
      color: p.destaque ? LARANJA : TINTA,
    }, p.texto)),
  );
}

function tamanhoTitulo(texto) {
  if (texto.length <= 45) return 92;
  if (texto.length <= 70) return 78;
  if (texto.length <= 95) return 66;
  return 56;
}

const apoio = (texto) => div({
  fontFamily: 'Inter', fontWeight: 400, fontSize: 34, lineHeight: 1.35, color: CINZA, marginTop: 40, maxWidth: 918,
}, texto);

function blocoPrincipal(...filhos) {
  return div(
    {
      position: 'absolute', left: MARGEM, right: MARGEM, top: 220, bottom: 300, flexDirection: 'column', justifyContent: 'center',
    },
    ...filhos.filter(Boolean),
  );
}

function layoutCapa(s) {
  return [
    ...topo(),
    blocoPrincipal(
      div({ marginBottom: 44 }, rotulo(s.rotulo)),
      manchete(partesTitulo(s.titulo), tamanhoTitulo(s.titulo)),
      s.subtitulo ? apoio(s.subtitulo) : null,
    ),
    rodape('Deslize ›'),
  ];
}

function layoutPontos(s, n, total) {
  const maxChars = Math.max(...s.pontos.map((p) => p.length));
  const fonte = maxChars > 150 ? 36 : 40;
  const linhas = s.numerar ? 6 : 12;
  return [
    ...topo(),
    blocoPrincipal(
      div({ marginBottom: 20 }, rotulo(s.numerar ? 'Pontos-chave' : 'Em resumo')),
      ...s.pontos.map((p, i) => div(
        {
          alignItems: 'flex-start',
          paddingTop: 44,
          paddingBottom: s.numerar ? 44 : 0,
          borderTop: `2px solid ${FILETE}`,
          marginTop: i === 0 ? 20 : 0,
        },
        s.numerar ? div({
          fontFamily: 'Inter', fontWeight: 800, fontSize: 72, letterSpacing: '-0.02em', color: LARANJA, width: 150, flexShrink: 0, lineHeight: 1,
        }, String(s.inicio + i).padStart(2, '0')) : null,
        div({
          fontFamily: 'Inter', fontWeight: 600, fontSize: fonte, lineHeight: 1.3, color: TINTA, flexGrow: 1, flexShrink: 1, lineClamp: linhas,
        }, p),
      )),
    ),
    rodape(`${n}/${total}`),
  ];
}

function layoutCta(s) {
  const palavras = (texto, destaque) => caixaAlta(texto).split(' ').filter(Boolean).map((t) => ({ texto: t, destaque }));
  return [
    ...topo(),
    blocoPrincipal(
      div({ marginBottom: 44 }, rotulo('Continue lendo')),
      manchete([...palavras(s.titulo, false), ...palavras(s.destaque, true)], 92),
      apoio(s.newsletter),
    ),
    rodape(null),
  ];
}

function vnodeSlide(s, n, total) {
  let conteudo;
  if (s.tipo === 'capa') conteudo = layoutCapa(s);
  else if (s.tipo === 'pontos') conteudo = layoutPontos(s, n, total);
  else conteudo = layoutCta(s);
  return div(
    {
      position: 'relative', width: LARGURA, height: ALTURA, backgroundColor: CREME, overflow: 'hidden',
    },
    ...conteudo.filter(Boolean),
  );
}

/** Renderiza o slide `n` (1-based) como JPEG 1080x1350. */
export async function renderizarSlide(post, n) {
  const slides = descreverSlides(post);
  if (!Number.isInteger(n) || n < 1 || n > slides.length) {
    throw new RangeError(`Slide ${n} fora do intervalo (1-${slides.length})`);
  }
  const fontes = await carregarFontes();
  const svg = await satori(vnodeSlide(slides[n - 1], n, slides.length), {
    width: LARGURA, height: ALTURA, fonts: fontes,
  });
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: LARGURA } }).render();
  const jpg = jpeg.encode({ data: img.pixels, width: img.width, height: img.height }, 88);
  return Buffer.from(jpg.data);
}
