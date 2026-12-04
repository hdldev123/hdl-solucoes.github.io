import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { validarPostMarca, renderizarSlideMarca } from '../_lib/instagram-marca.js';
import { CATEGORIAS_MARCA, partesMarcadas } from '../_lib/instagram-base.js';
import { gerarPost } from '../../scripts/instagram/marca.mjs';

const DIR_EXEMPLOS = new URL('../../scripts/instagram/exemplos/', import.meta.url);

test('partesMarcadas destaca trechos entre asteriscos ou a última palavra', () => {
  assert.deepEqual(partesMarcadas('Tire sua ideia *do papel.*'), [
    { texto: 'Tire', destaque: false }, { texto: 'sua', destaque: false }, { texto: 'ideia', destaque: false },
    { texto: 'do', destaque: true }, { texto: 'papel.', destaque: true },
  ]);
  assert.deepEqual(partesMarcadas('Somos a HDL.').map((p) => !!p.destaque), [false, false, true]);
});

test('validarPostMarca aponta categoria, tipo e campos obrigatórios', () => {
  assert.deepEqual(validarPostMarca({ categoria: 'cases', slides: [{ tipo: 'capa', titulo: 'Oi' }] }), []);
  const erros = validarPostMarca({
    categoria: 'caderno',
    slides: [{ tipo: 'video', titulo: '' }, { tipo: 'lista', titulo: 'x', itens: [] }, { tipo: 'numero', titulo: 'x' }],
  });
  assert.equal(erros.length, 5);
  assert.match(erros[0], /categoria inválida/);
  assert.ok(validarPostMarca(null).length > 0);
  assert.ok(validarPostMarca({ categoria: 'hdl', slides: [] }).length > 0);
});

test('todos os exemplos são válidos e cobrem todas as categorias', async () => {
  const arquivos = (await readdir(DIR_EXEMPLOS)).filter((f) => f.endsWith('.json'));
  const categorias = new Set();
  for (const f of arquivos) {
    const spec = JSON.parse(await readFile(new URL(f, DIR_EXEMPLOS), 'utf8'));
    assert.deepEqual(validarPostMarca(spec), [], f);
    categorias.add(spec.categoria);
  }
  assert.deepEqual([...categorias].sort(), Object.keys(CATEGORIAS_MARCA).sort());
});

test('renderizarSlideMarca gera JPEG 1080x1350 para cada tipo de slide', async () => {
  const spec = {
    categoria: 'numeros',
    slides: [
      { tipo: 'capa', titulo: 'Capa *teste.*', texto: 'Texto', botao: 'Botão' },
      { tipo: 'lista', titulo: 'Lista', itens: ['um', 'dois'] },
      { tipo: 'numero', numero: '42', titulo: 'Número' },
      { tipo: 'cta', titulo: 'Fim', botao: 'Seguir' },
    ],
  };
  for (let n = 1; n <= spec.slides.length; n += 1) {
    const img = jpeg.decode(await renderizarSlideMarca(spec, n));
    assert.equal(img.width, 1080);
    assert.equal(img.height, 1350);
  }
  await assert.rejects(renderizarSlideMarca(spec, 5), RangeError);
  await assert.rejects(renderizarSlideMarca({ categoria: 'x', slides: [] }, 1), /Post inválido/);
});

test('gerarPost (CLI) grava um JPEG por slide e recusa imagem que não é JPEG/PNG', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'marca-'));
  const arq = path.join(dir, 'post.json');
  await writeFile(arq, JSON.stringify({ categoria: 'bastidores', slides: [{ tipo: 'capa', titulo: 'Oi' }, { tipo: 'cta', titulo: 'Tchau' }] }));
  const gerados = await gerarPost(arq, { saida: path.join(dir, 'saida') });
  assert.equal(gerados.length, 2);
  assert.equal((await readFile(gerados[0]))[0], 0xFF);

  await writeFile(path.join(dir, 'foto.webp'), 'RIFF....WEBP');
  await writeFile(arq, JSON.stringify({ categoria: 'bastidores', slides: [{ tipo: 'capa', titulo: 'Oi', imagem: 'foto.webp' }] }));
  await assert.rejects(gerarPost(arq, { saida: path.join(dir, 'saida') }), /JPEG ou PNG/);
});
