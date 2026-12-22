// Slides do carrossel do Instagram para cada notícia do Caderno HDL.
//
// Identidade do Caderno: fundo creme, selo laranja "CADERNO HDL" em todos os slides, foto da
// notícia na capa (campo `imagem` do post, vinda da matéria-fonte) e a cor da editoria no chip,
// na palavra de destaque e nos números. Sem foto, a capa usa o layout tipográfico.
// O slide final é escuro, para fechar o carrossel com contraste.
// Pipeline: layout satori (SVG) → resvg (RGBA) → JPEG. O Instagram só aceita JPEG por URL pública.
import {
  LARGURA, ALTURA, ALTURA_STORY, MARGEM, CORES, editoria, limpar, caixaAlta, baixarFoto,
  div, fotoNaCaixa, imagemInteira, gradiente, logo, selo, chip, rotulo, rodape, manchete, partesUltimaPalavra,
  renderizarJpeg,
} from './instagram-base.js';
import { imagemReserva, creditoImagem } from './imagens-reserva.js';

/** "Foto: ..." (ou "Imagem: ..." para logos) a partir da imagem do post. */
export function textoCredito(imagem) {
  const credito = limpar(creditoImagem(imagem));
  if (!credito) return '';
  return `${imagem?.modo === 'logo' ? 'Imagem' : 'Foto'}: ${credito}`;
}

export { LARGURA, ALTURA, ALTURA_STORY };

const LINHA_RODAPE = 'Caderno HDL · notícias de tecnologia';
const ALTURA_FOTO = 760;

