// Base visual dos posts do Instagram da HDL (@hdlsolucoes): fontes, paleta, temas por categoria,
// peças comuns (logo, selo, rodapé, manchete) e a conversão satori (SVG) → resvg → JPEG.
//
// Identidade por tipo de post:
// - Caderno HDL (notícias): fundo creme, selo laranja "CADERNO HDL", foto da notícia na capa e
//   uma cor por editoria (IA, Segurança, Hardware...).
// - Demais destaques do perfil (HDL, Serviços, Cases, Números, Visão, Bastidores, Produto): fundo
//   escuro, cada um com sua cor de destaque e o nome da categoria no topo.
import { readFile } from 'node:fs/promises';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import jpeg from 'jpeg-js';

export const LARGURA = 1080;
export const ALTURA = 1350;
export const ALTURA_STORY = 1920;
export const MARGEM = 80;

export const CORES = {
  creme: '#F5F1E8',
  tinta: '#0C0902',
  laranja: '#E19F36',
  cinza: '#6F6B62',
  filete: '#CFC9BC',
  escuro: '#0E0E0D',
  escuroFilete: '#2C2B28',
  claroSuave: '#A7A296',
};

/** Editorias do Caderno: rótulo e cor (chip, palavra de destaque e números). */
export const EDITORIAS = {
  ia: { rotulo: 'Inteligência Artificial', cor: '#E19F36', textoChip: CORES.tinta },
  seguranca: { rotulo: 'Segurança', cor: '#D2453A', textoChip: '#FFFFFF' },
  desenvolvimento: { rotulo: 'Desenvolvimento', cor: '#2F6FDB', textoChip: '#FFFFFF' },
  nuvem: { rotulo: 'Nuvem & Infra', cor: '#0E8F9C', textoChip: '#FFFFFF' },
  hardware: { rotulo: 'Hardware', cor: '#6D4AE0', textoChip: '#FFFFFF' },
  mobile: { rotulo: 'Mobile', cor: '#2E9E5B', textoChip: '#FFFFFF' },
  negocios: { rotulo: 'Negócios & Startups', cor: '#B45309', textoChip: '#FFFFFF' },
  ciencia: { rotulo: 'Ciência & Espaço', cor: '#B0279E', textoChip: '#FFFFFF' },
};
export const EDITORIA_PADRAO = { rotulo: 'Tecnologia', cor: CORES.laranja, textoChip: CORES.tinta };
export const editoria = (id) => EDITORIAS[id] || EDITORIA_PADRAO;

/** Categorias de post da marca (os destaques do perfil), todas em fundo escuro. */
export const CATEGORIAS_MARCA = {
  hdl: { rotulo: 'Software Studio', cor: '#E0A53A' },
  servicos: { rotulo: 'Serviços', cor: '#F28C28' },
  cases: { rotulo: 'Cases', cor: '#4C8DFF' },
  numeros: { rotulo: 'Números', cor: '#3DDC84' },
  visao: { rotulo: 'Visão', cor: '#B18CFF' },
  bastidores: { rotulo: 'Bastidores', cor: '#FF7A59' },
  produto: { rotulo: 'Produto HDL', cor: '#F5C542' },
};

/* ---------- Texto ---------- */

