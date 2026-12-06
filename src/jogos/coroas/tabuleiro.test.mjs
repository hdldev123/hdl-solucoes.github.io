import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_DESFAZER, alternar, bordasDaCasa, caminhoEntre, contarCoroas, definirMarca, desfazer, empilhar, marcarXNoCaminho, marcasDaPosicao,
  criarPonteiro, marcasValidas, marcasVazias, posicaoResolvida, proximaMarca, restaurarSalvo,
} from './tabuleiro.js';
import { TEMPO_MAXIMO_MS } from './regras.js';
import { CONTEUDO_TESTE as C, SOLUCAO_TESTE as S } from './conteudo-teste.mjs';

test('o toque roda vazio → X → coroa → vazio', () => {
  let m = marcasVazias(7);
  assert.equal(m, '.'.repeat(49));
  m = alternar(m, 10);
  assert.equal(m[10], 'x');
  m = alternar(m, 10);
  assert.equal(m[10], 'c');
  m = alternar(m, 10);
  assert.equal(m, marcasVazias(7));
  assert.equal(proximaMarca('.'), 'x');
  assert.equal(proximaMarca('x'), 'c');
  assert.equal(proximaMarca('c'), '.');
});

test('o arrasto marca X nas casas vazias do caminho e não mexe em coroa nem em X', () => {
  let m = definirMarca(marcasVazias(7), 2, 'c');
  m = definirMarca(m, 3, 'x');
  const r = marcarXNoCaminho(m, [0, 1, 2, 3, 4]);
  assert.equal(r.slice(0, 5), 'xxcxx');
  assert.equal(marcarXNoCaminho(m, []), m);
});

test('caminhoEntre liga duas casas sem pular nenhuma, inclusive na diagonal', () => {
  assert.deepEqual(caminhoEntre(7, 0, 3), [0, 1, 2, 3]);
  assert.deepEqual(caminhoEntre(7, 3, 0), [3, 2, 1, 0]);
  assert.deepEqual(caminhoEntre(7, 0, 14), [0, 7, 14]);
  assert.deepEqual(caminhoEntre(7, 0, 16), [0, 8, 16]);
  assert.deepEqual(caminhoEntre(7, 5, 5), [5]);
  const longo = caminhoEntre(10, 3, 87);
  assert.equal(longo[0], 3);
  assert.equal(longo.at(-1), 87);
  for (let k = 1; k < longo.length; k++) {
    const dr = Math.abs(Math.floor(longo[k] / 10) - Math.floor(longo[k - 1] / 10));
    const dc = Math.abs((longo[k] % 10) - (longo[k - 1] % 10));
    assert.ok(dr <= 1 && dc <= 1 && dr + dc > 0, 'cada passo anda uma casa');
  }
});

test('desfazer volta uma jogada por vez e guarda no máximo 200', () => {
  let marcas = marcasVazias(7);
  let historico = [];
  historico = empilhar(historico, marcas);
  marcas = alternar(marcas, 0);
  historico = empilhar(historico, marcas);
  marcas = alternar(marcas, 0);
  let r = desfazer(historico, marcas);
  assert.equal(r.marcas[0], 'x');
  r = desfazer(r.historico, r.marcas);
  assert.equal(r.marcas, marcasVazias(7));
  r = desfazer(r.historico, r.marcas);
  assert.deepEqual(r, { marcas: marcasVazias(7), historico: [] }, 'sem histórico, nada muda');

  let h = [];
  for (let i = 0; i < MAX_DESFAZER + 50; i++) h = empilhar(h, `${i}`.padStart(49, '.'));
  assert.equal(h.length, MAX_DESFAZER);
  assert.deepEqual(empilhar(['a'], 'a'), ['a'], 'não repete o mesmo estado');
});

test('posicaoResolvida só devolve a posição com n coroas e nenhum conflito', () => {
  const cheio = marcasDaPosicao(7, S);
  assert.deepEqual(posicaoResolvida(C, cheio), [...S]);
  assert.equal(contarCoroas(cheio), 7);
  assert.equal(posicaoResolvida(C, cheio.replace('c', '.')), null, 'falta uma');
  assert.equal(posicaoResolvida(C, marcasDaPosicao(7, [0, 2, 4, 6, 1, 3, 5])), null, 'sete coroas, com conflito');
  assert.equal(posicaoResolvida(C, marcasVazias(7)), null);
  assert.deepEqual(posicaoResolvida(C, cheio.replace(/\./g, 'x')), [...S], 'os X não atrapalham');
});

test('bordas grossas: onde a região muda e nos limites do tabuleiro', () => {
  // (0,0) é da região A; (0,5) é a B (uma casa só) e está ao lado da C.
  assert.deepEqual(bordasDaCasa(C, 0), { cima: true, esquerda: true, baixo: false, direita: false });
  assert.deepEqual(bordasDaCasa(C, 5), { cima: true, esquerda: true, baixo: true, direita: true });
  assert.deepEqual(bordasDaCasa(C, 6), { cima: true, esquerda: true, baixo: false, direita: true });
  assert.deepEqual(bordasDaCasa(C, 48), { cima: false, esquerda: true, baixo: true, direita: true });
});