/** Descreve (sem renderizar) os slides do carrossel: capa, 1-2 de pontos e CTA. */
export function descreverSlides(post) {
  const ed = editoria(post?.categoria);
  const urlFoto = typeof post?.imagem?.url === 'string' ? post.imagem.url : null;
  const chamada = limpar(post?.chamada);
  const slides = [{
    tipo: 'capa',
    categoria: post?.categoria,
    rotulo: limpar(ed.rotulo),
    titulo: chamada || limpar(post?.titulo),
    subtitulo: limpar(post?.subtitulo),
    foto: urlFoto,
    modo: urlFoto ? post?.imagem?.modo || null : null,
    credito: urlFoto ? textoCredito(post.imagem) : '',
    ...(chamada ? { comChamada: true } : {}),
  }];
  if (chamada) slides.push({ tipo: 'manchete', titulo: limpar(post?.titulo), subtitulo: limpar(post?.subtitulo) });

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

/**
 * Baixa a imagem do post (JPEG/PNG). Sem imagem, ou se ela não baixar, usa a imagem de reserva
 * da editoria. Devolve { foto, imagem, falhou }: `imagem` é a que foi de fato usada (para o
 * crédito e o modo) e `falhou` indica que a imagem do post não pôde ser usada (o endpoint encurta
 * o cache nesse caso, para tentar de novo).
 */
export async function carregarFotoPost(post, { fetchFn = fetch } = {}) {
  const propria = post?.imagem?.url ? post.imagem : null;
  if (propria) {
    const foto = await baixarFoto(propria.url, { fetchFn });
    if (foto) return { foto, imagem: propria, falhou: false };
  }
  const reserva = imagemReserva(post?.categoria);
  const foto = await baixarFoto(reserva.url, { fetchFn });
  return { foto, imagem: foto ? reserva : null, falhou: Boolean(propria) || !foto };
}

/* ---------- Peças do Caderno ---------- */

const seloCaderno = () => selo('Caderno HDL', { fundo: CORES.laranja, cor: CORES.tinta });

function tamanhoTitulo(texto, comFoto) {
  const n = texto.length;
  if (comFoto) {
    if (n <= 30) return 92;
    if (n <= 45) return 78;
    if (n <= 70) return 66;
    if (n <= 95) return 58;
    return 50;
  }
  if (n <= 30) return 108;
  if (n <= 45) return 92;
  if (n <= 70) return 78;
  if (n <= 95) return 66;
  return 56;
}

const apoio = (texto, cor, tamanho = 34) => div({
  fontFamily: 'Inter', fontWeight: 400, fontSize: tamanho, lineHeight: 1.35, color: cor, marginTop: 36, maxWidth: 920,
}, texto);

const rodapeClaro = (indicador, corIndicador) => rodape({
  linha: LINHA_RODAPE,
  indicador,
  corTexto: CORES.tinta,
  corApoio: CORES.cinza,
  corFilete: CORES.filete,
  corIndicador,
});

// Crédito da foto no creme, logo abaixo da foto, alinhado à direita.
// O texto vem pronto ("Foto: autor / Wikimedia Commons (licença)") e quebra em até 2 linhas.
// Fica à direita do chip da editoria, na largura que sobra (estimada pelo tamanho do rótulo).
const credito = (texto, top, rotuloChip = '') => {
  if (!texto) return null;
  const larguraChip = Math.round(rotuloChip.length * 19.5 + 48);
  const maxWidth = Math.max(300, LARGURA - 2 * MARGEM - larguraChip - 32);
  return div({
    position: 'absolute', right: MARGEM, top, maxWidth, justifyContent: 'flex-end', textAlign: 'right', fontFamily: 'Inter', fontWeight: 600, fontSize: 17, lineHeight: 1.3, color: CORES.cinza, lineClamp: 2,
  }, texto);
};

// Topo dos slides internos: com foto, uma faixa da foto com selo e logo por cima; sem foto, a
// faixa fina da editoria. O crédito da foto fica só na capa.
const ALTURA_FAIXA = 340;
function topoInterno(foto, cor, modo) {
  if (!foto) {
    return [
      div({
        position: 'absolute', left: 0, top: 0, width: LARGURA, height: 16, backgroundColor: cor,
      }),
      div({ position: 'absolute', left: MARGEM, top: 80 }, seloCaderno()),
      logo({ posicao: { right: MARGEM, top: 80 } }),
    ];
  }
  const ehLogo = imagemInteira(modo);
  return [
    fotoNaCaixa(foto, {
      left: 0, top: 0, width: LARGURA, height: ALTURA_FAIXA,
    }, modo),
    ehLogo ? null : gradiente({
      left: 0, top: 0, width: LARGURA, height: ALTURA_FAIXA,
    }, 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.15)'),
    div({
      position: 'absolute', left: 0, top: ALTURA_FAIXA, width: LARGURA, height: 12, backgroundColor: cor,
    }),
    div({ position: 'absolute', left: MARGEM, top: 72 }, seloCaderno()),
    logo({ cor: ehLogo ? CORES.tinta : CORES.creme, posicao: { right: MARGEM, top: 70 } }),
  ].filter(Boolean);
}

/* ---------- Layouts ---------- */

// Capa com foto: foto sangrada no topo, selo e logo sobre ela, chip da editoria na divisa com o
// creme e a manchete embaixo.
function layoutCapaComFoto(s, foto, imagem) {
  const ed = editoria(s.categoria);
  const modo = imagem?.modo;
  const ehLogo = imagemInteira(modo);
  return [
    fotoNaCaixa(foto, {
      left: 0, top: 0, width: LARGURA, height: ALTURA_FOTO,
    }, modo),
    ehLogo ? null : gradiente({
      left: 0, top: 0, width: LARGURA, height: 300,
    }, 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'),
    ehLogo ? null : gradiente({
      left: 0, top: ALTURA_FOTO - 220, width: LARGURA, height: 220,
    }, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.5)'),
    ehLogo ? div({
      position: 'absolute', left: 0, top: ALTURA_FOTO - 2, width: LARGURA, height: 2, backgroundColor: CORES.filete,
    }) : null,
    div({ position: 'absolute', left: MARGEM, top: 72 }, seloCaderno()),
    logo({ cor: ehLogo ? CORES.tinta : CORES.creme, posicao: { right: MARGEM, top: 70 } }),
    credito(textoCredito(imagem), ALTURA_FOTO + 12, s.rotulo),
    div(
      { position: 'absolute', left: MARGEM, top: ALTURA_FOTO - 33 },
      chip(s.rotulo, { fundo: ed.cor, cor: ed.textoChip }),
    ),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: ALTURA_FOTO + 70, bottom: 190, flexDirection: 'column', justifyContent: 'center',
      },
      manchete(partesUltimaPalavra(s.titulo), {
        tamanho: tamanhoTitulo(s.titulo, true), cor: CORES.tinta, corDestaque: ed.cor,
      }),
    ),
    rodapeClaro('Deslize ›', ed.cor),
  ];
}