// As fontes embutidas são só o subset latin: troca por espaço tudo que ficar fora de
// U+0020-007E, U+00A0-00FF, pontuação geral U+2010-2027/2030-205E, € e ™.
export function limpar(texto) {
  return String(texto ?? '')
    .replace(/[^ -~ -ÿ‐-‧‰-⁞€™]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const caixaAlta = (t) => t.toLocaleUpperCase('pt-BR');

/* ---------- Fontes ---------- */

let fontesCache = null;
export function carregarFontes() {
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

/* ---------- Foto ---------- */

/** Tipo da imagem pelos magic bytes. O renderizador só desenha JPEG e PNG. */
export function tipoImagem(buf) {
  if (!buf || buf.length < 8) return null;
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  return null;
}

export const LIMITE_FOTO = 8 * 1024 * 1024;

/**
 * Baixa uma foto (JPEG/PNG) para um slide. Devolve o Buffer ou null (nunca lança): sem foto, o
 * slide usa o layout tipográfico.
 */
export async function baixarFoto(url, { fetchFn = fetch, timeoutMs = 7000 } = {}) {
  if (!/^https?:\/\//i.test(String(url ?? ''))) return null;
  try {
    const r = await fetchFn(url, {
      headers: {
        Accept: 'image/jpeg,image/png;q=0.9,*/*;q=0.5',
        'User-Agent': 'Mozilla/5.0 (compatible; HDLSolucoes/1.0; +https://www.hdlsolucoes.dev.br)',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    const tamanho = Number(r.headers?.get?.('content-length') || 0);
    if (tamanho > LIMITE_FOTO) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > LIMITE_FOTO || !tipoImagem(buf)) return null;
    return buf;
  } catch {
    return null;
  }
}

export const dataUri = (buf) => `data:${tipoImagem(buf)};base64,${buf.toString('base64')}`;

/* ---------- Layout (vnodes do satori) ---------- */

export const div = (style, ...filhos) => {
  const validos = filhos.filter((f) => f !== null && f !== undefined && f !== false);
  return {
    type: 'div',
    props: { style: { display: 'flex', ...style }, children: validos.length <= 1 ? validos[0] : validos },
  };
};

export const img = (src, style) => ({
  type: 'img',
  props: {
    src, width: style.width, height: style.height, style,
  },
});

/** Foto ocupando a caixa inteira (corte central, como object-fit: cover). */
export function fotoCobrindo(buf, caixa) {
  return div(
    { position: 'absolute', overflow: 'hidden', ...caixa },
    img(dataUri(buf), { width: caixa.width, height: caixa.height, objectFit: 'cover' }),
  );
}

/** Modos em que a imagem aparece inteira (sem corte) sobre fundo branco. */
export const imagemInteira = (modo) => modo === 'logo' || modo === 'inteira';

/**
 * Foto na caixa conforme o modo: 'logo' (marca) e 'inteira' (render de produto) ficam inteiros e
 * centralizados sobre fundo branco; o resto cobre a caixa.
 */
export function fotoNaCaixa(buf, caixa, modo) {
  if (!imagemInteira(modo)) return fotoCobrindo(buf, caixa);
  const margemX = Math.round(caixa.width * (modo === 'logo' ? 0.22 : 0.08));
  const margemY = Math.round(caixa.height * (modo === 'logo' ? 0.2 : 0.06));
  // Em caixas altas (capa), reserva o topo para o selo e o logo da HDL.
  const topo = caixa.height >= 600 ? Math.max(margemY, 160) : margemY;
  const largura = caixa.width - 2 * margemX;
  const altura = caixa.height - topo - margemY;
  return div(
    {
      position: 'absolute', overflow: 'hidden', backgroundColor: '#FFFFFF', ...caixa,
    },
    div(
      {
        position: 'absolute', left: margemX, top: topo, width: largura, height: altura, alignItems: 'center', justifyContent: 'center',
      },
      img(dataUri(buf), { width: largura, height: altura, objectFit: 'contain' }),
    ),
  );
}

export const gradiente = (caixa, de, para, angulo = 180) => div({
  position: 'absolute',
  ...caixa,
  backgroundImage: `linear-gradient(${angulo}deg, ${de} 0%, ${para} 100%)`,
});

/**
 * Logo "escadinha": colunas de 1, 2, 3 e 4 quadrados alinhadas pela base; o quadrado do topo da
 * última coluna é laranja.
 */
export function logo({ cor = CORES.tinta, destaque = CORES.laranja, q = 20, posicao } = {}) {
  const vao = Math.round(q / 4);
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
        backgroundColor: c === colunas.length - 1 && i === qtd - 1 ? destaque : cor,
      }));
    }
  });
  return div({
    position: 'absolute',
    width: colunas.length * q + (colunas.length - 1) * vao,
    height: linhas * q + (linhas - 1) * vao,
    ...posicao,
  }, ...quadrados);
}

/** Selo sólido (ex.: "CADERNO HDL" em bloco laranja). */
export function selo(texto, { fundo, cor, tamanho = 24 } = {}) {
  return div(
    {
      alignItems: 'center', backgroundColor: fundo, paddingTop: 14, paddingBottom: 14, paddingLeft: 20, paddingRight: 24,
    },
    div({
      width: 14, height: 14, backgroundColor: cor, marginRight: 16,
    }),
    div({
      fontFamily: 'Inter', fontWeight: 800, fontSize: tamanho, letterSpacing: '0.24em', color: cor,
    }, caixaAlta(texto)),
  );
}

