import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import jpeg from 'jpeg-js';
import {
  LARGURA, ALTURA, ALTURA_STORY, descreverSlides, contarSlides, renderizarSlide, renderizarStory, carregarFotoPost, textoCredito,
} from '../_lib/instagram-slides.js';
import { processar, CACHE_LONGO, CACHE_CURTO } from '../caderno/ig/[arquivo].js';

const DIR_POSTS = new URL('../../public/caderno/posts/', import.meta.url);

async function postReal() {
  const arquivos = (await readdir(DIR_POSTS)).filter((f) => f.endsWith('.json')).sort();
  return JSON.parse(await readFile(new URL(arquivos[0], DIR_POSTS), 'utf8'));
}

const base = { slug: 'teste-20261201', titulo: 'Título', subtitulo: 'Sub', categoria: 'ia', resumo: 'Resumo do post.' };

test('4 pontos-chave geram 4 slides: capa, 2 de pontos e CTA', () => {
  const slides = descreverSlides({ ...base, pontosChave: ['a', 'b', 'c', 'd', 'e'] });
  assert.deepEqual(slides.map((s) => s.tipo), ['capa', 'pontos', 'pontos', 'cta']);
  assert.deepEqual(slides[1].pontos, ['a', 'b']);
  assert.deepEqual(slides[2].pontos, ['c', 'd']);
  assert.equal(contarSlides({ ...base, pontosChave: ['a', 'b', 'c', 'd'] }), 4);
});

test('1 ou 2 pontos-chave geram 3 slides', () => {
  assert.equal(contarSlides({ ...base, pontosChave: ['a'] }), 3);
  assert.equal(contarSlides({ ...base, pontosChave: ['a', 'b'] }), 3);
});

test('sem pontos-chave usa o resumo em "Em resumo"', () => {
  const slides = descreverSlides({ ...base, pontosChave: [] });
  assert.equal(slides.length, 3);
  assert.equal(slides[1].titulo, 'Em resumo');
  assert.deepEqual(slides[1].pontos, ['Resumo do post.']);
  assert.equal(descreverSlides({ ...base }).length, 3);
});

test('caracteres fora do subset das fontes são removidos', () => {
  const [capa] = descreverSlides({ ...base, titulo: 'IA → futuro 🚀 “aspas” — ok', pontosChave: [] });
  assert.equal(capa.titulo, 'IA futuro “aspas” — ok');
});

test('renderizarSlide gera JPEG 1080x1350 para todos os slides de um post real', async () => {
  const post = await postReal();
  const total = contarSlides(post);
  assert.ok(total >= 3 && total <= 4);
  for (let n = 1; n <= total; n += 1) {
    const buf = await renderizarSlide(post, n, { foto: null });
    assert.ok(Buffer.isBuffer(buf));
    assert.equal(buf[0], 0xFF);
    assert.equal(buf[1], 0xD8);
    const img = jpeg.decode(buf);
    assert.equal(img.width, LARGURA);
    assert.equal(img.height, ALTURA);
  }
});

test('renderizarSlide lança RangeError fora do intervalo', async () => {
  const post = await postReal();
  await assert.rejects(renderizarSlide(post, 0, { foto: null }), RangeError);
  await assert.rejects(renderizarSlide(post, contarSlides(post) + 1, { foto: null }), RangeError);
});

/* ---------- endpoint ---------- */

const env = { SITE_URL: 'https://exemplo.test/' };
const semRede = async () => { throw new Error('não deveria baixar foto'); };
const respostaJson = (obj, status = 200) => ({ ok: status < 400, status, json: async () => obj });

test('endpoint: nome inválido retorna 400', async () => {
  const fetchFn = async () => { throw new Error('não deveria buscar'); };
  for (const arquivo of ['x.jpg', 'a-b.0.jpg', 'A-b.1.jpg', 'a-b.10.jpg', 'a--b.1.jpg', 'a-b.1.png', undefined]) {
    const r = await processar({ arquivo, fetchFn, env });
    assert.equal(r.status, 400, String(arquivo));
    assert.equal(r.headers['Cache-Control'], 'no-store');
  }
});