// Capa sem foto: tipográfica, com faixa da editoria no topo.
function layoutCapaSemFoto(s) {
  const ed = editoria(s.categoria);
  return [
    div({
      position: 'absolute', left: 0, top: 0, width: LARGURA, height: 16, backgroundColor: ed.cor,
    }),
    div({ position: 'absolute', left: MARGEM, top: 80 }, seloCaderno()),
    logo({ posicao: { right: MARGEM, top: 80 } }),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: 230, bottom: 280, flexDirection: 'column', justifyContent: 'center',
      },
      div({ marginBottom: 48 }, chip(s.rotulo, { fundo: ed.cor, cor: ed.textoChip })),
      manchete(partesUltimaPalavra(s.titulo), {
        tamanho: tamanhoTitulo(s.titulo, false), cor: CORES.tinta, corDestaque: ed.cor,
      }),
      s.subtitulo && !s.comChamada ? apoio(s.subtitulo, CORES.cinza) : null,
    ),
    rodapeClaro('Deslize ›', ed.cor),
  ];
}

function layoutPontos(s, n, total, { categoria, foto, imagem }) {
  const ed = editoria(categoria);
  const maxChars = Math.max(...s.pontos.map((p) => p.length));
  const fonte = maxChars > 150 ? 36 : 40;
  const linhas = s.numerar ? 6 : 12;
  return [
    ...topoInterno(foto, ed.cor, imagem?.modo),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: foto ? ALTURA_FAIXA + 60 : 230, bottom: foto ? 220 : 280, flexDirection: 'column', justifyContent: 'center',
      },
      div({ marginBottom: 20 }, rotulo(s.numerar ? 'Pontos-chave' : 'Em resumo', { cor: CORES.tinta, corQuadrado: ed.cor })),
      ...s.pontos.map((p, i) => div(
        {
          alignItems: 'flex-start',
          paddingTop: 44,
          paddingBottom: s.numerar ? 44 : 0,
          borderTop: `2px solid ${CORES.filete}`,
          marginTop: i === 0 ? 20 : 0,
        },
        s.numerar ? div({
          fontFamily: 'Inter', fontWeight: 800, fontSize: 72, letterSpacing: '-0.02em', color: ed.cor, width: 150, flexShrink: 0, lineHeight: 1,
        }, String(s.inicio + i).padStart(2, '0')) : null,
        div({
          fontFamily: 'Inter', fontWeight: 600, fontSize: fonte, lineHeight: 1.3, color: CORES.tinta, flexGrow: 1, flexShrink: 1, lineClamp: linhas,
        }, p),
      )),
    ),
    rodapeClaro(`${n}/${total}`, CORES.cinza),
  ];
}

function layoutManchete(s, n, total, { categoria, foto, imagem }) {
  const ed = editoria(categoria);
  return [
    ...topoInterno(foto, ed.cor, imagem?.modo),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: foto ? ALTURA_FAIXA + 60 : 230, bottom: foto ? 220 : 280, flexDirection: 'column', justifyContent: 'center', overflow: 'hidden',
      },
      div({ marginBottom: 28 }, rotulo('A notícia', { cor: CORES.tinta, corQuadrado: ed.cor })),
      manchete(partesUltimaPalavra(s.titulo), {
        tamanho: tamanhoTitulo(s.titulo, Boolean(foto)), cor: CORES.tinta, corDestaque: ed.cor,
      }),
      s.subtitulo ? div({
        fontFamily: 'Inter', fontWeight: 400, fontSize: 32, lineHeight: 1.35, color: CORES.cinza, marginTop: 36, maxWidth: 920, lineClamp: 4,
      }, s.subtitulo) : null,
    ),
    rodapeClaro(`${n}/${total}`, CORES.cinza),
  ];
}

