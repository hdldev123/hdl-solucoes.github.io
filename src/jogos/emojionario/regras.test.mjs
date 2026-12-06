import test from 'node:test';
import assert from 'node:assert/strict';
import { REGRAS, CATEGORIAS, ROTULO_CATEGORIA } from './regras.js';
import { ordemDasOpcoes } from './ordem.js';
import { linhasCompartilhar } from './compartilhar.js';
import { refazerPartida, reproduzirPartida } from '../diario/refazer.js';

const conteudoCom = (certa) => ({ certa, opcoes: ['a', 'b', 'c', 'd'] });

/** Todas as sequências de opções distintas, de comprimento 1 a 3, que terminam no acerto ou no 3º erro. */
function partidasLegais(certa) {
  const saida = [];
  const andar = (jogadas, errou) => {
    for (let i = 0; i < 4; i++) {
      if (jogadas.includes(i)) continue;
      const novas = [...jogadas, i];
      if (i === certa) saida.push({ jogadas: novas, codigo: String(novas.length) });
      else if (errou + 1 === 3) saida.push({ jogadas: novas, codigo: 'x' });
      else andar(novas, errou + 1);
    }
  };
  andar([], 0);
  return saida;
}

test('toda partida legal, para cada opção certa, é aceita com o código esperado', () => {
  for (let certa = 0; certa < 4; certa++) {
    const lista = partidasLegais(certa);
    assert.ok(lista.length > 0);
    for (const { jogadas, codigo } of lista) {
      const fim = refazerPartida(REGRAS, conteudoCom(certa), jogadas.map((opcao) => ({ opcao })));
      assert.equal(fim?.codigo, codigo, JSON.stringify(jogadas));
    }
  }
});

test('o acerto traz o número de palpites como valor e o fim da derrota não traz valor', () => {
  assert.deepEqual(refazerPartida(REGRAS, conteudoCom(2), [{ opcao: 0 }, { opcao: 2 }]), { codigo: '2', valor: 2 });
  assert.deepEqual(refazerPartida(REGRAS, conteudoCom(2), [{ opcao: 0 }, { opcao: 1 }, { opcao: 3 }]), { codigo: 'x' });
});

test('as pistas saem pela ordem dos erros', () => {
  const c = conteudoCom(0);
  let r = REGRAS.aplicar(REGRAS.estadoInicial(c), { opcao: 1 }, c);
  assert.equal(r.ultimaAcao, 'pista:categoria');
  r = REGRAS.aplicar(r.estado, { opcao: 2 }, c);
  assert.equal(r.ultimaAcao, 'pista:emojis');
  r = REGRAS.aplicar(r.estado, { opcao: 3 }, c);
  assert.equal(r.ultimaAcao, 'perdeu');
  assert.deepEqual(r.estado.descartadas, [1, 2, 3]);
});

test('opção descartada é recusada pelas regras', () => {
  const c = conteudoCom(0);
  const r = REGRAS.aplicar({ descartadas: [1] }, { opcao: 1 }, c);
  assert.deepEqual(r, { ok: false, codigo: 'descartada' });
});

test('o servidor recusa jogada inválida, repetida, depois do fim, em excesso e registro sem fim', () => {
  const c = conteudoCom(3);
  const ruim = (jogadas) => assert.equal(refazerPartida(REGRAS, c, jogadas), null, JSON.stringify(jogadas));
  for (const opcao of [4, -1, 1.5, '0', null, undefined, NaN]) ruim([{ opcao }]);
  ruim([{ opcao: 0 }, { opcao: 0 }]);
  ruim([{ opcao: 3 }, { opcao: 0 }]);
  ruim([{ opcao: 0 }, { opcao: 1 }, { opcao: 2 }, { opcao: 3 }]);
  ruim([{ opcao: 0 }, { opcao: 1 }, { opcao: 2 }, { opcao: 2 }]);
  ruim([{ opcao: 0 }]);
  ruim([]);
  ruim(['0']);
  ruim([[0]]);
  ruim([null]);
  ruim('0');
});

test('um getter hostil na jogada não derruba a refação', () => {
  const hostil = { get opcao() { throw new Error('boom'); } };
  assert.equal(refazerPartida(REGRAS, conteudoCom(0), [hostil]), null);
  assert.equal(reproduzirPartida(REGRAS, conteudoCom(0), [hostil]), null);
});

test('rótulos e categorias: cinco categorias, com os rótulos aprovados', () => {
  assert.deepEqual([...CATEGORIAS], ['filme', 'novela', 'serie', 'ditado', 'expressao']);
  assert.deepEqual(CATEGORIAS.map((c) => ROTULO_CATEGORIA[c]), ['Filme', 'Novela', 'Série', 'Ditado popular', 'Expressão popular']);
  assert.equal(REGRAS.versao, 1);
  assert.equal(REGRAS.maxJogadas, 3);
});

test('ordem no aparelho: estável para a mesma semente e o mesmo número, e é uma permutação de 0 a 3', () => {
  for (let semente = 0; semente < 200; semente += 7) {
    for (const numero of [1, 2, 30]) {
      const a = ordemDasOpcoes(semente, numero);
      assert.deepEqual(a, ordemDasOpcoes(semente, numero));
      assert.deepEqual([...a].sort(), [0, 1, 2, 3]);
    }
  }
  const diferentes = new Set(Array.from({ length: 50 }, (_, s) => ordemDasOpcoes(s * 977, 5).join()));
  assert.ok(diferentes.size > 1, 'aparelhos diferentes variam a ordem');
});

test('compartilhar: uma linha de texto e uma de ❌ e ✅, sem opção nem emoji do desafio', () => {
  assert.deepEqual(linhasCompartilhar({ codigo: '1' }), ['Acertei de primeira', '✅']);
  assert.deepEqual(linhasCompartilhar({ codigo: '2' }), ['Acertei no 2º palpite', '❌✅']);
  assert.deepEqual(linhasCompartilhar({ codigo: '3' }), ['Acertei no 3º palpite', '❌❌✅']);
  assert.deepEqual(linhasCompartilhar({ codigo: 'x' }), ['Não acertei', '❌❌❌']);
  assert.deepEqual(linhasCompartilhar(null), []);
});