/** Rótulo leve: quadradinho colorido + texto em caixa alta espaçada. */
export function rotulo(texto, { cor, corQuadrado = cor, tamanho = 22 } = {}) {
  return div(
    { alignItems: 'center' },
    div({
      width: 14, height: 14, backgroundColor: corQuadrado, marginRight: 18,
    }),
    div({
      fontFamily: 'Inter', fontWeight: 700, fontSize: tamanho, letterSpacing: '0.28em', color: cor,
    }, caixaAlta(texto)),
  );
}

/** Chip de cor sólida (editoria). */
export function chip(texto, { fundo, cor }) {
  return div(
    {
      backgroundColor: fundo, paddingTop: 14, paddingBottom: 14, paddingLeft: 24, paddingRight: 24,
    },
    div({
      fontFamily: 'Inter', fontWeight: 800, fontSize: 24, letterSpacing: '0.2em', color: cor,
    }, caixaAlta(texto)),
  );
}

/** Rodapé: filete, @hdlsolucoes, linha de apoio e indicador à direita. */
export function rodape({
  linha, indicador, corTexto, corApoio, corFilete, corIndicador = corApoio,
}) {
  return div(
    {
      position: 'absolute', left: MARGEM, right: MARGEM, bottom: 72, justifyContent: 'space-between', alignItems: 'flex-end',
    },
    div(
      { flexDirection: 'column' },
      div({
        width: 220, height: 2, backgroundColor: corFilete, marginBottom: 22,
      }),
      div({
        fontFamily: 'Inter', fontWeight: 700, fontSize: 28, color: corTexto,
      }, '@hdlsolucoes'),
      linha ? div({
        fontFamily: 'Inter', fontWeight: 400, fontSize: 22, color: corApoio, marginTop: 6,
      }, linha) : null,
    ),
    indicador ? div({
      fontFamily: 'Inter', fontWeight: 700, fontSize: 28, color: corIndicador,
    }, indicador) : null,
  );
}

/**
 * Manchete com palavras de destaque. `partes` = [{ texto, destaque }]; cada palavra vira uma div
 * (flex-wrap) para colorir só os trechos marcados.
 */
export function manchete(partes, {
  tamanho, cor, corDestaque, peso = 800, altura = 1.06, espacamento = '-0.02em',
}) {
  return div(
    { flexWrap: 'wrap', columnGap: Math.round(tamanho * 0.26) },
    ...partes.map((p) => div({
      fontFamily: 'Inter',
      fontWeight: peso,
      fontSize: tamanho,
      lineHeight: altura,
      letterSpacing: espacamento,
      color: p.destaque ? corDestaque : cor,
    }, p.texto)),
  );
}

/** Título em caixa alta com a última palavra (e o ponto final) em destaque. */
export function partesUltimaPalavra(titulo) {
  const palavras = caixaAlta(titulo).split(' ').filter(Boolean);
  if (palavras.length === 0) return [];
  const ultima = palavras.pop();
  const fecha = /[.?!…:]$/.test(ultima) ? ultima : `${ultima}.`;
  return [...palavras.map((texto) => ({ texto })), { texto: fecha, destaque: true }];
}

/**
 * Título com destaque marcado por asteriscos: "Tire sua ideia *do papel.*".
 * Sem asteriscos, destaca a última palavra.
 */
export function partesMarcadas(titulo) {
  const t = limpar(titulo);
  if (!t.includes('*')) {
    const palavras = t.split(' ').filter(Boolean);
    const ultima = palavras.pop();
    return ultima ? [...palavras.map((texto) => ({ texto })), { texto: ultima, destaque: true }] : [];
  }
  const partes = [];
  t.split('*').forEach((trecho, i) => {
    for (const texto of trecho.split(' ').filter(Boolean)) partes.push({ texto, destaque: i % 2 === 1 });
  });
  return partes;
}

/* ---------- Render ---------- */

/** Converte a árvore de vnodes do satori em JPEG (padrão LARGURA x ALTURA, o feed; o story usa ALTURA_STORY). */
export async function renderizarJpeg(vnode, { qualidade = 88, largura = LARGURA, altura = ALTURA } = {}) {
  const fontes = await carregarFontes();
  const svg = await satori(vnode, { width: largura, height: altura, fonts: fontes });
  const imagem = new Resvg(svg, { fitTo: { mode: 'width', value: largura } }).render();
  const jpg = jpeg.encode({ data: imagem.pixels, width: imagem.width, height: imagem.height }, qualidade);
  return Buffer.from(jpg.data);
}
