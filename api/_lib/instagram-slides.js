// Slides do carrossel do Instagram para cada notícia do Caderno HDL.
//
// Pipeline: arte determinística (SVG) → PNG (resvg) → fundo de um layout satori (SVG) →
// resvg (RGBA) → JPEG (jpeg-js). O Instagram só aceita JPEG por URL pública.
import { readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';
import {
  Brain, Cloud, Cpu, Code2, Rocket, Shield, Smartphone, Telescope, Newspaper,
} from 'lucide-react';

export const LARGURA = 1080;
export const ALTURA = 1350;

const MARGEM = 80;
const MARINHO = '#0C121C';
const MARINHO_2 = '#111926';
const AMBAR = '#F9BC20';

// Mesmos ícones/matizes/rótulos de src/caderno (dados.js usa import.meta.env, não roda em Node).
const ICONES_CATEGORIA = {
  ia: Brain,
  seguranca: Shield,
  desenvolvimento: Code2,
  nuvem: Cloud,
  hardware: Cpu,
  mobile: Smartphone,
  negocios: Rocket,
  ciencia: Telescope,
};

const MATIZES = {
  ia: 268,
  seguranca: 350,
  desenvolvimento: 168,
  nuvem: 204,
  hardware: 22,
  mobile: 318,
  negocios: 142,
  ciencia: 242,
};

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
    .replace(/[^ -~ -ÿ‐-‧‰-⁞€™]/g, ' ')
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
    titulo: 'Leia a notícia completa no Caderno HDL',
    destaque: 'Link na bio',
    newsletter: 'Newsletter gratuita: o resumo do dia no seu e-mail, toda manhã.',
    assinatura: 'HDL Soluções',
  });
  return slides;
}

export function contarSlides(post) {
  return descreverSlides(post).length;
}

/* ---------- Arte determinística (porte de CapaGerada.jsx) ---------- */

