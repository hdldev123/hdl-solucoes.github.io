// Testes do autocompletar (docs/jogos/rumo-certo/PLANO.md, RC-10 e seção 11.1). A lista pequena é inventada; a tabela real
// serve para os homônimos e para o tempo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buscar, normalizarNome } from './busca.js';
import tabela from './municipios.gerado.js';
import { montarIndice, rotuloDoMunicipio } from './tabela.js';

const item = (nome, pop) => ({ nome, pop, normal: normalizarNome(nome) });
// Nomes inventados, já na ordem da maior população para a menor, como o índice entrega.
const LISTA = [
  item('Vila Alfa do Sul', 130000), item('Porto Beta do Sul', 60000), item('Vale Santa Zeta', 50000), item('Santanópolis', 40000),
  item("Monte d'Ouro Gama", 30000), item('Rio-Ypsilon', 25000), item('Água Delta', 20000), item('Sul Épsilon', 5000), item('Vila Alfa', 4000),
];

test('normalizarNome ignora acento, maiúscula, apóstrofo e hífen', () => {
  assert.equal(normalizarNome('Água  Delta'), 'agua delta');
  assert.equal(normalizarNome('Rio-Ypsilon'), 'rio ypsilon');
  assert.equal(normalizarNome("Monte d'Ouro Gama"), 'monte douro gama');
  assert.equal(normalizarNome('Monte d’Ouro Gama'), 'monte douro gama');
  assert.equal(normalizarNome('  PÃO   luís '), 'pao luis');
  assert.equal(normalizarNome(''), '');
});

test('buscar: sem acento, apóstrofo e hífen', () => {
  assert.deepEqual(buscar(LISTA, 'AGUA d').map((m) => m.nome), ['Água Delta']);
  assert.deepEqual(buscar(LISTA, 'rio-yps').map((m) => m.nome), ['Rio-Ypsilon']);
  assert.deepEqual(buscar(LISTA, 'rio yps').map((m) => m.nome), ['Rio-Ypsilon']);
  assert.deepEqual(buscar(LISTA, "monte d'ou").map((m) => m.nome), ["Monte d'Ouro Gama"]);
  assert.deepEqual(buscar(LISTA, 'monte douro g').map((m) => m.nome), ["Monte d'Ouro Gama"]);
});

test('buscar: nome igual primeiro, depois começo do nome, depois começo de palavra; empate pela população', () => {
  assert.deepEqual(buscar(LISTA, 'santa').map((m) => m.nome), ['Santanópolis', 'Vale Santa Zeta']);
  assert.deepEqual(buscar(LISTA, 'sul').map((m) => m.nome), ['Sul Épsilon', 'Vila Alfa do Sul', 'Porto Beta do Sul']);
  assert.deepEqual(buscar(LISTA, 'delta').map((m) => m.nome), ['Água Delta']);
  // O nome inteiro de um município que é prefixo de outro vem antes dos que só começam com ele.
  assert.deepEqual(buscar(LISTA, 'vila alfa').map((m) => m.nome), ['Vila Alfa', 'Vila Alfa do Sul']);
});

test('buscar: texto vazio ou sem resultado, e no máximo 8 (ou o pedido)', () => {
  assert.deepEqual(buscar(LISTA, ''), []);
  assert.deepEqual(buscar(LISTA, '   '), []);
  assert.deepEqual(buscar(LISTA, 'zzz'), []);
  const muitos = Array.from({ length: 30 }, (_, i) => item(`Vila ${i}`, 1000 - i));
  assert.equal(buscar(muitos, 'vila').length, 8);
  assert.equal(buscar(muitos, 'vila', 3).length, 3);
  assert.equal(buscar(muitos, 'vila')[0].nome, 'Vila 0');
});

test('na tabela real: homônimos trazem a UF no rótulo e a busca dos 5.571 nomes é rápida', () => {
  const indice = montarIndice(tabela);
  assert.equal(indice.lista.length, tabela.codigo.length);
  const porNome = new Map();
  for (const m of indice.lista) porNome.set(m.normal, [...(porNome.get(m.normal) ?? []), m]);
  const repetidos = [...porNome.values()].filter((g) => g.length > 1);
  assert.ok(repetidos.length > 100, 'há muitos nomes repetidos entre UFs');
  const grupo = repetidos[0];
  const achados = buscar(indice.lista, grupo[0].nome, 8).filter((m) => m.normal === grupo[0].normal);
  assert.equal(achados.length, grupo.length);
  assert.equal(new Set(achados.map(rotuloDoMunicipio)).size, grupo.length, 'rótulos diferentes');
  for (const m of achados) assert.match(rotuloDoMunicipio(m), /\([A-Z]{2}\)$/);
  // População: o primeiro da lista tem a maior.
  for (let i = 1; i < indice.lista.length; i++) assert.ok(indice.lista[i - 1].pop >= indice.lista[i].pop);
  // Todo município aparece nas 8 sugestões quando se digita o nome inteiro.
  for (const m of indice.lista) assert.ok(buscar(indice.lista, m.nome, 8).includes(m), 'nome inteiro sempre sugere o município');
  // Tempo: a pior busca (uma letra que casa em palavra de quase tudo) fica longe do orçamento de 5 ms (folga de 4×).
  const inicio = performance.now();
  for (let i = 0; i < 4; i++) for (const q of ['a', 'sao', 'santa', 'zz', 'rio de']) buscar(indice.lista, q, 8);
  assert.ok((performance.now() - inicio) / 20 < 5, 'cada busca leva menos de 5 ms');
});