test('restaurarSalvo: só vale o do mesmo dia e tamanho; senão recomeça', () => {
  const marcas = marcasDaPosicao(7, S);
  assert.deepEqual(restaurarSalvo({ dia: '2026-12-05', marcas, ms: 12345, comecou: true }, '2026-12-05', 7), { marcas, ms: 12345, comecou: true });
  const vazio = { marcas: marcasVazias(7), ms: 0, comecou: false };
  assert.deepEqual(restaurarSalvo(null, '2026-12-05', 7), vazio);
  assert.deepEqual(restaurarSalvo('x', '2026-12-05', 7), vazio);
  assert.deepEqual(restaurarSalvo({ dia: '2026-12-04', marcas, ms: 1, comecou: true }, '2026-12-05', 7), vazio);
  assert.deepEqual(restaurarSalvo({ dia: '2026-12-05', marcas, ms: 1, comecou: true }, '2026-12-05', 8), { marcas: marcasVazias(8), ms: 0, comecou: false });
  assert.deepEqual(restaurarSalvo({ dia: '2026-12-05', marcas: marcas.replace('c', 'z'), ms: 1, comecou: true }, '2026-12-05', 7), vazio);
  assert.deepEqual(restaurarSalvo({ dia: '2026-12-05', marcas, ms: 1, comecou: false }, '2026-12-05', 7), vazio);
  assert.equal(restaurarSalvo({ dia: '2026-12-05', marcas, ms: -5, comecou: true }, '2026-12-05', 7).ms, 0);
  assert.equal(restaurarSalvo({ dia: '2026-12-05', marcas, ms: 'x', comecou: true }, '2026-12-05', 7).ms, 0);
  assert.equal(restaurarSalvo({ dia: '2026-12-05', marcas, ms: 1e12, comecou: true }, '2026-12-05', 7).ms, TEMPO_MAXIMO_MS);
  assert.equal(marcasValidas(marcas, 7), true);
  assert.equal(marcasValidas(marcas, 8), false);
});

/** Aplica o que o controlador devolve, como a tela faz. */
function jogo(n = 7) {
  const p = criarPonteiro(n);
  const j = { p, marcas: marcasVazias(n) };
  j.apertar = (i) => p.apertar(i, j.marcas);
  j.mover = (i) => { const r = p.mover(i, j.marcas); if (r) j.marcas = r.marcas; return r; };
  j.clicar = (i) => { const r = p.clicar(i, j.marcas); if (r !== null) j.marcas = r; };
  return j;
}

test('toque no celular: pointerdown, pointerup e o clique gerado depois rodam o ciclo uma vez só', () => {
  const j = jogo();
  j.apertar(10); j.p.soltar(); j.clicar(10);
  assert.equal(j.marcas[10], 'x');
  j.apertar(10); j.p.soltar(); j.clicar(10);
  assert.equal(j.marcas[10], 'c');
});

test('pointercancel só limpa o arrasto, sem rodar o ciclo', () => {
  const j = jogo();
  j.apertar(10); j.p.cancelar();
  assert.equal(j.marcas, marcasVazias(7));
  assert.equal(j.mover(11), null, 'sem arrasto ativo, mover não faz nada');
});

test('arrasto marca X, e o clique que vem depois é ignorado uma vez', () => {
  const j = jogo();
  j.apertar(7); j.mover(9); j.mover(10); j.p.soltar();
  assert.equal(j.marcas.slice(7, 11), 'xxxx');
  j.clicar(10);
  assert.equal(j.marcas[10], 'x', 'clique do fim do arrasto ignorado');
  j.clicar(10);
  assert.equal(j.marcas[10], 'c', 'o seguinte roda o ciclo');
});

test('arrasto que termina fora da grade não trava o teclado', () => {
  const j = jogo();
  j.apertar(7); j.mover(8); j.p.soltar();
  j.p.reiniciar(); // a tecla reinicia
  j.clicar(20);
  assert.equal(j.marcas[20], 'x');
  // E um novo toque também zera a marca.
  const k = jogo();
  k.apertar(7); k.mover(8); k.p.soltar();
  k.apertar(20); k.p.soltar(); k.clicar(20);
  assert.equal(k.marcas[20], 'x');
});

test('arrasto que começa numa casa marcada ou não muda nada deixa o clique valer', () => {
  const j = jogo();
  j.marcas = definirMarca(j.marcas, 7, 'c');
  j.apertar(7); assert.equal(j.mover(8), null); j.p.soltar(); j.clicar(7);
  assert.equal(j.marcas[7], '.', 'o ciclo da coroa volta a vazio');
});