function hash(texto) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function semente(n) {
  let s = n;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const faixa = (r, min, max) => min + r() * (max - min);

// hsl() -> hex, para não depender do parser de cores do rasterizador.
function hsl(matiz, s, l) {
  const sa = s / 100;
  const li = l / 100;
  const k = (n) => (n + matiz / 30) % 12;
  const a = sa * Math.min(li, 1 - li);
  const f = (n) => li - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

const CELULA = 60;

function gerar(categoria, slug) {
  const L = LARGURA;
  const A = ALTURA;
  const e = 1.7; // escala dos tamanhos em relação à arte 800x450 original
  const matiz = MATIZES[categoria] ?? 215;
  const r = semente(hash(`${categoria}:${slug}`));

  const blobs = [0, 1, 2].map((i) => ({
    cx: faixa(r, 0.1, 0.9) * L,
    cy: faixa(r, 0.05, 0.95) * A,
    raio: faixa(r, 190, 340) * e,
    matiz: (matiz + [0, 32, -26][i] + 360) % 360,
    opac: faixa(r, 0.5, 0.85),
  }));

  const ondas = [0, 1].map((i) => {
    const y = faixa(r, 0.45, 0.95) * A;
    const a1 = faixa(r, 40, 110) * e * (r() > 0.5 ? 1 : -1);
    const a2 = faixa(r, 40, 110) * e * (r() > 0.5 ? 1 : -1);
    return {
      d: `M -20 ${y.toFixed(1)} C ${(L * 0.3).toFixed(0)} ${(y + a1).toFixed(1)}, ${(L * 0.65).toFixed(0)} ${(y + a2).toFixed(1)}, ${L + 20} ${(y - a1 / 2).toFixed(1)}`,
      largura: i === 0 ? 2.5 : 1.6,
      opac: i === 0 ? 0.32 : 0.18,
    };
  });

  const arco = {
    cx: r() > 0.5 ? faixa(r, 0.7, 1) * L : faixa(r, 0, 0.3) * L,
    cy: faixa(r, 0.2, 0.8) * A,
    raio: faixa(r, 150, 230) * e,
  };

  const colunas = Math.floor(L / CELULA);
  const linhas = Math.floor(A / CELULA);
  const usadas = new Set();
  const pixels = [];
  const total = 5 + Math.floor(r() * 3);
  for (let i = 0; i < total * 3 && pixels.length < total; i += 1) {
    const c = 1 + Math.floor(r() * (colunas - 2));
    const l = 1 + Math.floor(r() * (linhas - 2));
    const chave = `${c}:${l}`;
    if (!usadas.has(chave)) {
      usadas.add(chave);
      pixels.push({ x: c * CELULA, y: l * CELULA, ambar: r() > 0.4, duplo: r() > 0.35 });
    }
  }

  const icone = { x: faixa(r, 0.5, 0.64) * L, y: faixa(r, 0.06, 0.16) * A, tam: faixa(r, 230, 270) * 1.9 };
  return {
    h: matiz, blobs, ondas, arco, pixels, icone, angulo: Math.floor(r() * 4) * 30 + 100,
  };
}

// comPixels: os "pixels" decorativos só aparecem na capa; nos demais slides o texto ocupa o
// centro e eles ficariam por cima das letras.
function svgArte(categoria, slug, comPixels = true) {
  const L = LARGURA;
  const A = ALTURA;
  const Icone = ICONES_CATEGORIA[categoria] || Newspaper;
  const g = gerar(categoria, slug || categoria || 'caderno');
  const rad = (g.angulo * Math.PI) / 180;
  const x2 = 0.5 + Math.cos(rad) * 0.5;
  const y2 = 0.5 + Math.sin(rad) * 0.5;

  const icone = renderToStaticMarkup(createElement(Icone, {
    x: g.icone.x, y: g.icone.y, width: g.icone.tam, height: g.icone.tam, color: '#fff', strokeWidth: 0.7, opacity: 0.16,
  }));

  const defs = `
    <linearGradient id="bg" x1="${1 - x2}" y1="${1 - y2}" x2="${x2}" y2="${y2}">
      <stop offset="0" stop-color="${MARINHO}"/>
      <stop offset="0.55" stop-color="${MARINHO_2}"/>
      <stop offset="1" stop-color="${hsl(g.h, 52, 26)}"/>
    </linearGradient>
    ${g.blobs.map((b, i) => `<radialGradient id="b${i}" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${hsl(b.matiz, 70, i === 0 ? 46 : 40)}" stop-opacity="${b.opac}"/>
      <stop offset="1" stop-color="${hsl(b.matiz, 70, 40)}" stop-opacity="0"/>
    </radialGradient>`).join('')}
    <pattern id="pt" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="#fff"/></pattern>`;

  const corTraco = hsl(g.h, 85, 78);
  const corArco = hsl(g.h, 80, 72);
  const corpo = `
    <rect width="${L}" height="${A}" fill="url(#bg)"/>
    ${g.blobs.map((b, i) => `<circle cx="${b.cx}" cy="${b.cy}" r="${b.raio}" fill="url(#b${i})"/>`).join('')}
    <rect width="${L}" height="${A}" fill="url(#pt)" opacity="0.1"/>
    <circle cx="${g.arco.cx}" cy="${g.arco.cy}" r="${g.arco.raio}" fill="none" stroke="#fff" stroke-opacity="0.14" stroke-width="2.5"/>
    <circle cx="${g.arco.cx}" cy="${g.arco.cy}" r="${g.arco.raio * 0.72}" fill="none" stroke="${corArco}" stroke-opacity="0.18" stroke-width="1.6" stroke-dasharray="5 12"/>
    ${g.ondas.map((o) => `<path d="${o.d}" fill="none" stroke="${corTraco}" stroke-opacity="${o.opac}" stroke-width="${o.largura}"/>`).join('')}
    ${icone}
    ${(comPixels ? g.pixels : []).filter((p) => p.y < 560 || p.y > 1260).map((p) => `${p.duplo ? `<rect x="${p.x - 14}" y="${p.y - 14}" width="26" height="26" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="2.4"/>` : ''}<rect x="${p.x}" y="${p.y}" width="26" height="26" fill="${p.ambar ? AMBAR : '#fff'}" fill-opacity="${p.ambar ? 0.95 : 0.8}"/>`).join('')}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}"><defs>${defs}</defs>${corpo}</svg>`;
}

const cacheArte = new Map();
function artePng(post, capa) {
  const chave = `${post?.categoria}:${post?.slug}:${capa ? 'capa' : 'interno'}`;
  if (!cacheArte.has(chave)) {
    if (cacheArte.size >= 8) cacheArte.clear();
    const png = new Resvg(svgArte(post?.categoria, post?.slug || '', capa), { fitTo: { mode: 'width', value: LARGURA } }).render().asPng();
    cacheArte.set(chave, `data:image/png;base64,${Buffer.from(png).toString('base64')}`);
  }
  return cacheArte.get(chave);
}

/* ---------- Fontes ---------- */

let fontesCache = null;
function carregarFontes() {
  if (!fontesCache) {
    const ler = (nome) => readFile(new URL(`../_assets/fontes/${nome}`, import.meta.url));
    fontesCache = Promise.all([
      ler('sora-latin-700-normal.woff'),
      ler('sora-latin-800-normal.woff'),
      ler('inter-latin-400-normal.woff'),
      ler('inter-latin-600-normal.woff'),
    ]).then(([s7, s8, i4, i6]) => [
      { name: 'Sora', data: s7, weight: 700, style: 'normal' },
      { name: 'Sora', data: s8, weight: 800, style: 'normal' },
      { name: 'Inter', data: i4, weight: 400, style: 'normal' },
      { name: 'Inter', data: i6, weight: 600, style: 'normal' },
    ]).catch((erro) => {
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

function rodape(n, total) {
  return div(
    {
      position: 'absolute', left: MARGEM, right: MARGEM, bottom: 64, justifyContent: 'space-between', alignItems: 'center',
    },
    div(
      {
        fontFamily: 'Sora', fontWeight: 700, fontSize: 30, letterSpacing: 4, color: '#FFFFFF',
      },
      div({}, 'CADERNO'),
      div({ color: AMBAR, marginLeft: 14 }, 'HDL'),
    ),
    div({
      fontFamily: 'Inter', fontWeight: 600, fontSize: 34, color: 'rgba(255,255,255,0.72)',
    }, n === 1 ? 'Deslize ›' : `${n}/${total}`),
  );
}

function tamanhoTitulo(texto) {
  if (texto.length <= 60) return 76;
  if (texto.length <= 90) return 64;
  return 54;
}

function layoutCapa(s, n, total) {
  const tam = tamanhoTitulo(s.titulo);
  return [
    div(
      { position: 'absolute', left: MARGEM, right: MARGEM, top: 90 },
      div({
        backgroundColor: AMBAR, color: MARINHO, fontFamily: 'Inter', fontWeight: 600, fontSize: 34, padding: '14px 30px', borderRadius: 999,
      }, s.rotulo),
    ),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, bottom: 190, flexDirection: 'column',
      },
      div({
        width: 120, height: 8, backgroundColor: AMBAR, marginBottom: 44,
      }),
      div({
        fontFamily: 'Sora', fontWeight: 800, fontSize: tam, lineHeight: 1.12, color: '#FFFFFF', lineClamp: 6,
      }, s.titulo),
      s.subtitulo ? div({
        fontFamily: 'Inter', fontWeight: 400, fontSize: 38, lineHeight: 1.38, color: 'rgba(255,255,255,0.84)', marginTop: 36, lineClamp: 4,
      }, s.subtitulo) : null,
    ),
    rodape(n, total),
  ];
}

function layoutPontos(s, n, total) {
  const unico = !s.numerar;
  const maxChars = Math.max(...s.pontos.map((p) => p.length));
  const fonte = unico ? (maxChars > 300 ? 42 : 48) : (maxChars > 110 ? 42 : 48);
  const linhas = unico ? 12 : 6;
  return [
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: 100, flexDirection: 'column',
      },
      div({
        fontFamily: 'Sora', fontWeight: 800, fontSize: 64, color: '#FFFFFF',
      }, s.titulo),
      div({
        width: 120, height: 8, backgroundColor: AMBAR, marginTop: 28,
      }),
    ),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: 270, bottom: 170, flexDirection: 'column', justifyContent: 'center',
      },
      ...s.pontos.map((p, i) => div(
        { alignItems: 'flex-start', marginTop: i === 0 ? 0 : 64 },
        s.numerar ? div({
          fontFamily: 'Sora', fontWeight: 800, fontSize: 64, color: AMBAR, width: 130, flexShrink: 0, lineHeight: 1.1,
        }, String(s.inicio + i).padStart(2, '0')) : null,
        div({
          fontFamily: 'Inter', fontWeight: 600, fontSize: fonte, lineHeight: 1.36, color: '#FFFFFF', flexGrow: 1, flexShrink: 1, lineClamp: linhas,
        }, p),
      )),
    ),
    rodape(n, total),
  ];
}

