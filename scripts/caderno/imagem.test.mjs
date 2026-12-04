import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buscarImagemWikipedia, termosImagem, resolverImagem, extrairImagensDeHtml, urlSemSelo, dimensoesImagem, validarImagem, escolherImagem, backfill, candidatosDasFontes } from './imagem.mjs';
import { publicarPost } from './publicar.mjs';
import { parseFeed } from './rss.mjs';
import { validar, limparAssuntosImagem } from './validar.mjs';

function png(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
function jpeg(w, h) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);
  const dht = Buffer.from([0xff, 0xc4, 0x00, 0x04, 0x00, 0x00]);
  const sof = Buffer.alloc(19);
  sof[0] = 0xff; sof[1] = 0xc2; sof.writeUInt16BE(17, 2); sof[4] = 8;
  sof.writeUInt16BE(h, 5); sof.writeUInt16BE(w, 7); sof[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, dht, sof, Buffer.alloc(8)]);
}
function resp(buf, { ok = true, headers = {} } = {}) {
  return { ok, status: ok ? 200 : 404, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), text: async () => buf.toString() };
}
const fetchDe = (mapa) => async (url) => (mapa[url] ? resp(mapa[url]) : resp(Buffer.alloc(0), { ok: false }));

test('extrairImagensDeHtml: formas de meta, prioridade, entidades e URLs relativas', () => {
  const html = `<head>
    <meta name="twitter:image" content="https://x.com/t.jpg">
    <meta content='/img/og.jpg?a=1&amp;b=2' property='og:image'>
    <meta property="og:image:secure_url" content="https://x.com/seguro.png"/>
    <meta name="twitter:image:src" content="//cdn.x.com/src.jpg">
    <link rel="image_src" href="foto.jpg">
    <meta property="og:image" content="https://x.com/t.jpg">
    <meta property="og:image" content="ftp://x.com/a.jpg">
  </head>`;
  assert.deepEqual(extrairImagensDeHtml(html, 'https://x.com/noticia/1'), [
    'https://x.com/seguro.png',
    'https://x.com/img/og.jpg?a=1&b=2',
    'https://x.com/t.jpg',
    'https://cdn.x.com/src.jpg',
    'https://x.com/noticia/foto.jpg',
  ]);
});

test('extrairImagensDeHtml: descarta logo/placeholder e svg/gif/webp/avif', () => {
  const html = ['logo.png', 'Placeholder.jpg', 'img/default-share.jpg', 'a.webp', 'a.svg', 'a.gif', 'a.avif', 'ok.jpg']
    .map((u) => `<meta property="og:image" content="https://x.com/${u}">`).join('');
  assert.deepEqual(extrairImagensDeHtml(html, 'https://x.com/'), ['https://x.com/ok.jpg']);
  assert.deepEqual(extrairImagensDeHtml('<p>nada</p>', 'https://x.com/'), []);
});

test('dimensoesImagem: PNG e JPEG (pulando DHT) e lixo', () => {
  assert.deepEqual(dimensoesImagem(png(1200, 630)), { tipo: 'image/png', largura: 1200, altura: 630 });
  assert.deepEqual(dimensoesImagem(jpeg(2048, 1536)), { tipo: 'image/jpeg', largura: 2048, altura: 1536 });
  assert.equal(dimensoesImagem(Buffer.from('RIFF....WEBPVP8 ')), null);
  assert.equal(dimensoesImagem(Buffer.alloc(3)), null);
});

test('validarImagem: ok, tipo errado, pequena, grande, proporção e erro de rede', async () => {
  const ok = await validarImagem('https://x/a', { fetchImpl: fetchDe({ 'https://x/a': jpeg(1200, 800) }) });
  assert.deepEqual(ok, { url: 'https://x/a', largura: 1200, altura: 800, tipo: 'image/jpeg' });
  const f = (b, o) => validarImagem('https://x/a', { fetchImpl: async () => resp(b, o) });
  assert.equal(await f(Buffer.from('<html>nao sou imagem</html>')), null);
  assert.equal(await f(png(500, 500)), null);
  assert.equal(await f(png(1200, 300)), null);
  assert.equal(await f(png(3000, 1000)), null);
  assert.equal(await f(png(1200, 800), { headers: { 'content-length': String(9 * 1024 * 1024) } }), null);
  assert.equal(await f(Buffer.concat([png(1200, 800), Buffer.alloc(9 * 1024 * 1024)])), null);
  assert.equal(await f(png(1200, 800), { ok: false }), null);
  assert.equal(await validarImagem('https://x/a', { fetchImpl: async () => { throw new Error('rede'); } }), null);
});

