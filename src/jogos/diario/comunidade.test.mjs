import test from 'node:test';
import assert from 'node:assert/strict';
import { codigoDaFaixa, codigoNaComunidade, formatarPercentual, intervaloVisivel, percentilNasFaixas, percentilParaMostrar, percentualDe, rotuloPadraoDaFaixa, somarProprioResultado } from './comunidade.js';

const limites = [10, 20, 30];

test('codigoDaFaixa devolve o índice em texto; a última faixa é aberta', () => {
  assert.equal(codigoDaFaixa(limites, 0), '0');
  assert.equal(codigoDaFaixa(limites, 10), '0');
  assert.equal(codigoDaFaixa(limites, 10.5), '1');
  assert.equal(codigoDaFaixa(limites, 30), '2');
  assert.equal(codigoDaFaixa(limites, 31), '3');
  assert.equal(codigoDaFaixa(limites, 99999), '3');
});

const faixas = (pessoas, melhorMenor = true) => ({
  tipo: 'faixas', total: pessoas.reduce((a, b) => a + b, 0), limites, melhorMenor, pessoas,
});

test('percentil interpola dentro da faixa (menor é melhor)', () => {
  // 10 pessoas em cada faixa; valor 15 está no meio da faixa 1: piores = 5 + 10 + 10 = 25 de 40.
  assert.equal(percentilNasFaixas(faixas([10, 10, 10, 10]), 15), 63);
  // Valor no limite superior da faixa 1: ninguém da faixa fica pior; piores = 20 de 40.
  assert.equal(percentilNasFaixas(faixas([10, 10, 10, 10]), 20), 50);
});

test('percentil quando maior é melhor', () => {
  // Valor 15 (meio da faixa 1): piores = 10 (faixa 0) + 5 = 15 de 40.
  assert.equal(percentilNasFaixas(faixas([10, 10, 10, 10], false), 15), 38);
});

test('percentil é null com menos de 2 pessoas ou dados incoerentes', () => {
  assert.equal(percentilNasFaixas(faixas([0, 1, 0, 0]), 15), null);
  assert.equal(percentilNasFaixas(faixas([0, 0, 0, 0]), 15), null);
  assert.equal(percentilNasFaixas({ ...faixas([1, 1, 1, 1]), pessoas: [1, 1] }, 15), null);
  assert.equal(percentilNasFaixas(faixas([1, 1, 1, 1]), Number.NaN), null);
});

test('percentil na faixa aberta usa o meio dela', () => {
  assert.equal(percentilNasFaixas(faixas([0, 0, 0, 4]), 100), 50);
});

const resposta = (atualizadoEm, comunidade) => ({ jogo: 'x', dia: '2026-12-10', atualizadoEm, comunidade });
const cats = { tipo: 'categorias', total: 3, codigos: ['1', '2', 'x'], pessoas: [1, 2, 0] };

test('soma o próprio resultado só quando a resposta é anterior ao envio', () => {
  const antes = resposta('2026-12-10T12:00:00.000Z', cats);
  const somada = somarProprioResultado(antes, '2', Date.parse('2026-12-10T12:03:00.000Z'));
  assert.deepEqual(somada.comunidade.pessoas, [1, 3, 0]);
  assert.equal(somada.comunidade.total, 4);
  assert.deepEqual(cats.pessoas, [1, 2, 0], 'não muda o original');
  // Resposta gerada depois (ou no mesmo instante) do envio: o servidor já contou.
  assert.equal(somarProprioResultado(antes, '2', Date.parse('2026-12-10T11:59:00.000Z')), antes);
  assert.equal(somarProprioResultado(antes, '2', Date.parse('2026-12-10T12:00:00.000Z')), antes);
});

test('soma em faixas pelo índice e ignora código desconhecido ou datas inválidas', () => {
  const f = resposta('2026-12-10T12:00:00.000Z', faixas([1, 1, 0, 0]));
  assert.deepEqual(somarProprioResultado(f, '2', Date.parse('2026-12-10T13:00:00.000Z')).comunidade.pessoas, [1, 1, 1, 0]);
  assert.equal(somarProprioResultado(f, '9', Date.parse('2026-12-10T13:00:00.000Z')), f);
  assert.equal(somarProprioResultado(cats && resposta('2026-12-10T12:00:00.000Z', cats), 'z', Date.parse('2026-12-10T13:00:00.000Z')).comunidade.total, 3);
  assert.equal(somarProprioResultado(resposta('lixo', cats), '1', Date.now()).comunidade.total, 3);
  assert.equal(somarProprioResultado(f, '1', Number.NaN), f);
});

test('formatação de porcentagem e rótulos de faixa', () => {
  assert.equal(percentualDe(1, 3), 33.3);
  assert.equal(percentualDe(0, 0), 0);
  assert.equal(formatarPercentual(12.5), '12,5%');
  assert.equal(formatarPercentual(50), '50%');
  assert.deepEqual([0, 1, 3].map((i) => rotuloPadraoDaFaixa(limites, i)), ['até 10', 'mais de 10 até 20', 'mais de 30']);
});

test('codigoNaComunidade: faixa pelo valor; categoria pelo código do fim', () => {
  const faixas = { tipo: 'faixas', total: 4, limites, melhorMenor: true, pessoas: [1, 1, 1, 1] };
  assert.equal(codigoNaComunidade(faixas, { codigo: 'qualquer', valor: 15 }), '1');
  assert.equal(codigoNaComunidade(faixas, { codigo: 'qualquer', valor: 99 }), '3');
  assert.equal(codigoNaComunidade(faixas, { codigo: '2' }), '2');
  const categorias = { tipo: 'categorias', total: 2, codigos: ['1', 'x'], pessoas: [1, 1] };
  assert.equal(codigoNaComunidade(categorias, { codigo: 'x', valor: 3 }), 'x');
});

test('intervaloVisivel corta as pontas vazias e mantém as do meio', () => {
  assert.deepEqual(intervaloVisivel([0, 0, 3, 0, 5, 0, 0], null), [2, 4]);
  assert.deepEqual(intervaloVisivel([1, 2, 3], null), [0, 2]);
});

test('intervaloVisivel mantém a faixa da própria pessoa, mesmo vazia', () => {
  assert.deepEqual(intervaloVisivel([0, 0, 3, 0, 5, 0, 0], 6), [2, 6]);
  assert.deepEqual(intervaloVisivel([0, 0, 3, 0, 5, 0, 0], 0), [0, 4]);
  assert.deepEqual(intervaloVisivel([0, 0, 3, 0, 5, 0, 0], 3), [2, 4]);
  assert.deepEqual(intervaloVisivel([0, 0, 0, 0], 2), [2, 2]);
});

test('intervaloVisivel sem ninguém e sem fatia própria mostra tudo', () => {
  assert.deepEqual(intervaloVisivel([0, 0, 0], null), [0, 2]);
});

test('percentilParaMostrar só aparece para quem venceu, em faixas e com valor', () => {
  const c = faixas([10, 10, 10, 10]);
  assert.equal(percentilParaMostrar(c, { valor: 15 }, true), 63);
  assert.equal(percentilParaMostrar(c, { valor: 15 }, false), null);
  assert.equal(percentilParaMostrar(c, {}, true), null);
  assert.equal(percentilParaMostrar({ tipo: 'categorias', total: 5, codigos: ['a'], pessoas: [5] }, { valor: 1 }, true), null);
});