function layoutCta(s) {
  const [primeira, ...resto] = s.assinatura.split(' ');
  return [
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: 150, bottom: 170, flexDirection: 'column', justifyContent: 'center',
      },
      div({
        fontFamily: 'Sora', fontWeight: 800, fontSize: 72, lineHeight: 1.14, color: '#FFFFFF',
      }, s.titulo),
      div(
        { marginTop: 56 },
        div({
          backgroundColor: AMBAR, color: MARINHO, fontFamily: 'Sora', fontWeight: 800, fontSize: 60, padding: '22px 48px', borderRadius: 24,
        }, s.destaque),
      ),
      div(
        {
          marginTop: 64, flexDirection: 'column', borderLeft: `8px solid ${AMBAR}`, paddingLeft: 36,
        },
        div({
          fontFamily: 'Inter', fontWeight: 600, fontSize: 40, lineHeight: 1.4, color: 'rgba(255,255,255,0.92)',
        }, s.newsletter),
      ),
    ),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, bottom: 64, alignItems: 'center',
      },
      div(
        { fontFamily: 'Sora', fontWeight: 800, fontSize: 40, color: '#FFFFFF' },
        div({}, primeira),
        div({ color: AMBAR, marginLeft: 12 }, resto.join(' ')),
      ),
    ),
  ];
}