test('endpoint: post inexistente retorna 404 e usa SITE_URL sem barra final', async () => {
  let url;
  const fetchFn = async (u) => { url = u; return respostaJson({}, 404); };
  const r = await processar({ arquivo: 'nao-existe-20261201.1.jpg', fetchFn, env });
  assert.equal(r.status, 404);
  assert.equal(url, 'https://exemplo.test/caderno/posts/nao-existe-20261201.json');
});

test('endpoint: n acima do total de slides retorna 404', async () => {
  const post = { ...base, pontosChave: ['a'] };
  const r = await processar({ arquivo: 'teste-20261201.4.jpg', fetchFn: async () => respostaJson(post), env });
  assert.equal(r.status, 404);
});

test('endpoint: erro inesperado retorna 500 sem vazar detalhes', async () => {
  const original = console.error;
  console.error = () => {};
  try {
    const r = await processar({ arquivo: 'teste-20261201.1.jpg', fetchFn: async () => { throw new Error('segredo'); }, env });
    assert.equal(r.status, 500);
    assert.ok(!String(r.corpo).includes('segredo'));
  } finally {
    console.error = original;
  }
});

test('endpoint: 200 com JPEG e cache longo', async () => {
  const post = await postReal();
  const r = await processar({
    // Sem imagem no post: usa a reserva da editoria (baixada aqui pelo fetch falso).
    arquivo: `${post.slug}.2.jpg`, fetchFn: async () => respostaJson({ ...post, imagem: undefined }), fetchFoto: async () => respostaFoto(jpegFalso()), env,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'image/jpeg');
  assert.equal(r.headers['Cache-Control'], CACHE_LONGO);
  assert.equal(r.corpo[0], 0xFF);
  assert.equal(r.corpo[1], 0xD8);
});

test('endpoint: fallback do SPA (200 com HTML) é tratado como notícia inexistente', async () => {
  const fetchFn = async () => ({
    ok: true, status: 200, headers: { get: () => 'text/html; charset=utf-8' }, json: async () => { throw new Error('não é JSON'); },
  });
  const r = await processar({ arquivo: 'nao-existe-20261201.1.jpg', fetchFn, env });
  assert.equal(r.status, 404);
  assert.equal(r.headers['Cache-Control'], 'no-store');
});

/* ---------- foto da notícia ---------- */

// JPEG sintético (gradiente) para os testes não dependerem de rede.
function jpegFalso(largura = 1200, altura = 800) {
  const data = Buffer.alloc(largura * altura * 4);
  for (let i = 0; i < largura * altura; i += 1) {
    data[i * 4] = (i % largura) % 256;
    data[i * 4 + 1] = 120;
    data[i * 4 + 2] = Math.floor(i / largura) % 256;
    data[i * 4 + 3] = 255;
  }
  return Buffer.from(jpeg.encode({ data, width: largura, height: altura }, 80).data);
}

const respostaFoto = (buf, tipo = 'image/jpeg') => ({
  ok: true,
  status: 200,
  headers: { get: (h) => (h.toLowerCase() === 'content-type' ? tipo : String(buf.length)) },
  arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
});

const comFoto = {
  ...base,
  categoria: 'hardware',
  pontosChave: ['a', 'b'],
  imagem: { url: 'https://img.exemplo.test/foto.jpg', fonte: 'Exemplo', largura: 1200, altura: 800 },
};

test('capa leva URL e crédito da foto; sem imagem, sem crédito', () => {
  const [capa] = descreverSlides(comFoto);
  assert.equal(capa.foto, 'https://img.exemplo.test/foto.jpg');
  assert.equal(capa.credito, 'Foto: Exemplo');
  const [semFoto] = descreverSlides(base);
  assert.equal(semFoto.foto, null);
  assert.equal(semFoto.credito, '');
});

test('renderizarSlide baixa a foto da capa e dos pontos, mas não do CTA', async () => {
  const foto = jpegFalso();
  const pedidas = [];
  const fetchFn = async (url) => { pedidas.push(url); return respostaFoto(foto); };
  for (let n = 1; n <= 3; n += 1) {
    const img = jpeg.decode(await renderizarSlide(comFoto, n, { fetchFn }));
    assert.equal(img.width, LARGURA);
    assert.equal(img.height, ALTURA);
  }
  assert.deepEqual(pedidas, [comFoto.imagem.url, comFoto.imagem.url]);
});

test('foto em formato não suportado (WebP) cai no layout sem foto', async () => {
  const webp = Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'binary');
  const buf = await renderizarSlide(comFoto, 1, { fetchFn: async () => respostaFoto(webp, 'image/webp') });
  assert.equal(buf[0], 0xFF);
  assert.equal(buf[1], 0xD8);
});

