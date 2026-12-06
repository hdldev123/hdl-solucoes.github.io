import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITES_S, REGRAS, TEMPO_MAXIMO_MS, TEMPO_MINIMO_MS, conflitos, conteudoValido, diaDaSemana, lerRegioes, solucaoValida } from './regras.js';
import { reproduzirPartida } from '../diario/refazer.js';
import { codigoDaFaixa } from '../diario/comunidade.js';
import { CONTEUDO_TESTE as C, SOLUCAO_TESTE as S } from './conteudo-teste.mjs';

const lerOuNull = (bruta, conteudo = C) => REGRAS.lerJogada(bruta, conteudo);
const aplicar = (coroas, ms, conteudo = C) => REGRAS.aplicar(REGRAS.estadoInicial(conteudo), { coroas, ms }, conteudo);
/** Marcas com coroas nas casas dadas ([linha, coluna]). */
const marcasCom = (...casas) => {
  const m = Array(C.n * C.n).fill('.');
  for (const [r, c] of casas) m[r * C.n + c] = 'c';
  return m.join('');
};

test('dia da semana em UTC ao meio-dia', () => {
  assert.equal(diaDaSemana('2026-12-06'), 0);
  assert.equal(diaDaSemana('2026-12-07'), 1);
  assert.equal(diaDaSemana('2026-12-12'), 6);
});

test('conteúdo válido: n de 7 a 10 e n² letras de A até a n-ésima, todas presentes', () => {
  assert.equal(conteudoValido(C), true);
  assert.equal(conteudoValido({ n: 6, regioes: 'A'.repeat(36) }), false);
  assert.equal(conteudoValido({ n: 11, regioes: 'A'.repeat(121) }), false);
  assert.equal(conteudoValido({ n: 7.5, regioes: 'A' }), false);
  assert.equal(conteudoValido({ n: 7, regioes: C.regioes.slice(1) }), false);
  assert.equal(conteudoValido({ n: 7, regioes: C.regioes.replaceAll('G', 'A') }), false, 'falta uma região');
  assert.equal(conteudoValido({ n: 7, regioes: C.regioes.replaceAll('G', 'H') }), false, 'letra além da n-ésima');
  assert.equal(conteudoValido({ n: 7, regioes: C.regioes.replaceAll('G', 'g') }), false);
  assert.equal(conteudoValido(null), false);
  assert.equal(conteudoValido('x'), false);
  assert.equal(lerRegioes(C).length, 49);
  assert.equal(Math.max(...lerRegioes(C)), 6);
});

test('solução válida aceita; recusa coluna repetida, coroas encostadas, mesma região, lista curta ou longa e coluna fora', () => {
  assert.equal(solucaoValida(C, S), true);
  const troca = (i, v) => S.map((c, r) => (r === i ? v : c));
  assert.equal(solucaoValida(C, troca(1, S[0])), false, 'coluna repetida');
  assert.equal(solucaoValida(C, [0, 2, 4, 6, 1, 3, 5].map((c, r) => (r === 1 ? 1 : c))), false);
  assert.equal(solucaoValida(C, S.slice(0, 6)), false);
  assert.equal(solucaoValida(C, [...S, 0]), false);
  assert.equal(solucaoValida(C, troca(0, 7)), false);
  assert.equal(solucaoValida(C, troca(0, -1)), false);
  assert.equal(solucaoValida(C, troca(0, 1.5)), false);
  // Encostada na diagonal: colunas distintas, mas a 1 de distância em linhas seguidas.
  assert.equal(solucaoValida(C, [0, 1, 3, 5, 2, 4, 6]), false);
  // Duas na mesma região: permutação sem encostar, mas com duas coroas na região A.
  assert.equal(solucaoValida(C, [1, 3, 5, 0, 2, 4, 6]), false);
});

test('lerJogada: aceita só { coroas, ms } bem formado', () => {
  assert.deepEqual(lerOuNull({ coroas: [...S], ms: 5000 }), { coroas: [...S], ms: 5000 });
  assert.deepEqual(lerOuNull({ coroas: [...S], ms: 0 }), { coroas: [...S], ms: 0 });
  assert.deepEqual(lerOuNull({ coroas: [...S], ms: TEMPO_MAXIMO_MS }), { coroas: [...S], ms: TEMPO_MAXIMO_MS });
  for (const ruim of [
    null, undefined, 'x', 5, [], { coroas: [...S] }, { ms: 5000 },
    { coroas: S.slice(1), ms: 5000 }, { coroas: [...S, 0], ms: 5000 },
    { coroas: S.map((c, r) => (r === 0 ? 7 : c)), ms: 5000 }, { coroas: S.map((c, r) => (r === 0 ? -1 : c)), ms: 5000 },
    { coroas: S.map((c, r) => (r === 0 ? 1.5 : c)), ms: 5000 }, { coroas: S.map((c, r) => (r === 0 ? '5' : c)), ms: 5000 },
    { coroas: [...S], ms: 5000.5 }, { coroas: [...S], ms: -1 }, { coroas: [...S], ms: TEMPO_MAXIMO_MS + 1 },
    { coroas: [...S], ms: '5000' }, { coroas: [...S], ms: NaN }, { coroas: [...S], ms: Infinity },
  ]) assert.equal(lerOuNull(ruim), null, JSON.stringify(ruim));
  assert.equal(lerOuNull({ coroas: [...S], ms: 5000 }, { n: 7, regioes: 'x' }), null, 'conteúdo inválido');
});

