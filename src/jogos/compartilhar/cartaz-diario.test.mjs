// Peças puras das imagens 9:16 dos jogos diários (comunidade, colunas de números, plural). O desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MINIMO_COMUNIDADE, colunasDeNumeros, comunidadeDaImagem, plural } from './cartaz-diario.js';

const categorias = (codigos, pessoas) => ({ tipo: 'categorias', total: pessoas.reduce((a, b) => a + b, 0), codigos, pessoas });
const faixas = (pessoas) => ({ tipo: 'faixas', total: pessoas.reduce((a, b) => a + b, 0), limites: [10, 20, 30], melhorMenor: true, pessoas });
const ROT_V = { vitorias: 'acertaram hoje' };
const ROT_P = { percentil: 'foram mais lentos' };

test('o mínimo para mostrar a comunidade é 10 jogadas', () => {
  assert.equal(MINIMO_COMUNIDADE, 10);
});

test('comunidadeDaImagem: sem comunidade ou com menos de 10 jogadas não mostra número', () => {
  assert.equal(comunidadeDaImagem(null, null, ROT_V), null);
  assert.equal(comunidadeDaImagem(undefined, 50, ROT_P), null);
  assert.equal(comunidadeDaImagem(categorias(['1', 'x'], [5, 4]), null, ROT_V), null);
  assert.equal(comunidadeDaImagem(faixas([3, 3, 2, 1]), 80, ROT_P), null);
  assert.notEqual(comunidadeDaImagem(categorias(['1', 'x'], [5, 5]), null, ROT_V), null);
});

test('comunidadeDaImagem em categorias: soma tudo que não é "x" sobre o total, arredondado', () => {
  assert.deepEqual(comunidadeDaImagem(categorias(['1', '2', 'x'], [20, 30, 50]), null, ROT_V), { valor: '50%', rotulo: 'acertaram hoje' });
  // 2 de 3 = 66,67% -> 67%
  assert.deepEqual(comunidadeDaImagem(categorias(['0', '1', 'x'], [4, 4, 4]), null, ROT_V), { valor: '67%', rotulo: 'acertaram hoje' });
  assert.deepEqual(comunidadeDaImagem(categorias(['1', 'x'], [0, 10]), null, ROT_V), { valor: '0%', rotulo: 'acertaram hoje' });
  assert.deepEqual(comunidadeDaImagem(categorias(['1', 'x'], [10, 0]), null, ROT_V), { valor: '100%', rotulo: 'acertaram hoje' });
});

test('comunidadeDaImagem em categorias: sem rótulo de vitórias ou com tamanhos diferentes, não mostra', () => {
  assert.equal(comunidadeDaImagem(categorias(['1', 'x'], [5, 5]), null, {}), null);
  assert.equal(comunidadeDaImagem(categorias(['1', 'x'], [5, 5]), null, ROT_P), null);
  assert.equal(comunidadeDaImagem({ tipo: 'categorias', total: 12, codigos: ['1', '2', 'x'], pessoas: [6, 6] }, null, ROT_V), null);
});

test('comunidadeDaImagem em faixas: usa o percentil recebido, só acima de 0', () => {
  const c = faixas([5, 5, 5, 5]);
  assert.deepEqual(comunidadeDaImagem(c, 62.4, ROT_P), { valor: '62%', rotulo: 'foram mais lentos' });
  assert.deepEqual(comunidadeDaImagem(c, 62.5, ROT_P), { valor: '63%', rotulo: 'foram mais lentos' });
  assert.equal(comunidadeDaImagem(c, 0, ROT_P), null);
  assert.equal(comunidadeDaImagem(c, null, ROT_P), null);
  assert.equal(comunidadeDaImagem(c, -5, ROT_P), null);
});

test('comunidadeDaImagem em faixas: sem rótulo de percentil não mostra, e o limite é 100%', () => {
  const c = faixas([5, 5, 5, 5]);
  assert.equal(comunidadeDaImagem(c, 50, {}), null);
  assert.equal(comunidadeDaImagem(c, 50, ROT_V), null);
  assert.deepEqual(comunidadeDaImagem(c, 140, ROT_P), { valor: '100%', rotulo: 'foram mais lentos' });
});

test('colunasDeNumeros: comunidade primeiro, em destaque, e depois a sequência', () => {
  const colunas = colunasDeNumeros({ valor: '62%', rotulo: 'acertaram hoje' }, { atual: 3, melhor: 7 });
  assert.deepEqual(colunas, [
    { valor: '62%', rotulo: 'acertaram hoje', destaque: true },
    { valor: '3', rotulo: 'dias seguidos' },
    { valor: '7', rotulo: 'melhor sequência' },
  ]);
});

test('colunasDeNumeros: "dia seguido" no singular e "dias seguidos" no plural', () => {
  assert.equal(colunasDeNumeros(null, { atual: 1, melhor: 4 })[0].rotulo, 'dia seguido');
  assert.equal(colunasDeNumeros(null, { atual: 2, melhor: 4 })[0].rotulo, 'dias seguidos');
  assert.equal(colunasDeNumeros(null, { atual: 0, melhor: 4 })[0].rotulo, 'dias seguidos');
});

test('colunasDeNumeros: sequência só aparece com atual ou melhor maior que 0', () => {
  assert.deepEqual(colunasDeNumeros(null, { atual: 0, melhor: 0 }), []);
  assert.deepEqual(colunasDeNumeros(null, null), []);
  assert.deepEqual(colunasDeNumeros(null, undefined), []);
  assert.equal(colunasDeNumeros(null, { atual: 0, melhor: 2 }).length, 2);
  assert.deepEqual(colunasDeNumeros({ valor: '10%', rotulo: 'x' }, null), [{ valor: '10%', rotulo: 'x', destaque: true }]);
});

test('plural: singular só para 1', () => {
  assert.equal(plural(1, 'palpite', 'palpites'), '1 palpite');
  assert.equal(plural(0, 'palpite', 'palpites'), '0 palpites');
  assert.equal(plural(2, 'palpite', 'palpites'), '2 palpites');
});
