import test from 'node:test';
import assert from 'node:assert/strict';
import { arquivoPng, compartilharImagem, copiarTexto, podeCompartilharArquivo } from './compartilhar.js';
import { comAlfa, quebrarLinhas, sorteador, tamanhoQueCabe } from './cartaz.js';
import { enderecoCurto, linkCompleto } from './textos.js';

const arquivo = arquivoPng(new Blob(['x'], { type: 'image/png' }), 'teste.png');

test('arquivoPng cria um File PNG com o nome pedido', () => {
  assert.equal(arquivo.name, 'teste.png');
  assert.equal(arquivo.type, 'image/png');
});

test('podeCompartilharArquivo depende de share e canShare', () => {
  assert.equal(podeCompartilharArquivo(arquivo, {}), false);
  assert.equal(podeCompartilharArquivo(null, { share: async () => {}, canShare: () => true }), false);
  assert.equal(podeCompartilharArquivo(arquivo, { share: async () => {}, canShare: () => false }), false);
  assert.equal(podeCompartilharArquivo(arquivo, { share: async () => {}, canShare: () => true }), true);
  assert.equal(podeCompartilharArquivo(arquivo, { share: async () => {}, canShare: () => { throw new Error('x'); } }), false);
});

test('compartilharImagem envia arquivo, legenda e título', async () => {
  /** @type {unknown[]} */
  const enviados = [];
  const nav = { canShare: () => true, share: async (/** @type {unknown} */ d) => { enviados.push(d); } };
  assert.equal(await compartilharImagem({ arquivo, texto: 'oi', titulo: 'Jogo' }, nav), 'compartilhado');
  assert.deepEqual(enviados, [{ files: [arquivo], text: 'oi', title: 'Jogo' }]);
});

test('compartilharImagem tenta só o arquivo quando arquivo + texto é recusado', async () => {
  /** @type {any[]} */
  const enviados = [];
  const nav = {
    canShare: () => true,
    share: async (/** @type {any} */ d) => {
      enviados.push(d);
      if (d.text) throw Object.assign(new Error('não'), { name: 'NotAllowedError' });
    },
  };
  assert.equal(await compartilharImagem({ arquivo, texto: 'oi' }, nav), 'compartilhado');
  assert.equal(enviados.length, 2);
  assert.deepEqual(enviados[1], { files: [arquivo] });
});

test('compartilharImagem: cancelado, falha e sem suporte', async () => {
  const abort = Object.assign(new Error('x'), { name: 'AbortError' });
  assert.equal(await compartilharImagem({ arquivo, texto: 'oi' }, { canShare: () => true, share: async () => { throw abort; } }), 'cancelado');
  assert.equal(await compartilharImagem({ arquivo }, { canShare: () => true, share: async () => { throw new Error('x'); } }), 'falhou');
  assert.equal(await compartilharImagem({ arquivo }, {}), 'falhou');
});

test('copiarTexto', async () => {
  let copiado = '';
  assert.equal(await copiarTexto('oi', { clipboard: { writeText: async (t) => { copiado = t; } } }), 'copiado');
  assert.equal(copiado, 'oi');
  assert.equal(await copiarTexto('oi', {}), 'falhou');
  assert.equal(await copiarTexto('oi', { clipboard: { writeText: async () => { throw new Error('negado'); } } }), 'falhou');
});

test('endereços do jogo', () => {
  assert.equal(enderecoCurto('/jogos/primeiro-acorde/'), 'hdlsolucoes.dev.br/jogos/primeiro-acorde');
  assert.equal(linkCompleto('/jogos/primeiro-acorde/'), 'https://www.hdlsolucoes.dev.br/jogos/primeiro-acorde/');
});

test('comAlfa converte hex e deixa o resto como está', () => {
  assert.equal(comAlfa('#4ADE80', 0.5), 'rgba(74, 222, 128, 0.5)');
  assert.equal(comAlfa('red', 0.5), 'red');
});

// Medida falsa: 10 px por caractere.
const medir = (/** @type {string} */ t) => t.length * 10;

test('quebrarLinhas quebra por palavra e corta com reticências', () => {
  assert.deepEqual(quebrarLinhas(medir, 'um dois tres', 100, 2), ['um dois', 'tres']);
  assert.deepEqual(quebrarLinhas(medir, 'aaaa bbbb cccc dddd', 90, 1), ['aaaa bbb…']);
  assert.deepEqual(quebrarLinhas(medir, 'palavragrandedemais', 60, 2), ['palav…']);
  assert.deepEqual(quebrarLinhas(medir, '  ', 60, 2), []);
});

test('tamanhoQueCabe escolhe o maior tamanho que cabe', () => {
  const porTamanho = (/** @type {string} */ t, /** @type {number} */ s) => t.length * s * 0.5;
  assert.equal(tamanhoQueCabe(porTamanho, 'abcd', 200, 46, 30), 46);
  assert.equal(tamanhoQueCabe(porTamanho, 'abcdefghij', 200, 46, 30), 40);
  assert.equal(tamanhoQueCabe(porTamanho, 'abcdefghijklmnopqrst', 200, 46, 30), 30);
});

test('sorteador é determinístico e fica em [0, 1)', () => {
  const a = sorteador(42);
  const b = sorteador(42);
  for (let i = 0; i < 50; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});