test('aplicar: válida dá a faixa; posição inválida dá "invalida"; tempo curto dá "tempo"', () => {
  const ok = aplicar(S, 90000);
  assert.deepEqual(ok, { ok: true, estado: { coroas: [...S], ms: 90000 }, fim: { codigo: '4', valor: 90 }, ultimaAcao: 'resolveu' });
  assert.deepEqual(aplicar([0, 1, 2, 3, 4, 5, 6], 90000), { ok: false, codigo: 'invalida' });
  assert.deepEqual(aplicar([1, 3, 5, 0, 2, 4, 6], 90000), { ok: false, codigo: 'invalida' });
  assert.deepEqual(aplicar(S, TEMPO_MINIMO_MS[7] - 1), { ok: false, codigo: 'tempo' });
  assert.equal(aplicar(S, TEMPO_MINIMO_MS[7]).ok, true);
  assert.deepEqual(aplicar([0, 1, 2, 3, 4, 5, 6], 1), { ok: false, codigo: 'invalida' }, 'a posição vem antes do tempo');
});

test('tempo mínimo é n − 4 segundos e o máximo é 24 h', () => {
  assert.deepEqual({ ...TEMPO_MINIMO_MS }, { 7: 3000, 8: 4000, 9: 5000, 10: 6000 });
  assert.equal(TEMPO_MAXIMO_MS, 86400000);
});

test('fim.codigo é a faixa do tempo, com as bordas de cada lado (15 s, 16 s, 3600 s, 3601 s)', () => {
  const codigo = (ms) => aplicar(S, ms).fim.codigo;
  assert.equal(codigo(15000), codigoDaFaixa(LIMITES_S, 15));
  assert.equal(codigo(15000), '0');
  assert.equal(codigo(15999), '0', 'o segundo é cortado, não arredondado');
  assert.equal(codigo(16000), '1');
  assert.equal(codigo(3600000), '15');
  assert.equal(codigo(3601000), '16');
  assert.equal(codigo(TEMPO_MAXIMO_MS), '16');
  assert.equal(LIMITES_S.length, 16);
  assert.equal(aplicar(S, 3600999).fim.valor, 3600);
});

test('a partida refeita no servidor: uma jogada legal fecha; recusa jogada demais ou depois do fim', () => {
  const j = { coroas: [...S], ms: 120000 };
  assert.deepEqual(reproduzirPartida(REGRAS, C, [j])?.fim, { codigo: '5', valor: 120 });
  assert.equal(reproduzirPartida(REGRAS, C, [j, j]), null);
  assert.equal(reproduzirPartida(REGRAS, C, [{ ...j, ms: 1000 }]), null);
  assert.equal(REGRAS.maxJogadas, 1);
  assert.equal(REGRAS.versao, 1);
  assert.deepEqual(reproduzirPartida(REGRAS, C, [])?.fim, null);
});

test('as regras não alteram o estado nem o conteúdo recebidos', () => {
  const estado = REGRAS.estadoInicial(C);
  const copia = JSON.stringify([estado, C]);
  REGRAS.aplicar(estado, { coroas: [...S], ms: 90000 }, C);
  assert.equal(JSON.stringify([estado, C]), copia);
  assert.ok(Object.isFrozen(REGRAS));
});

test('conflitos: acusa linha, coluna, região e coroas encostadas', () => {
  assert.deepEqual(conflitos(C, marcasCom()).motivos, []);
  assert.deepEqual(conflitos(C, marcasCom([0, 5], [1, 3], [2, 6])).motivos, []);

  const linha = conflitos(C, marcasCom([3, 0], [3, 4]));
  assert.deepEqual(linha.motivos.filter((m) => m.tipo === 'linha'), [{ tipo: 'linha', indice: 3, casas: [21, 25] }]);
  assert.deepEqual(linha.casas, [21, 25]);

  const coluna = conflitos(C, marcasCom([0, 5], [5, 5]));
  assert.deepEqual(coluna.motivos.map((m) => [m.tipo, m.indice]), [['coluna', 5]]);

  // (0,0) e (3,3) estão na região A (0) e longe uma da outra.
  const regiao = conflitos(C, marcasCom([0, 0], [3, 4]));
  assert.deepEqual(regiao.motivos.map((m) => [m.tipo, m.indice]), [['regiao', 0]]);

  // Diagonal: (1,4) e (2,5) estão em regiões e colunas diferentes, mas encostadas.
  const diagonal = conflitos(C, marcasCom([1, 4], [2, 5]));
  assert.deepEqual(diagonal.motivos, [{ tipo: 'encostadas', indice: 1, casas: [11, 19] }]);

  const juntas = conflitos(C, marcasCom([3, 0], [3, 4], [4, 1]));
  assert.deepEqual(juntas.casas, [21, 25, 29]);
  assert.ok(juntas.motivos.some((m) => m.tipo === 'linha') && juntas.motivos.some((m) => m.tipo === 'encostadas'));
});

test('conflitos ignora X e casas vazias', () => {
  const marcas = marcasCom([0, 5]).split('');
  for (const i of [1, 2, 3, 8, 9, 10, 11, 12]) marcas[i] = 'x';
  assert.deepEqual(conflitos(C, marcas.join('')), { casas: [], motivos: [] });
});

test('um tabuleiro com n coroas e nenhum conflito é a solução', () => {
  assert.deepEqual(conflitos(C, marcasCom(...S.map((c, r) => [r, c]))).motivos, []);
});