// Fechamento escuro: contraste com os slides creme e chamada para a bio.
function layoutCta(s) {
  const palavras = (texto, destaque) => caixaAlta(texto).split(' ').filter(Boolean).map((t) => ({ texto: t, destaque }));
  return [
    div({ position: 'absolute', left: MARGEM, top: 80 }, seloCaderno()),
    logo({ cor: CORES.creme, posicao: { right: MARGEM, top: 80 } }),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: 230, bottom: 280, flexDirection: 'column', justifyContent: 'center',
      },
      div({ marginBottom: 44 }, rotulo('Continue lendo', { cor: CORES.claroSuave, corQuadrado: CORES.laranja })),
      manchete([...palavras(s.titulo, false), ...palavras(s.destaque, true)], {
        tamanho: 92, cor: CORES.creme, corDestaque: CORES.laranja,
      }),
      apoio(s.newsletter, CORES.claroSuave),
    ),
    rodape({
      linha: LINHA_RODAPE,
      corTexto: CORES.creme,
      corApoio: CORES.claroSuave,
      corFilete: CORES.escuroFilete,
    }),
  ];
}

function vnodeSlide(s, n, total, contexto) {
  const { foto } = contexto;
  let conteudo;
  let fundo = CORES.creme;
  if (s.tipo === 'capa') conteudo = foto ? layoutCapaComFoto(s, foto, contexto.imagem) : layoutCapaSemFoto(s);
  else if (s.tipo === 'pontos') conteudo = layoutPontos(s, n, total, contexto);
  else if (s.tipo === 'manchete') conteudo = layoutManchete(s, n, total, contexto);
  else {
    conteudo = layoutCta(s);
    fundo = CORES.escuro;
  }
  return div(
    {
      position: 'relative', width: LARGURA, height: ALTURA, backgroundColor: fundo, overflow: 'hidden',
    },
    ...conteudo,
  );
}

/**
 * Renderiza o slide `n` (1-based) como JPEG 1080x1350.
 * `opcoes.foto`: Buffer JPEG/PNG da capa, ou null para forçar o layout sem foto. Se omitido e o
 * post tiver `imagem.url`, a foto é baixada aqui (`opcoes.fetchFn`).
 */
export async function renderizarSlide(post, n, opcoes = {}) {
  const slides = descreverSlides(post);
  if (!Number.isInteger(n) || n < 1 || n > slides.length) {
    throw new RangeError(`Slide ${n} fora do intervalo (1-${slides.length})`);
  }
  const slide = slides[n - 1];
  const usaFoto = slide.tipo !== 'cta';
  // `imagem` = a imagem de fato desenhada (a do post ou a reserva), para crédito e modo.
  let { foto, imagem = post?.imagem } = opcoes;
  if (usaFoto && foto === undefined) ({ foto, imagem } = await carregarFotoPost(post, opcoes));
  return renderizarJpeg(vnodeSlide(slide, n, slides.length, {
    foto: usaFoto ? foto : null,
    imagem,
    categoria: post?.categoria,
  }));
}

/* ---------- Story (1080x1920) ---------- */

// A interface do Instagram cobre o topo e o pé do story: nada importante nessas faixas
// (o fundo e a foto podem sangrar por baixo delas).
const SEGURA_TOPO = 250;
const SEGURA_BASE = 280;
const ALTURA_FOTO_STORY = 1000;
const TOPO_MANCHETE_STORY = ALTURA_FOTO_STORY + 80;
// A manchete termina aqui; a chamada ocupa o resto da área segura (bottom = SEGURA_BASE).
const FIM_MANCHETE_STORY = ALTURA_STORY - SEGURA_BASE - 170;

function tamanhoTituloStory(texto, comFoto) {
  const n = texto.length;
  if (comFoto) {
    if (n <= 45) return 84;
    if (n <= 70) return 70;
    if (n <= 95) return 60;
    return 52;
  }
  if (n <= 45) return 112;
  if (n <= 70) return 96;
  if (n <= 95) return 82;
  return 68;
}

// Chamada para a matéria completa, colada no limite inferior da área segura.
const chamadaStory = (cor) => div(
  {
    position: 'absolute', left: MARGEM, right: MARGEM, bottom: SEGURA_BASE, flexDirection: 'column',
  },
  div({
    width: 220, height: 2, backgroundColor: CORES.filete, marginBottom: 26,
  }),
  rotulo('Notícia completa no link da bio', { cor: CORES.tinta, corQuadrado: cor, tamanho: 24 }),
  div({
    fontFamily: 'Inter', fontWeight: 700, fontSize: 32, color: CORES.tinta, marginTop: 18,
  }, '@hdlsolucoes'),
);

