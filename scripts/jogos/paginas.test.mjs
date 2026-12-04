import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gerarPaginasJogos, paginaComTitulo, PAGINAS_JOGOS } from './paginas.mjs';

test('gera um index.html em cada rota dos jogos, com o título da página', async () => {
  const dist = await mkdtemp(path.join(tmpdir(), 'jogos-dist-'));
  try {
    await writeFile(path.join(dist, 'index.html'), '<html><head><title>HDL</title></head><body><div id="root"></div></body></html>');
    // A pasta do catálogo já existe no build (é ela que fazia /jogos/ dar 404 na Vercel).
    await mkdir(path.join(dist, 'jogos', 'disco-de-ouro'), { recursive: true });
    await gerarPaginasJogos({ distDir: dist, log: () => {} });
    for (const { rota, titulo } of PAGINAS_JOGOS) {
      const html = await readFile(path.join(dist, ...rota.split('/').filter(Boolean), 'index.html'), 'utf8');
      assert.match(html, /<div id="root"><\/div>/, rota);
      assert.ok(html.includes(`<title>${titulo.replace(/&/g, '&amp;')}</title>`), rota);
    }
    assert.deepEqual(PAGINAS_JOGOS.map((p) => p.rota), ['/jogos/', '/jogos/disco-de-ouro/', '/jogos/disco-de-ouro/mata-mata/', '/jogos/primeiro-acorde/']);
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test('paginaComTitulo põe o título mesmo sem <title> no template e escapa o texto', () => {
  assert.equal(paginaComTitulo('<head></head>', 'A & B'), '<head><title>A &amp; B</title></head>');
  assert.equal(paginaComTitulo('<head><title>x</title></head>', 'Jogos'), '<head><title>Jogos</title></head>');
});
