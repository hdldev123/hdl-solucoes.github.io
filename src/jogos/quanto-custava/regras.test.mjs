// Testes das regras puras do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 10.1). Só dados inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REGRAS, MAX_CHUTES, LIMITE_CENTAVOS, dicaDoChute, faixaDosChutes } from './regras.js';
import { refazerPartida } from '../diario/refazer.js';
import { linhasDoCompartilhar } from './compartilhar.js';
import { formatarReais } from './valor.js';

const conteudo = (preco) => ({ preco });
const jogar = (preco, chutes) => refazerPartida(REGRAS, conteudo(preco), chutes.map((centavos) => ({ centavos })));

test('a borda dos 5% é inclusiva, em centavos, para vários preços', () => {
  for (const p of [20, 21, 39, 40, 99, 100, 101, 12345, 999999, 450000000, 900000000]) {
    const m = Math.floor(p / 20);
    for (const c of [p, p - m, p + m]) if (c >= 1) assert.equal(dicaDoChute(c, p), 'acertou', `${c} de ${p}`);
    assert.notEqual(dicaDoChute(p - m - 1, p), 'acertou', `${p - m - 1} de ${p}`);
    assert.notEqual(dicaDoChute(p + m + 1, p), 'acertou', `${p + m + 1} de ${p}`);
  }
});

test('preço mínimo de 20 centavos: só de 19 a 21 acerta', () => {
  const acertos = [];
  for (let c = 1; c <= 60; c++) if (dicaDoChute(c, 20) === 'acertou') acertos.push(c);
  assert.deepEqual(acertos, [19, 20, 21]);
});

test('dicas mais caro e mais barato', () => {
  assert.equal(dicaDoChute(1000, 2000), 'mais_caro');
  assert.equal(dicaDoChute(3000, 2000), 'mais_barato');
});

test('faixa dos chutes', () => {
  assert.deepEqual(faixaDosChutes([], 2000), { minimo: null, maximo: null });
  assert.deepEqual(faixaDosChutes([500, 1000, 9000, 5000], 2000), { minimo: 1000, maximo: 5000 });
  assert.deepEqual(faixaDosChutes([500], 2000), { minimo: 500, maximo: null });
});

test('aplicar: acerto, erro e derrota no 6º', () => {
  const c = conteudo(10000);
  const r1 = REGRAS.aplicar(REGRAS.estadoInicial(c), { centavos: 5000 }, c);
  assert.deepEqual([r1.ok, r1.fim, r1.ultimaAcao], [true, null, 'mais_caro']);
  const r2 = REGRAS.aplicar(r1.estado, { centavos: 10400 }, c);
  assert.deepEqual(r2.fim, { codigo: '2', valor: 2 });
  assert.equal(r2.ultimaAcao, 'acertou');
  assert.deepEqual(jogar(10000, [1, 2, 3, 4, 5, 6]), { codigo: 'x' });
  assert.equal(MAX_CHUTES, REGRAS.maxJogadas);
});

test('chute repetido é recusado e não gasta chute', () => {
  const c = conteudo(10000);
  const r1 = REGRAS.aplicar(REGRAS.estadoInicial(c), { centavos: 5000 }, c);
  assert.deepEqual(REGRAS.aplicar(r1.estado, { centavos: 5000 }, c), { ok: false, codigo: 'repetido' });
  assert.equal(jogar(10000, [5000, 5000, 10000]), null);
});

test('lerJogada recusa o que não é inteiro de 1 ao teto', () => {
  for (const ruim of [null, undefined, 5, '100', [], { centavos: 0 }, { centavos: -1 }, { centavos: 1.5 }, { centavos: '100' },
    { centavos: LIMITE_CENTAVOS + 1 }, { centavos: NaN }, { centavos: Infinity }, {}]) assert.equal(REGRAS.lerJogada(ruim), null);
  assert.deepEqual(REGRAS.lerJogada({ centavos: 1 }), { centavos: 1 });
  assert.deepEqual(REGRAS.lerJogada({ centavos: LIMITE_CENTAVOS, extra: 1 }), { centavos: LIMITE_CENTAVOS });
  const hostil = { get centavos() { throw new Error('x'); } };
  assert.equal(REGRAS.lerJogada(hostil), null);
});

test('refazerPartida recusa jogada depois do fim, 7 jogadas, partida sem fim e centavos inválido', () => {
  assert.equal(jogar(10000, [10000, 5000]), null);
  assert.equal(jogar(10000, [1, 2, 3, 4, 5, 6, 7]), null);
  assert.equal(jogar(10000, [5000]), null);
  assert.equal(jogar(10000, []), null);
  assert.equal(refazerPartida(REGRAS, conteudo(10000), [{ centavos: 0 }]), null);
  assert.equal(refazerPartida(REGRAS, conteudo(10000), [{ centavos: '100' }]), null);
  assert.equal(refazerPartida(REGRAS, conteudo(10000), [{ centavos: 1.5 }]), null);
  assert.equal(refazerPartida(REGRAS, conteudo(10000), [{ centavos: LIMITE_CENTAVOS + 1 }]), null);
});

test('300 partidas legais sorteadas (semente fixa) são aceitas com o mesmo fim', () => {
  let s = 12345;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  for (let i = 0; i < 300; i++) {
    const preco = 20 + Math.floor(rnd() * 5_000_000);
    const c = conteudo(preco);
    let estado = REGRAS.estadoInicial(c);
    const jogadas = [];
    let fim = null;
    while (!fim) {
      const centavos = 1 + Math.floor(rnd() * Math.min(LIMITE_CENTAVOS, preco * 2));
      const r = REGRAS.aplicar(estado, { centavos }, c);
      if (!r.ok) continue;
      estado = r.estado;
      jogadas.push({ centavos });
      fim = r.fim;
    }
    assert.deepEqual(refazerPartida(REGRAS, c, jogadas), fim);
    if (fim.codigo !== 'x') assert.equal(fim.valor, jogadas.length);
  }
});

test('o compartilhar não traz o preço nem nenhum chute', () => {
  const preco = 123456;
  const chutes = [50000, 300000, 120000];
  const linhas = linhasDoCompartilhar({ chutes, preco, fim: { codigo: '3', valor: 3 } });
  assert.deepEqual(linhas, ['Acertei no 3º chute', '⬆️⬇️✅']);
  const texto = linhas.join('\n');
  for (const n of [preco, ...chutes]) {
    assert.ok(!texto.includes(String(n)) && !texto.includes(formatarReais(n)) && !texto.includes(String(n / 100)));
  }
  assert.deepEqual(linhasDoCompartilhar({ chutes: [1, 2, 3, 4, 5, 6].map((n) => n * 1000), preco: 99999, fim: { codigo: 'x' } })[0], 'Não acertei em 6 chutes');
});