function vnodeSlide(post, s, n, total) {
  const capa = s.tipo === 'capa';
  const fundo = capa
    ? 'linear-gradient(180deg, rgba(12,18,28,0.25) 0%, rgba(12,18,28,0.35) 40%, rgba(12,18,28,0.92) 100%)'
    : 'linear-gradient(180deg, rgba(12,18,28,0.82) 0%, rgba(12,18,28,0.88) 100%)';
  let conteudo;
  if (capa) conteudo = layoutCapa(s, n, total);
  else if (s.tipo === 'pontos') conteudo = layoutPontos(s, n, total);
  else conteudo = layoutCta(s);
  return div(
    {
      position: 'relative', width: LARGURA, height: ALTURA, backgroundColor: MARINHO, overflow: 'hidden',
    },
    {
      type: 'img',
      props: {
        src: artePng(post, capa), width: LARGURA, height: ALTURA, style: { position: 'absolute', left: 0, top: 0 },
      },
    },
    div({
      position: 'absolute', left: 0, top: 0, width: LARGURA, height: ALTURA, backgroundImage: fundo,
    }),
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
  const svg = await satori(vnodeSlide(post, slides[n - 1], n, slides.length), {
    width: LARGURA, height: ALTURA, fonts: fontes,
  });
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: LARGURA } }).render();
  const jpg = jpeg.encode({ data: img.pixels, width: img.width, height: img.height }, 88);
  return Buffer.from(jpg.data);
}
