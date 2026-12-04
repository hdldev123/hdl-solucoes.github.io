// Posts de marca do Instagram da HDL (destaques do perfil que não são o Caderno): HDL, Serviços,
// Cases, Números, Visão, Bastidores e Produto. Todos em fundo escuro, com o nome da categoria no
// topo e a cor dela no rótulo, nas palavras de destaque e nos botões, para diferenciar do Caderno
// (creme, selo laranja).
//
// Especificação (JSON), usada por scripts/instagram/marca.mjs:
// {
//   "categoria": "cases",                       // chave de CATEGORIAS_MARCA
//   "rotulo": "Case · Luz de Minas",            // opcional: troca o texto do rótulo do topo
//   "slides": [
//     { "tipo": "capa",   "titulo": "Luz de *Minas.*", "texto": "...", "botao": "Conheça o app", "imagem": "foto.jpg" },
//     { "tipo": "lista",  "titulo": "O que *entregamos*", "itens": ["...", "..."], "imagem": "..." },
//     { "tipo": "numero", "numero": "+40%", "titulo": "...", "texto": "..." },
//     { "tipo": "cta",    "titulo": "Vamos *conversar?*", "texto": "...", "botao": "Link na bio" }
//   ]
// }
// Trechos entre *asteriscos* saem na cor da categoria (sem asteriscos, a última palavra).
import {
  LARGURA, ALTURA, MARGEM, CORES, CATEGORIAS_MARCA, limpar,
  div, fotoCobrindo, gradiente, logo, selo, rodape, manchete, partesMarcadas, renderizarJpeg,
} from './instagram-base.js';

export const TIPOS_SLIDE = ['capa', 'lista', 'numero', 'cta'];
export const MAX_SLIDES = 10;

/** Valida a especificação. Devolve a lista de erros (vazia = válida). */
export function validarPostMarca(spec) {
  const erros = [];
  if (!spec || typeof spec !== 'object') return ['A especificação precisa ser um objeto JSON.'];
  if (!CATEGORIAS_MARCA[spec.categoria]) {
    erros.push(`categoria inválida: "${spec.categoria}". Use uma de: ${Object.keys(CATEGORIAS_MARCA).join(', ')}.`);
  }
  if (!Array.isArray(spec.slides) || spec.slides.length === 0) {
    erros.push('slides precisa ser uma lista com ao menos 1 slide.');
    return erros;
  }
  if (spec.slides.length > MAX_SLIDES) erros.push(`no máximo ${MAX_SLIDES} slides por carrossel.`);
  spec.slides.forEach((s, i) => {
    const n = i + 1;
    if (!TIPOS_SLIDE.includes(s?.tipo)) erros.push(`slide ${n}: tipo inválido "${s?.tipo}" (${TIPOS_SLIDE.join(', ')}).`);
    if (!limpar(s?.titulo)) erros.push(`slide ${n}: titulo é obrigatório.`);
    if (s?.tipo === 'lista' && (!Array.isArray(s.itens) || s.itens.length === 0 || s.itens.length > 5)) {
      erros.push(`slide ${n}: lista precisa de 1 a 5 itens.`);
    }
    if (s?.tipo === 'numero' && !limpar(s.numero)) erros.push(`slide ${n}: numero é obrigatório.`);
  });
  return erros;
}

function tema(spec) {
  const cat = CATEGORIAS_MARCA[spec.categoria];
  return { cor: cat.cor, rotulo: limpar(spec.rotulo) || cat.rotulo, nomeCategoria: cat.rotulo };
}

function tamanhoTitulo(texto) {
  const n = limpar(texto).replace(/\*/g, '').length;
  if (n <= 18) return 128;
  if (n <= 32) return 104;
  if (n <= 55) return 86;
  if (n <= 85) return 70;
  return 58;
}

const paragrafo = (texto, extra = {}) => div({
  fontFamily: 'Inter', fontWeight: 400, fontSize: 36, lineHeight: 1.4, color: CORES.claroSuave, marginTop: 36, maxWidth: 880, ...extra,
}, limpar(texto));

function botao(texto, cor, cheio) {
  return div(
    {
      marginTop: 52,
      alignSelf: 'flex-start',
      alignItems: 'center',
      paddingTop: 20,
      paddingBottom: 20,
      paddingLeft: 40,
      paddingRight: 40,
      borderRadius: 999,
      border: `3px solid ${cor}`,
      backgroundColor: cheio ? cor : 'transparent',
    },
    div({
      fontFamily: 'Inter', fontWeight: 700, fontSize: 32, color: cheio ? CORES.tinta : cor,
    }, `${limpar(texto)} ›`),
  );
}

const tituloMarca = (texto, cor) => manchete(partesMarcadas(texto), {
  tamanho: tamanhoTitulo(texto), cor: CORES.creme, corDestaque: cor, altura: 1.04, espacamento: '-0.03em',
});