test('escolherImagem pula inválidas, devolve fonte e limita a 6', async () => {
  const mapa = { 'https://x/2': png(100, 100), 'https://x/3': png(1200, 700) };
  const r = await escolherImagem([{ url: 'https://x/1', fonte: 'A' }, { url: 'https://x/2', fonte: 'A' }, { url: 'https://x/3', fonte: 'B' }], { fetchImpl: fetchDe(mapa) });
  assert.deepEqual(r, { url: 'https://x/3', largura: 1200, altura: 700, tipo: 'image/png', fonte: 'B' });
  let n = 0;
  const cands = Array.from({ length: 10 }, (_, i) => ({ url: `https://x/${i}`, fonte: 'A' }));
  assert.equal(await escolherImagem(cands, { fetchImpl: async () => { n++; return resp(Buffer.alloc(0), { ok: false }); } }), null);
  assert.equal(n, 6);
  assert.equal(await escolherImagem([]), null);
});

test('parseFeed lê imagemRss e candidatosDasFontes põe HTML antes do RSS', () => {
  const xml = `<rss xmlns:media="http://search.yahoo.com/mrss/"><channel><item><title>T</title><link>https://x.com/a</link>
    <media:content url="https://x.com/m.jpg" medium="image"/><pubDate>Wed, 25 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title>U</title><link>https://x.com/b</link><enclosure url="https://x.com/e.jpg" type="image/jpeg"/></item>
    <item><title>V</title><link>https://x.com/c</link><enclosure url="https://x.com/e.mp3" type="audio/mpeg"/></item></channel></rss>`;
  const itens = parseFeed(xml, { id: 'x', nome: 'X', idioma: 'pt' });
  assert.equal(itens[0].imagemRss, 'https://x.com/m.jpg');
  assert.equal(itens[1].imagemRss, 'https://x.com/e.jpg');
  assert.equal(itens[2].imagemRss, undefined);
  const c = candidatosDasFontes([{ item: { ...itens[0], fonteNome: 'X' }, imagens: ['https://x.com/og.jpg'] }]);
  assert.deepEqual(c, [{ url: 'https://x.com/og.jpg', fonte: 'X' }, { url: 'https://x.com/m.jpg', fonte: 'X' }]);
});

const BASE = () => ({
  titulo: 'Notícia de teste sobre tecnologia', subtitulo: 'Sub', resumo: 'Resumo.', categoria: 'Tecnologia', tags: ['a'], palavras: 600,
  pontosChave: ['p'], secoes: [{ titulo: null, paragrafos: ['x'] }], porQueImporta: 'Importa.',
});
test('publicarPost grava imagem no post e no índice só quando presente', async () => {
  const raiz = await mkdtemp(path.join(tmpdir(), 'caderno-img-'));
  const item = { fonteNome: 'Tecnoblog', url: 'https://tecnoblog.net/a', titulo: 'T', publicadoEm: '2026-11-25T10:00:00.000Z', idioma: 'pt' };
  const conteudo = { ...BASE() };
  void validar;
  const imagem = { url: 'https://x/a.jpg', largura: 2048, altura: 1536, tipo: 'image/jpeg', fonte: 'Tecnoblog' };
  const r1 = await publicarPost(raiz, { conteudo, fontes: [item], modelo: 'm', destaque: 1, chave: ['a'], imagem }, new Date('2026-11-25T13:07:00Z'));
  const r2 = await publicarPost(raiz, { conteudo, fontes: [item], modelo: 'm', destaque: 1, chave: ['b'], imagem: null }, new Date('2026-11-25T14:07:00Z'));
  assert.deepEqual(r1.post.imagem, imagem);
  const chaves = Object.keys(r1.post);
  assert.equal(chaves.indexOf('imagem'), chaves.indexOf('porQueImporta') + 1);
  assert.equal(chaves.indexOf('imagem') + 1, chaves.indexOf('fontes'));
  assert.equal('imagem' in r2.post, false);
  const idx = JSON.parse(await readFile(path.join(raiz, 'index.json'), 'utf8'));
  assert.deepEqual(idx.posts.find((p) => p.slug === r1.slug).imagem, { url: imagem.url, fonte: 'Tecnoblog' });
  assert.equal('imagem' in idx.posts.find((p) => p.slug === r2.slug), false);
});

