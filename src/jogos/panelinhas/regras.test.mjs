import test from 'node:test';
import assert from 'node:assert/strict';
import { REGRAS, MAX_ERROS, MAX_JOGADAS, NIVEIS, TOTAL_PALAVRAS, nivelDaPalavra } from './regras.js';
import { CONTEUDO_TESTE as C } from './conteudo-teste.mjs';
import { refazerPartida, reproduzirPartida } from '../diario/refazer.js';
import { mulberry32 } from '../disco-de-ouro/embaralhar.js';

const [G1, G2, G3, G4] = C.grupos.map((g) => g.itens);
const j = (...palavras) => ({ palavras });
/** Aplica a lista de jogadas; devolve o último resultado e o estado. */
function jogar(jogadas) {
  let estado = REGRAS.estadoInicial(C);
  let r = null;
  for (const bruta of jogadas) {
    const lida = REGRAS.lerJogada(bruta, C);
    assert.ok(lida, 'jogada legível');
    r = REGRAS.aplicar(estado, lida, C);
    if (r.ok) estado = r.estado;
  }
  return { r, estado };
}
const erro = (grupo, extra) => [grupo[0], grupo[1], grupo[2], extra];

test('constantes e estado inicial', () => {
  assert.equal(REGRAS.versao, 1);
  assert.equal(REGRAS.maxJogadas, 7);
  assert.equal(MAX_JOGADAS, 7);
  assert.equal(MAX_ERROS, 4);
  assert.equal(TOTAL_PALAVRAS, 16);
  assert.deepEqual([...NIVEIS], [1, 2, 3, 4]);
  assert.deepEqual(REGRAS.estadoInicial(C), { achados: [], erros: 0, tentadas: [] });
  assert.equal(nivelDaPalavra(C, 4), 4);
  assert.equal(nivelDaPalavra(C, 8), 1);
});

test('lerJogada aceita 4 índices distintos e devolve em ordem crescente', () => {
  assert.deepEqual(REGRAS.lerJogada(j(12, 1, 8, 5), C), { palavras: [1, 5, 8, 12] });
  assert.deepEqual(REGRAS.lerJogada({ palavras: [0, 1, 2, 15], extra: 'x' }, C), { palavras: [0, 1, 2, 15] });
});

test('lerJogada recusa o que não é uma jogada', () => {
  for (const ruim of [
    null, undefined, 'x', 5, [], [1, 2, 3, 4], {}, { palavras: 'abcd' },
    j(1, 2, 3), j(1, 2, 3, 4, 5), j(1, 1, 2, 3), j(0, 1, 2, 16), j(-1, 1, 2, 3), j(1.5, 2, 3, 4), j('3', 0, 1, 2),
    j(NaN, 0, 1, 2), j(null, 0, 1, 2), j(Infinity, 0, 1, 2),
  ]) assert.equal(REGRAS.lerJogada(ruim, C), null, JSON.stringify(ruim));
});

test('achar um grupo: entra em achados com achou:<nivel>', () => {
  const { r } = jogar([j(...G2)]);
  assert.equal(r.ok, true);
  assert.equal(r.ultimaAcao, 'achou:2');
  assert.equal(r.fim, null);
  assert.deepEqual(r.estado, { achados: [2], erros: 0, tentadas: [] });
});

test('os grupos entram na ordem em que são achados, não na do nível', () => {
  const { estado } = jogar([j(...G4), j(...G1)]);
  assert.deepEqual(estado.achados, [4, 1]);
});

test('faltou uma: 3 do mesmo grupo e uma de fora conta erro e devolve quase', () => {
  const { r } = jogar([j(...erro(G1, G2[0]))]);
  assert.equal(r.ok, true);
  assert.equal(r.ultimaAcao, 'quase');
  assert.equal(r.estado.erros, 1);
  assert.deepEqual(r.estado.tentadas, [[G1[0], G1[1], G1[2], G2[0]].sort((a, b) => a - b).join('-')]);
});

test('outro erro: 2 e 2, 2 e 1 e 1, tudo diferente devolvem errou', () => {
  for (const palavras of [
    [G1[0], G1[1], G2[0], G2[1]],
    [G1[0], G1[1], G2[0], G3[0]],
    [G1[0], G2[0], G3[0], G4[0]],
  ]) {
    const { r } = jogar([j(...palavras)]);
    assert.equal(r.ultimaAcao, 'errou', palavras.join());
    assert.equal(r.estado.erros, 1);
  }
});