test('endpoint: foto ok mantém cache longo', async () => {
  const r = await processar({
    arquivo: 'teste-20261201.1.jpg', fetchFn: async () => respostaJson(comFoto), fetchFoto: async () => respostaFoto(jpegFalso()), env,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers['Cache-Control'], CACHE_LONGO);
});

test('endpoint: foto que falha gera slide sem foto com cache curto', async () => {
  const r = await processar({
    arquivo: 'teste-20261201.1.jpg', fetchFn: async () => respostaJson(comFoto), fetchFoto: async () => ({ ok: false, status: 403 }), env,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'image/jpeg');
  assert.equal(r.headers['Cache-Control'], CACHE_CURTO);
});

test('endpoint: slide final (CTA) não baixa foto', async () => {
  const r = await processar({
    arquivo: 'teste-20261201.3.jpg', fetchFn: async () => respostaJson(comFoto), fetchFoto: semRede, env,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers['Cache-Control'], CACHE_LONGO);
});

/* ---------- reserva da editoria e logos ---------- */

test('sem imagem no post, usa a reserva da editoria (e o crédito dela)', async () => {
  const pedidas = [];
  const fetchFn = async (url) => { pedidas.push(url); return respostaFoto(jpegFalso()); };
  const r = await carregarFotoPost({ ...base, categoria: 'seguranca' }, { fetchFn });
  assert.ok(r.foto);
  assert.equal(r.falhou, false);
  assert.equal(r.imagem.reserva, true);
  assert.match(pedidas[0], /Padlock/);
  assert.match(textoCredito(r.imagem), /^Foto: Tomasz Sienicki \/ Wikimedia Commons/);
});

test('imagem do post que falha cai na reserva, mas marca falhou (cache curto)', async () => {
  const fetchFn = async (url) => (url.includes('exemplo.test') ? { ok: false, status: 404 } : respostaFoto(jpegFalso()));
  const r = await carregarFotoPost(comFoto, { fetchFn });
  assert.ok(r.foto);
  assert.equal(r.imagem.reserva, true);
  assert.equal(r.falhou, true);
});

test('logo (modo logo) renderiza inteiro e o crédito diz "Imagem:"', async () => {
  const logoPost = {
    ...comFoto,
    imagem: {
      url: 'https://upload.wikimedia.org/logo.png', modo: 'logo', fonte: 'Wikimedia Commons', credito: 'Telegram / Wikimedia Commons (domínio público)',
    },
  };
  assert.equal(descreverSlides(logoPost)[0].credito, 'Imagem: Telegram / Wikimedia Commons (domínio público)');
  for (const n of [1, 2]) {
    const img = jpeg.decode(await renderizarSlide(logoPost, n, { fetchFn: async () => respostaFoto(jpegFalso(600, 600)) }));
    assert.equal(img.width, LARGURA);
  }
});

/* ---------- chamada da capa e slide da manchete ---------- */

const comChamada = {
  ...comFoto,
  titulo: 'Um título completo e bem longo da notícia, que na capa vira uma chamada curta e direta ao ponto',
  chamada: 'Chip novo muda o jogo da IA',
};

test('com chamada: capa mostra a chamada e a manchete vem logo depois', () => {
  const slides = descreverSlides(comChamada);
  assert.deepEqual(slides.map((s) => s.tipo), ['capa', 'manchete', 'pontos', 'cta']);
  assert.equal(slides[0].titulo, 'Chip novo muda o jogo da IA');
  assert.equal(slides[0].comChamada, true);
  assert.equal(slides[1].titulo, comChamada.titulo);
  assert.equal(slides[1].subtitulo, 'Sub');
  assert.equal(contarSlides(comChamada), contarSlides({ ...comChamada, chamada: undefined }) + 1);
});

test('sem chamada (ou vazia): slides iguais aos de antes', () => {
  for (const chamada of [undefined, '', '   ']) {
    const slides = descreverSlides({ ...comChamada, chamada });
    assert.deepEqual(slides.map((s) => s.tipo), ['capa', 'pontos', 'cta']);
    assert.equal(slides[0].titulo, comChamada.titulo);
    assert.equal(slides[0].comChamada, undefined);
  }
});

test('renderizarSlide gera o slide da manchete, com e sem foto', async () => {
  for (const foto of [null, jpegFalso()]) {
    const buf = await renderizarSlide(comChamada, 2, { foto });
    assert.equal(buf[0], 0xFF);
    assert.equal(buf[1], 0xD8);
    const img = jpeg.decode(buf);
    assert.equal(img.width, LARGURA);
    assert.equal(img.height, ALTURA);
  }
});

test('manchete baixa a foto e aceita título e subtítulo longos', async () => {
  const longo = {
    ...comChamada,
    titulo: 'T'.repeat(10).repeat(12),
    subtitulo: 'Subtítulo extenso '.repeat(13).trim().slice(0, 220),
  };
  const pedidas = [];
  const fetchFn = async (url) => { pedidas.push(url); return respostaFoto(jpegFalso()); };
  assert.equal(jpeg.decode(await renderizarSlide(longo, 2, { fetchFn })).height, ALTURA);
  assert.deepEqual(pedidas, [comChamada.imagem.url]);
  assert.equal(jpeg.decode(await renderizarSlide(longo, 2, { foto: null })).height, ALTURA);
});

test('renderizarStory com chamada renderiza com e sem foto', async () => {
  for (const foto of [null, jpegFalso()]) {
    const img = jpeg.decode(await renderizarStory(comChamada, { foto }));
    assert.equal(img.height, ALTURA_STORY);
  }
});

/* ---------- story ---------- */

test('renderizarStory gera JPEG 1080x1920, com e sem foto', async () => {
  const titulo = 'Um título bem longo para testar o limite da manchete do story sem invadir a chamada para o link da bio do perfil';
  for (const opcoes of [{ foto: jpegFalso() }, { foto: null }, { foto: jpegFalso(600, 600), imagem: { ...comFoto.imagem, modo: 'logo' } }]) {
    const buf = await renderizarStory({ ...comFoto, titulo }, opcoes);
    assert.equal(buf[0], 0xFF);
    assert.equal(buf[1], 0xD8);
    const img = jpeg.decode(buf);
    assert.equal(img.width, LARGURA);
    assert.equal(img.height, ALTURA_STORY);
    assert.equal(ALTURA_STORY, 1920);
  }
});

test('renderizarStory sem `foto` baixa a imagem do post', async () => {
  const pedidas = [];
  const fetchFn = async (url) => { pedidas.push(url); return respostaFoto(jpegFalso()); };
  const img = jpeg.decode(await renderizarStory(comFoto, { fetchFn }));
  assert.equal(img.height, ALTURA_STORY);
  assert.deepEqual(pedidas, [comFoto.imagem.url]);
});

test('endpoint: .story.jpg retorna JPEG 1080x1920 com cache longo', async () => {
  const r = await processar({
    arquivo: 'teste-20261201.story.jpg', fetchFn: async () => respostaJson(comFoto), fetchFoto: async () => respostaFoto(jpegFalso()), env,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'image/jpeg');
  assert.equal(r.headers['Cache-Control'], CACHE_LONGO);
  const img = jpeg.decode(r.corpo);
  assert.equal(img.width, LARGURA);
  assert.equal(img.height, ALTURA_STORY);
});

test('endpoint: story com foto que falha usa cache curto; nomes inválidos seguem 400', async () => {
  const r = await processar({
    arquivo: 'teste-20261201.story.jpg', fetchFn: async () => respostaJson(comFoto), fetchFoto: async () => ({ ok: false, status: 403 }), env,
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers['Cache-Control'], CACHE_CURTO);
  for (const arquivo of ['a-b.stories.jpg', 'a-b.story.png', 'A-b.story.jpg', '.story.jpg']) {
    assert.equal((await processar({ arquivo, fetchFn: semRede, env })).status, 400, arquivo);
  }
});