test('backfill grava imagem em posts recentes sem imagem (e respeita dry-run)', async () => {
  const raiz = await mkdtemp(path.join(tmpdir(), 'caderno-bf-'));
  const agora = new Date('2026-12-04T12:00:00Z');
  const mk = (slug, dias, url) => ({ slug, publicadoEm: new Date(agora - dias * 86400000).toISOString(), fontes: [{ nome: 'Fonte', url }], post: { slug, titulo: slug, porQueImporta: 'x', fontes: [{ nome: 'Fonte', url }] } });
  const posts = [mk('novo', 1, 'https://x.com/n'), mk('velho', 30, 'https://x.com/v'), mk('sem', 1, 'https://x.com/s')];
  await mkdir(path.join(raiz, 'posts'), { recursive: true });
  for (const p of posts) await writeFile(path.join(raiz, 'posts', `${p.slug}.json`), JSON.stringify(p.post));
  await writeFile(path.join(raiz, 'index.json'), JSON.stringify({ versao: 1, posts: posts.map(({ post, ...e }) => e) }));
  const mapa = { 'https://x.com/n': Buffer.from('<meta property="og:image" content="/f.jpg">'), 'https://x.com/s': Buffer.from('<p>sem meta</p>'), 'https://x.com/f.jpg': jpeg(1200, 800) };
  const f = fetchDe(mapa);
  const seco = await backfill(raiz, { dias: 7, agora, dryRun: true, fetchImpl: f, log: () => {} });
  // 'novo' usa a foto da fonte; 'sem' (fonte sem og:image e sem Wikipedia no mapa) cai na reserva.
  assert.equal(seco.filter((r) => r.imagem).length, 2);
  assert.equal(seco.find((r) => r.slug === 'sem').imagem.reserva, true);
  assert.equal('imagem' in JSON.parse(await readFile(path.join(raiz, 'posts', 'novo.json'), 'utf8')), false);
  await backfill(raiz, { dias: 7, agora, fetchImpl: f, log: () => {} });
  const p = JSON.parse(await readFile(path.join(raiz, 'posts', 'novo.json'), 'utf8'));
  assert.equal(p.imagem.url, 'https://x.com/f.jpg');
  assert.equal(p.imagem.fonte, 'Fonte');
  assert.equal(Object.keys(p).indexOf('imagem') + 1, Object.keys(p).indexOf('fontes'));
  const idx = JSON.parse(await readFile(path.join(raiz, 'index.json'), 'utf8'));
  assert.equal(idx.posts.find((x) => x.slug === 'novo').imagem.fonte, 'Fonte');
  assert.equal('imagem' in idx.posts.find((x) => x.slug === 'velho'), false);
  const sem = JSON.parse(await readFile(path.join(raiz, 'posts', 'sem.json'), 'utf8'));
  assert.equal(sem.imagem.reserva, true);
  assert.equal(sem.imagem.fonte, 'Wikimedia Commons');
  assert.equal(idx.posts.find((x) => x.slug === 'sem').imagem.reserva, true);
});

test('urlSemSelo: troca o og:image do Guardian pelo recorte limpo e vem antes do original', () => {
  const guardian = 'https://i.guim.co.uk/img/media/54b95db96a7e335fb27a599e69442a5c7588a445/467_0_4679_3742/master/4679.jpg?width=1200&overlay-base64=L2lt&s=03fc';
  const limpa = 'https://media.guim.co.uk/54b95db96a7e335fb27a599e69442a5c7588a445/467_0_4679_3742/2000.jpg';
  assert.equal(urlSemSelo(guardian), limpa);
  assert.equal(urlSemSelo('https://exemplo.com/foto.jpg'), null);
  const html = `<meta property="og:image" content="${guardian.replace(/&/g, '&amp;')}">`;
  assert.deepEqual(extrairImagensDeHtml(html, 'https://www.theguardian.com/x'), [limpa, guardian]);
});

/* ---------- imagem do assunto (Wikipedia) e reserva ---------- */