test('tentativa repetida é recusada e não conta erro, em qualquer ordem de toque', () => {
  const t = [G1[0], G1[1], G2[0], G2[1]];
  const { r, estado } = jogar([j(...t), j(...[...t].reverse())]);
  assert.deepEqual(r, { ok: false, codigo: 'repetida' });
  assert.equal(estado.erros, 1);
  assert.equal(estado.tentadas.length, 1);
});

test('palavra de grupo já achado é recusada, sem contar erro', () => {
  const { r, estado } = jogar([j(...G1), j(G1[0], G2[0], G2[1], G2[2])]);
  assert.deepEqual(r, { ok: false, codigo: 'ja_achada' });
  assert.equal(estado.erros, 0);
  assert.deepEqual(estado.achados, [1]);
});

test('ja_achada vem antes de repetida', () => {
  const t = [G2[0], G2[1], G3[0], G3[1]];
  // A tentativa errada fica em `tentadas`; depois o grupo 2 é achado e a mesma jogada traz palavra de grupo achado.
  const { r } = jogar([j(...t), j(...G2), j(...t)]);
  assert.deepEqual(r, { ok: false, codigo: 'ja_achada' });
});

test('vitória sem erro: fim com código 0 e valor 0', () => {
  const { r } = jogar([j(...G1), j(...G2), j(...G3), j(...G4)]);
  assert.deepEqual(r.fim, { codigo: '0', valor: 0 });
  assert.equal(r.ultimaAcao, 'achou:4');
});

test('vitória com 3 erros: código 3 e valor 3 (o último grupo não se completa sozinho)', () => {
  const erros = [j(...erro(G1, G2[0])), j(...erro(G2, G3[0])), j(...erro(G3, G4[0]))];
  const { r: antes } = jogar([...erros, j(...G1), j(...G2), j(...G3)]);
  assert.equal(antes.fim, null, 'sobram 4 palavras e a partida continua');
  const { r } = jogar([...erros, j(...G1), j(...G2), j(...G3), j(...G4)]);
  assert.deepEqual(r.fim, { codigo: '3', valor: 3 });
});

test('derrota: o 4º erro encerra com x, sem valor, com 0 a 3 grupos achados', () => {
  const dif = [
    [G1[0], G2[0], G3[0], G4[0]], [G1[1], G2[1], G3[1], G4[1]], [G1[2], G2[2], G3[2], G4[2]], [G1[3], G2[3], G3[3], G4[3]],
  ];
  for (let achados = 0; achados <= 3; achados++) {
    const grupos = [G1, G2, G3, G4].slice(0, achados).map((g) => j(...g));
    // Com grupos achados, as palavras erradas precisam ser dos grupos que sobram.
    const livres = [G1, G2, G3, G4].slice(achados);
    const tentativas = achados === 0 ? dif : [
      [livres[0][0], livres[0][1], livres[1]?.[0] ?? livres[0][2], livres[1]?.[1] ?? livres[0][3]],
      [livres[0][0], livres[0][1], livres[0][2], livres[1]?.[0] ?? livres[0][3]],
      [livres[0][0], livres[0][1], livres[0][3], livres[1]?.[0] ?? livres[0][2]],
      [livres[0][1], livres[0][2], livres[0][3], livres[1]?.[0] ?? livres[0][0]],
    ];
    if (achados === 3) {
      // Só um grupo sobra: não há como errar com 4 palavras. A derrota com 3 achados é impossível.
      continue;
    }
    const { r, estado } = jogar([...grupos, ...tentativas.map((t) => j(...t))]);
    assert.deepEqual(r.fim, { codigo: 'x' }, `achados ${achados}`);
    assert.equal(estado.erros, 4);
    assert.equal(estado.achados.length, achados);
    assert.equal('valor' in r.fim, false);
  }
});

test('derrota com 3 grupos achados é impossível: com 4 palavras sobrando só há uma jogada', () => {
  const { r } = jogar([j(...G1), j(...G2), j(...G3)]);
  assert.equal(r.fim, null);
  const outra = REGRAS.aplicar(r.estado, { palavras: [...G4].sort((a, b) => a - b) }, C);
  assert.equal(outra.fim.codigo, '0');
});

// ---------- refazerPartida ----------