// Foto na metade de baixo, fundindo com o fundo escuro por cima.
function fotoInferior(foto) {
  const topo = Math.round(ALTURA * 0.4);
  const caixa = {
    left: 0, top: topo, width: LARGURA, height: ALTURA - topo,
  };
  return [
    fotoCobrindo(foto, caixa),
    gradiente({ ...caixa, height: 420 }, CORES.escuro, 'rgba(14,14,13,0)'),
    gradiente({
      left: 0, top: ALTURA - 360, width: LARGURA, height: 360,
    }, 'rgba(14,14,13,0)', 'rgba(14,14,13,0.92)'),
  ];
}

function corpo({ comFoto }, ...filhos) {
  return div(
    {
      position: 'absolute',
      left: MARGEM,
      right: MARGEM,
      top: 220,
      bottom: comFoto ? Math.round(ALTURA * 0.5) : 260,
      flexDirection: 'column',
      justifyContent: comFoto ? 'flex-start' : 'center',
    },
    ...filhos,
  );
}

function layoutCapa(s, t, foto) {
  return [
    ...(foto ? fotoInferior(foto) : []),
    corpo(
      { comFoto: !!foto },
      tituloMarca(s.titulo, t.cor),
      s.texto ? paragrafo(s.texto) : null,
      s.botao ? botao(s.botao, t.cor, false) : null,
    ),
  ];
}

function layoutLista(s, t, foto) {
  const itens = s.itens.map(limpar).filter(Boolean);
  return [
    ...(foto ? fotoInferior(foto) : []),
    corpo(
      { comFoto: false },
      manchete(partesMarcadas(s.titulo), {
        tamanho: Math.min(tamanhoTitulo(s.titulo), 80), cor: CORES.creme, corDestaque: t.cor, altura: 1.06, espacamento: '-0.03em',
      }),
      div(
        { flexDirection: 'column', marginTop: 40 },
        ...itens.map((item, i) => div(
          {
            alignItems: 'flex-start', paddingTop: 26, paddingBottom: 26, borderTop: `2px solid ${CORES.escuroFilete}`,
          },
          div({
            fontFamily: 'Inter', fontWeight: 800, fontSize: 40, color: t.cor, width: 96, flexShrink: 0, lineHeight: 1.2,
          }, String(i + 1).padStart(2, '0')),
          div({
            fontFamily: 'Inter', fontWeight: 600, fontSize: 38, lineHeight: 1.3, color: CORES.creme, flexGrow: 1, flexShrink: 1, lineClamp: 3,
          }, item),
        )),
      ),
    ),
  ];
}

function layoutNumero(s, t) {
  return [
    corpo(
      { comFoto: false },
      div({
        fontFamily: 'Inter', fontWeight: 800, fontSize: 240, lineHeight: 1, letterSpacing: '-0.05em', color: t.cor,
      }, limpar(s.numero)),
      div({ marginTop: 40 }, manchete(partesMarcadas(s.titulo), {
        tamanho: 64, cor: CORES.creme, corDestaque: t.cor, altura: 1.1, espacamento: '-0.02em',
      })),
      s.texto ? paragrafo(s.texto) : null,
    ),
  ];
}

function layoutCta(s, t, foto) {
  return [
    ...(foto ? fotoInferior(foto) : []),
    corpo(
      { comFoto: !!foto },
      tituloMarca(s.titulo, t.cor),
      s.texto ? paragrafo(s.texto) : null,
      s.botao ? botao(s.botao, t.cor, true) : null,
    ),
  ];
}

const LAYOUTS = {
  capa: layoutCapa, lista: layoutLista, numero: layoutNumero, cta: layoutCta,
};

/**
 * Renderiza o slide `n` (1-based) de um post de marca como JPEG 1080x1350.
 * `fotos[i]` = Buffer JPEG/PNG do slide i+1 (o CLI carrega o campo `imagem` de cada slide).
 */
export async function renderizarSlideMarca(spec, n, { fotos = [] } = {}) {
  const erros = validarPostMarca(spec);
  if (erros.length) throw new Error(`Post inválido: ${erros.join(' ')}`);
  const total = spec.slides.length;
  if (!Number.isInteger(n) || n < 1 || n > total) {
    throw new RangeError(`Slide ${n} fora do intervalo (1-${total})`);
  }
  const s = spec.slides[n - 1];
  const t = tema(spec);
  const foto = fotos[n - 1] || null;
  const vnode = div(
    {
      position: 'relative', width: LARGURA, height: ALTURA, backgroundColor: CORES.escuro, overflow: 'hidden',
    },
    ...LAYOUTS[s.tipo](s, t, foto),
    // Selo sólido na cor da categoria, no mesmo lugar do selo "CADERNO HDL" das notícias.
    div({ position: 'absolute', left: MARGEM, top: 72 }, selo(t.rotulo, { fundo: t.cor, cor: CORES.tinta })),
    logo({ cor: CORES.creme, posicao: { right: MARGEM, top: 72 } }),
    rodape({
      linha: `HDL Soluções · ${t.nomeCategoria}`,
      indicador: total > 1 ? (n < total ? 'Deslize ›' : `${n}/${total}`) : null,
      corTexto: CORES.creme,
      corApoio: CORES.claroSuave,
      corFilete: t.cor,
      corIndicador: n < total ? t.cor : CORES.claroSuave,
    }),
  );
  return renderizarJpeg(vnode);
}