// Story com foto: foto sangrada no topo (selo e logo já dentro da área segura), chip na divisa
// com o creme, crédito, manchete e chamada.
function layoutStoryComFoto(s, foto, imagem) {
  const ed = editoria(s.categoria);
  const modo = imagem?.modo;
  const ehLogo = imagemInteira(modo);
  return [
    fotoNaCaixa(foto, {
      left: 0, top: 0, width: LARGURA, height: ALTURA_FOTO_STORY,
    }, modo),
    ehLogo ? null : gradiente({
      left: 0, top: 0, width: LARGURA, height: 440,
    }, 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'),
    ehLogo ? null : gradiente({
      left: 0, top: ALTURA_FOTO_STORY - 220, width: LARGURA, height: 220,
    }, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.5)'),
    ehLogo ? div({
      position: 'absolute', left: 0, top: ALTURA_FOTO_STORY - 2, width: LARGURA, height: 2, backgroundColor: CORES.filete,
    }) : null,
    div({ position: 'absolute', left: MARGEM, top: SEGURA_TOPO + 10 }, seloCaderno()),
    logo({ cor: ehLogo ? CORES.tinta : CORES.creme, posicao: { right: MARGEM, top: SEGURA_TOPO + 8 } }),
    credito(textoCredito(imagem), ALTURA_FOTO_STORY + 12, s.rotulo),
    div(
      { position: 'absolute', left: MARGEM, top: ALTURA_FOTO_STORY - 33 },
      chip(s.rotulo, { fundo: ed.cor, cor: ed.textoChip }),
    ),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: TOPO_MANCHETE_STORY, height: FIM_MANCHETE_STORY - TOPO_MANCHETE_STORY, flexDirection: 'column', justifyContent: 'center', overflow: 'hidden',
      },
      manchete(partesUltimaPalavra(s.titulo), {
        tamanho: tamanhoTituloStory(s.titulo, true), cor: CORES.tinta, corDestaque: ed.cor,
      }),
    ),
    chamadaStory(ed.cor),
  ];
}

// Story sem foto: tipográfico, com faixa da editoria no topo.
function layoutStorySemFoto(s) {
  const ed = editoria(s.categoria);
  return [
    div({
      position: 'absolute', left: 0, top: 0, width: LARGURA, height: 16, backgroundColor: ed.cor,
    }),
    div({ position: 'absolute', left: MARGEM, top: SEGURA_TOPO + 10 }, seloCaderno()),
    logo({ posicao: { right: MARGEM, top: SEGURA_TOPO + 8 } }),
    div(
      {
        position: 'absolute', left: MARGEM, right: MARGEM, top: SEGURA_TOPO + 130, height: FIM_MANCHETE_STORY - SEGURA_TOPO - 130, flexDirection: 'column', justifyContent: 'center', overflow: 'hidden',
      },
      div({ marginBottom: 56 }, chip(s.rotulo, { fundo: ed.cor, cor: ed.textoChip })),
      manchete(partesUltimaPalavra(s.titulo), {
        tamanho: tamanhoTituloStory(s.titulo, false), cor: CORES.tinta, corDestaque: ed.cor,
      }),
      s.subtitulo ? div({
        fontFamily: 'Inter', fontWeight: 400, fontSize: 36, lineHeight: 1.35, color: CORES.cinza, marginTop: 40, maxWidth: 920, lineClamp: 3,
      }, s.subtitulo) : null,
    ),
    chamadaStory(ed.cor),
  ];
}

/**
 * Renderiza a arte vertical do story (JPEG 1080x1920) da notícia.
 * Mesmo contrato de `opcoes` que renderizarSlide: `foto` (Buffer, ou null para forçar o layout sem
 * foto; se omitido, baixa com carregarFotoPost) e `imagem` (a imagem de fato usada, para crédito e modo).
 */
export async function renderizarStory(post, opcoes = {}) {
  const [capa] = descreverSlides(post);
  let { foto, imagem = post?.imagem } = opcoes;
  if (foto === undefined) ({ foto, imagem } = await carregarFotoPost(post, opcoes));
  const conteudo = foto ? layoutStoryComFoto(capa, foto, imagem) : layoutStorySemFoto(capa);
  return renderizarJpeg(div(
    {
      position: 'relative', width: LARGURA, height: ALTURA_STORY, backgroundColor: CORES.creme, overflow: 'hidden',
    },
    ...conteudo,
  ), { largura: LARGURA, altura: ALTURA_STORY });
}