/** Sorteia uma partida legal: a cada passo, uma jogada que as regras aceitam. */
function partidaLegal(aleatorio) {
  const jogadas = [];
  let estado = REGRAS.estadoInicial(C);
  let fim = null;
  while (!fim) {
    const vivas = [];
    for (let i = 0; i < TOTAL_PALAVRAS; i++) if (!estado.achados.includes(nivelDaPalavra(C, i))) vivas.push(i);
    let escolha;
    // Metade das vezes tenta um grupo certo, para as partidas chegarem ao fim de várias formas.
    const certo = C.grupos.filter((g) => !estado.achados.includes(g.nivel));
    if (aleatorio() < 0.45 && certo.length) escolha = [...certo[Math.floor(aleatorio() * certo.length)].itens];
    else {
      const sobra = [...vivas];
      escolha = [];
      while (escolha.length < 4) escolha.push(sobra.splice(Math.floor(aleatorio() * sobra.length), 1)[0]);
    }
    escolha.sort(() => aleatorio() - 0.5); // ordem de toque
    const lida = REGRAS.lerJogada(j(...escolha), C);
    const r = REGRAS.aplicar(estado, lida, C);
    if (!r.ok) continue; // repetida: o aparelho nunca a envia
    jogadas.push(j(...escolha));
    estado = r.estado;
    fim = r.fim;
  }
  return { jogadas, fim };
}

test('refazerPartida: 500 partidas legais sorteadas dão o mesmo fim passo a passo', () => {
  const aleatorio = mulberry32(20261205);
  const codigos = new Set();
  let maior = 0;
  for (let n = 0; n < 500; n++) {
    const { jogadas, fim } = partidaLegal(aleatorio);
    assert.deepEqual(refazerPartida(REGRAS, C, jogadas), fim, `partida ${n}`);
    codigos.add(fim.codigo);
    maior = Math.max(maior, jogadas.length);
  }
  assert.ok(maior <= REGRAS.maxJogadas, `maior partida: ${maior}`);
  assert.ok(codigos.has('0') && codigos.has('x'), `códigos vistos: ${[...codigos].join()}`);
});

test('refazerPartida recusa a partida impossível', () => {
  const ganha = [j(...G1), j(...G2), j(...G3), j(...G4)];
  assert.deepEqual(refazerPartida(REGRAS, C, ganha), { codigo: '0', valor: 0 });
  assert.equal(refazerPartida(REGRAS, C, [...ganha, j(...G1)]), null, 'jogada depois do fim');
  assert.equal(refazerPartida(REGRAS, C, ganha.slice(0, 3)), null, 'sem fim');
  assert.equal(refazerPartida(REGRAS, C, []), null, 'sem jogadas');
  assert.equal(refazerPartida(REGRAS, C, [j(...G1), j(...G1)]), null, 'palavra de grupo achado');
  const t = j(G1[0], G1[1], G2[0], G2[1]);
  assert.equal(refazerPartida(REGRAS, C, [t, t]), null, 'tentativa repetida');
  assert.equal(refazerPartida(REGRAS, C, [j(0, 1, 2), ...ganha]), null, 'jogada ilegível');
  assert.equal(refazerPartida(REGRAS, C, [j(0, 1, 2, 16)]), null, 'índice fora de 0 a 15');
  assert.equal(refazerPartida(REGRAS, C, 'x'), null, 'registro que não é lista');
});

test('refazerPartida recusa 8 jogadas', () => {
  const dif = [];
  for (let a = 0; a < 16 && dif.length < 8; a++) {
    for (let b = a + 1; b < 16 && dif.length < 8; b++) dif.push(j(a, b, (b + 1) % 16 === a ? (b + 2) % 16 : (b + 1) % 16, (b + 5) % 16));
  }
  const oito = dif.filter((x) => REGRAS.lerJogada(x, C)).slice(0, 8);
  assert.equal(oito.length, 8);
  assert.equal(reproduzirPartida(REGRAS, C, oito), null);
});

test('refazerPartida recusa objeto com getter que lança erro', () => {
  const hostil = {};
  Object.defineProperty(hostil, 'palavras', { get() { throw new Error('boom'); }, enumerable: true });
  assert.equal(refazerPartida(REGRAS, C, [hostil]), null);
  assert.equal(refazerPartida(REGRAS, C, [j(...G1), j(...G2), j(...G3), hostil]), null);
});

test('aplicar não altera o estado recebido', () => {
  const estado = REGRAS.estadoInicial(C);
  const copia = JSON.parse(JSON.stringify(estado));
  REGRAS.aplicar(estado, { palavras: [...G1].sort((a, b) => a - b) }, C);
  REGRAS.aplicar(estado, { palavras: [G1[0], G1[1], G1[2], G2[0]].sort((a, b) => a - b) }, C);
  assert.deepEqual(estado, copia);
  assert.ok(Object.keys(estado).length === 3);
});
