import test from 'node:test';
import assert from 'node:assert/strict';
import { criarMataMata, desfazer, escolher, montarChave, totalDeRodadas, validarEstado } from './logica.js';
import { mulberry32 } from '../embaralhar.js';

const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';
function escolhas(n) {
  return Object.fromEntries(Array.from({ length: n }, (_, i) => [String(1970 + i), `song-${1970 + i}-m${i}`]));
}
const novo = (n, semente = 1) => criarMataMata(escolhas(n), { aleatorio: mulberry32(semente), gerarId: () => UUID });

/** Joga até o fim escolhendo sempre o primeiro (a) e devolve o estado final. */
function jogarAteOFim(estado) {
  let e = estado;
  for (;;) {
    const { confrontoAtual } = montarChave(e);
    if (!confrontoAtual) return e;
    e = escolher(e, confrontoAtual[0].key);
  }
}

test('56 participantes: 55 confrontos em 6 rodadas e uma campeã', () => {
  const inicio = novo(56);
  assert.equal(inicio.order.length, 56);
  assert.equal(new Set(inicio.order.map((p) => p.key)).size, 56);
  const fim = jogarAteOFim(inicio);
  const chave = montarChave(fim);
  assert.equal(fim.choices.length, 55);
  assert.equal(chave.rodadas.length, 6);
  assert.equal(chave.totalRodadas, 6);
  assert.equal(chave.restantes, 1);
  assert.ok(chave.campea);
  assert.equal(chave.confrontoAtual, null);
});

test('57 participantes (1970 a 2026): 56 confrontos em 6 rodadas, com byes', () => {
  const fim = jogarAteOFim(novo(57));
  const chave = montarChave(fim);
  assert.equal(fim.choices.length, 56);
  assert.equal(chave.rodadas.length, 6);
  assert.equal(chave.rodadas[0].confrontos.length, 28);
  assert.ok(chave.rodadas[0].bye);
  assert.ok(chave.campea);
});

test('7 participantes: bye para o último da rodada e 6 confrontos', () => {
  const e = novo(7, 3);
  const primeira = montarChave(e).rodadas[0];
  assert.equal(primeira.confrontos.length, 3);
  assert.equal(primeira.bye.key, e.order[6].key);
  const fim = jogarAteOFim(e);
  assert.equal(fim.choices.length, 6);
  assert.equal(montarChave(fim).totalRodadas, 3);
  assert.equal(totalDeRodadas(7), 3);
});

test('2 participantes: 1 confronto; rodada e restantes no cabeçalho', () => {
  const e = novo(2);
  const c = montarChave(e);
  assert.equal(c.rodadaAtual, 1);
  assert.equal(c.restantes, 2);
  const fim = escolher(e, c.confrontoAtual[1].key);
  assert.equal(montarChave(fim).campea.key, c.confrontoAtual[1].key);
});

test('desfazer volta exatamente um confronto', () => {
  let e = novo(8);
  const primeiro = montarChave(e).confrontoAtual;
  e = escolher(e, primeiro[1].key);
  e = desfazer(e);
  assert.deepEqual(e.choices, []);
  assert.deepEqual(montarChave(e).confrontoAtual, primeiro);
  assert.equal(desfazer(e), e);
});

test('recusa escolha fora do confronto e depois do fim', () => {
  const e = novo(4);
  const [, , outro] = e.order;
  assert.throws(() => escolher(e, outro.key), /não está no confronto/);
  assert.throws(() => escolher(jogarAteOFim(e), e.order[0].key), /já terminou/);
  assert.throws(() => criarMataMata(escolhas(1)), /pelo menos 2/);
});

test('validarEstado aceita o salvo e recusa estados quebrados', () => {
  const e = escolher(novo(5), montarChave(novo(5)).confrontoAtual[0].key);
  assert.deepEqual(validarEstado(JSON.parse(JSON.stringify(e))), e);
  assert.equal(validarEstado(null), null);
  assert.equal(validarEstado({ ...e, id: 'x' }), null);
  assert.equal(validarEstado({ ...e, choices: ['1970:outra'] }), null);
  assert.equal(validarEstado({ ...e, order: e.order.slice(0, 1) }), null);
  assert.equal(validarEstado({ ...e, choices: [e.order[4].key] }), null);
});

test('o embaralhamento depende só do gerador', () => {
  assert.deepEqual(novo(10, 7).order, novo(10, 7).order);
  assert.notDeepEqual(novo(10, 7).order, novo(10, 8).order);
});

test('ninguém recebe bye em duas rodadas seguidas', () => {
  for (const n of [5, 13, 25, 56, 57]) {
    for (let s = 1; s <= 20; s++) {
      const fim = jogarAteOFim(novo(n, s));
      const byes = montarChave(fim).rodadas.map((r) => r.bye?.key ?? null);
      for (let i = 1; i < byes.length; i++) {
        assert.ok(!(byes[i] && byes[i] === byes[i - 1]), `${n} participantes, semente ${s}: bye repetido`);
      }
    }
  }
});