// Fetch falso da API da Wikipedia: responde por título (titles=) ou busca (gsrsearch=).
function fetchWikipedia({ paginas = {}, busca = {}, arquivos = {} }) {
  return async (url) => {
    const u = new URL(url);
    const json = (obj) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => obj });
    if (u.hostname === 'en.wikipedia.org') {
      const titles = u.searchParams.get('titles');
      if (titles?.startsWith('File:')) {
        return json({ query: { pages: [{ imageinfo: [{ descriptionurl: 'https://commons.wikimedia.org/wiki/' + titles, extmetadata: { Artist: { value: '<a href="x">Fulano</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] }] } });
      }
      if (titles) return json({ query: { pages: [paginas[titles] || { title: titles, missing: true }] } });
      return json({ query: { pages: busca[u.searchParams.get('gsrsearch')] || [] } });
    }
    const buf = arquivos[url.split('?')[0]];
    return buf ? { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) } : { ok: false, status: 404 };
  };
}

test('buscarImagemWikipedia: título exato de tecnologia, crédito do autor e licença', async () => {
  const f = fetchWikipedia({
    paginas: { 'Nintendo Switch': { title: 'Nintendo Switch', description: 'Hybrid video game console', pageimage: 'Switch.jpg', thumbnail: { source: 'https://upload.test/switch.jpg?utm=1' } } },
    arquivos: { 'https://upload.test/switch.jpg': jpeg(1280, 800) },
  });
  const img = await buscarImagemWikipedia('Nintendo Switch', { fetchImpl: f });
  assert.equal(img.url, 'https://upload.test/switch.jpg');
  assert.equal(img.credito, 'Fulano / Wikimedia Commons (CC BY-SA 4.0)');
  assert.equal(img.assunto, 'Nintendo Switch');
  assert.equal(img.modo, undefined);
});

test('buscarImagemWikipedia: ignora artigo fora de tecnologia e acha o certo na busca; SVG vira logo', async () => {
  const f = fetchWikipedia({
    paginas: { Telegram: { title: 'Telegram', description: 'Message transmitted by telegraph', pageimage: 'Old.jpg', thumbnail: { source: 'https://upload.test/old.jpg' } } },
    busca: {
      Telegram: [
        { index: 1, title: 'Telegram', description: 'Message transmitted by telegraph', pageimage: 'Old.jpg', thumbnail: { source: 'https://upload.test/old.jpg' } },
        { index: 2, title: 'Telegram (software)', description: 'Cloud-based instant messaging service', pageimage: 'Telegram_logo.svg', thumbnail: { source: 'https://upload.test/tg.svg.png' } },
      ],
    },
    arquivos: { 'https://upload.test/tg.svg.png': png(1280, 1280), 'https://upload.test/old.jpg': jpeg(1280, 900) },
  });
  const img = await buscarImagemWikipedia('Telegram', { fetchImpl: f });
  assert.equal(img.assunto, 'Telegram (software)');
  assert.equal(img.modo, 'logo');
  assert.equal(img.credito, 'Telegram / Wikimedia Commons (CC BY-SA 4.0)');
});

test('buscarImagemWikipedia: nada utilizável devolve null sem lançar', async () => {
  assert.equal(await buscarImagemWikipedia('Inexistente', { fetchImpl: fetchWikipedia({}) }), null);
  assert.equal(await buscarImagemWikipedia('x', { fetchImpl: async () => { throw new Error('rede'); } }), null);
});

test('termosImagem: assuntos da IA primeiro, depois nomes próprios do título e a primeira tag', () => {
  assert.deepEqual(
    termosImagem({ assuntosImagem: ['Samsung Galaxy Tab'], titulo: 'Samsung reduz o preço do Galaxy Tab S10 FE Plus na Black Friday', tags: ['samsung', 'tablet'] }),
    ['Samsung Galaxy Tab', 'Galaxy Tab S10 FE Plus', 'Black Friday', 'Samsung'],
  );
  assert.deepEqual(termosImagem({ titulo: 'Tentativas de rodar GTA 6 no Android', tags: ['games'] }), ['GTA 6', 'Android', 'games']);
});

test('resolverImagem: sem foto nas fontes nem na Wikipedia, devolve a reserva da editoria', async () => {
  const img = await resolverImagem({ candidatos: [], post: { titulo: 'Algo sem nome', categoria: 'ciencia', tags: ['espaco'] } }, { fetchImpl: fetchWikipedia({}) });
  assert.equal(img.reserva, true);
  assert.match(img.url, /Hubble/);
  assert.match(img.credito, /NASA \/ Wikimedia Commons/);
});

test('limparAssuntosImagem: só textos curtos, sem duplicatas, no máximo 4', () => {
  assert.deepEqual(limparAssuntosImagem(['Telegram (software)', ' <b>Nvidia</b> ', 'a', 5, 'Nvidia', 'x'.repeat(90), 'Nvidia ']), ['Telegram (software)', 'bNvidia/b', 'Nvidia']);
  assert.deepEqual(limparAssuntosImagem(null), []);
});
