import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarChave, decifrar } from '../../../api/_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import { ordenarComChave } from '../ordem.mjs';
import { executar, conferirEmojis, JOGO } from './fila.mjs';

const CAB = 'id,dia,categoria,emojis,emojis_extra,resposta,opcao_1,opcao_2,opcao_3,opcao_4,porque,revisado,nota';
const CATS = ['filme', 'novela', 'serie', 'ditado', 'expressao'];
const BASE = ['🍎', '🍌', '🍇', '🍉', '🍓', '🍒', '🍑', '🥝', '🥭', '🍍', '🥥', '🍋', '🥕', '🌽', '🥦', '🍄', '🥔', '🍅', '🍆', '🥒'];
// Marca de segredo: não pode aparecer no terminal.
const SEGREDO = (i) => `titulo-secreto-${i}-zebra`;

/** Linha do CSV do dia `n` (ou reserva, com dia vazio), com emojis exclusivos. */
function linha(n, { dia = n, emojis, extra, resposta, opcoes, revisado = 'sim', categoria } = {}) {
  const ops = opcoes ?? [0, 1, 2, 3].map((k) => SEGREDO(`${n}-${k}`));
  return [n, dia, categoria ?? CATS[(n * 7) % 5], emojis ?? `${BASE[n % 20]}${BASE[(n + 7) % 20]}${BASE[Math.floor(n / 20)]}`,
    extra ?? BASE[(n + 11) % 20], resposta ?? ops[n % 4], ...ops, `Porque ${n}.`, revisado, ''].join(',');
}
const csv = (linhas) => [CAB, ...linhas].join('\n');
const csvDe = (n, reservas = 2) => csv([
  ...Array.from({ length: n }, (_, k) => linha(k + 1)),
  ...Array.from({ length: reservas }, (_, k) => linha(n + k + 1, { dia: '' })),
]);

function ambiente(texto, { exemplo = null, chave = gerarChave() } = {}) {
  const gravados = {};
  const logs = [];
  const deps = {
    env: { JOGOS_CHAVE_FILAS: chave }, agora: new Date('2026-12-04T12:00:00Z'), estreia: null, log: (m) => logs.push(m),
    lerArquivo: async () => texto, gravarArquivo: async (p, t) => { gravados[p] = t; }, lerModulo: async () => null,
    carregarExemplo: async () => exemplo,
  };
  const rodar = async (...args) => (await executar(['--saida=s.js', '--relatorio=r.md', ...args], deps));
  return { rodar, gravados, chave, terminal: () => logs.join('\n') };
}

test('conferirEmojis aceita emoji simples, tom de pele e keycap', () => {
  for (const t of ['🍎🍌', '👍🏽🍌', '3️⃣🍌', '❤️🍌', '🍎 🍌']) assert.deepEqual(conferirEmojis(t).erros, [], t);
});

test('conferirEmojis acrescenta o seletor ao caractere de texto e conta símbolos', () => {
  const r = conferirEmojis('❤🍌');
  assert.deepEqual(r.erros, []);
  assert.equal(r.normalizado, '❤️🍌');
  assert.equal(r.total, 2);
});

test('conferirEmojis recusa bandeira, letra, dígito solto e emoji do Unicode 13, citando só a posição', () => {
  const cases = { bandeira: '🍎🇧🇷', letra: '🍎A', digito: '🍎1', novo: '🍎🍌🥲' };
  for (const [nome, t] of Object.entries(cases)) {
    const r = conferirEmojis(t);
    assert.equal(r.erros.length, 1, nome);
    assert.match(r.erros[0], /^o \d+º símbolo/, nome);
    assert.ok(!/[🍎🍌🥲A]/u.test(r.erros[0]), 'sem o símbolo na mensagem');
  }
  assert.match(conferirEmojis('🍎🍌🥲').erros[0], /^o 3º símbolo é de uma versão de emoji nova demais$/);
  assert.equal(conferirEmojis('🍎🪐').erros.length, 0, 'planeta com anéis é do Emoji 12');
  assert.equal(conferirEmojis('🍎🪵').erros.length, 1, 'madeira é do Emoji 13');
});

test('conferirEmojis: ZWJ gera só aviso, e espaço duplo é erro', () => {
  const z = conferirEmojis('🍎👨‍👩‍👧');
  assert.deepEqual(z.erros, []);
  assert.equal(z.avisos.length, 1);
  assert.match(z.avisos[0], /ZWJ/);
  assert.equal(conferirEmojis('🍎  🍌').erros.length, 1);
});

test('modo final: gera a fila cifrada com 30 dias, sem conteúdo no terminal, e a resposta fica em `certa`', async () => {
  const a = ambiente(csvDe(30));
  assert.equal(await a.rodar(), 0);
  assert.ok(!a.terminal().includes('zebra'));
  const modulo = a.gravados['s.js'];
  assert.ok(modulo && !modulo.includes('zebra'), 'o módulo é cifrado');
  const [, iv, tag, dados] = /cifra: \{ iv: '([^']+)', tag: '([^']+)', dados: '([^']+)'/.exec(modulo);
  const fila = JSON.parse(decifrar({ iv, tag, dados }, a.chave, aadDaFila('emojionario')));
  assert.equal(fila.dias.length, 30);
  fila.dias.forEach((d, i) => assert.equal(d.opcoes[d.certa], SEGREDO(`${i + 1}-${(i + 1) % 4}`)));
  assert.equal(a.gravados['r.md'].includes('(certa)'), true, 'o relatório marca a certa');
});

test('a ordem das opções é determinística com a chave e muda com outra chave', async () => {
  const x = ambiente(csvDe(30));
  const y = ambiente(csvDe(30), { chave: x.chave });
  const z = ambiente(csvDe(30));
  await x.rodar(); await y.rodar(); await z.rodar();
  const ordem = (a) => {
    const [, iv, tag, dados] = /cifra: \{ iv: '([^']+)', tag: '([^']+)', dados: '([^']+)'/.exec(a.gravados['s.js']);
    return JSON.parse(decifrar({ iv, tag, dados }, a.chave, aadDaFila('emojionario'))).dias.map((d) => d.opcoes.join('|')).join('/');
  };
  assert.equal(ordem(x), ordem(y));
  assert.notEqual(ordem(x), ordem(z));
  const o = ['a', 'b', 'c', 'd'];
  assert.deepEqual(ordenarComChave(x.chave, 'emojionario', 'opcoes:1', o).itens, ordenarComChave(x.chave, 'emojionario', 'opcoes:1', o).itens);
});

test('modo final exige 30 dias e revisado = sim; o rascunho aceita menos', async () => {
  const curta = ambiente(csvDe(10));
  assert.equal(await curta.rodar(), 1);
  assert.match(curta.gravados['r.md'], /pelo menos 30 dias/);
  assert.equal(await ambiente(csvDe(10)).rodar('--rascunho'), 0);

  const nao = ambiente(csv([...Array.from({ length: 30 }, (_, k) => linha(k + 1, k === 4 ? { revisado: 'nao' } : {}))]));
  assert.equal(await nao.rodar(), 1);
  assert.match(nao.gravados['r.md'], /linha 6, coluna revisado: o modo final exige sim/);
  assert.equal(await ambiente(csv([linha(1, { revisado: 'nao' })])).rodar('--rascunho'), 0);
});

test('erros citam linha e coluna, nunca o conteúdo', async () => {
  const ruins = [
    ['bandeira', { emojis: '🍎🇧🇷' }, /linha 3, coluna emojis: o 2º símbolo é uma bandeira/],
    ['letra', { emojis: '🍎A' }, /linha 3, coluna emojis: o 2º símbolo não é um emoji/],
    ['emoji novo', { emojis: '🍎🥲' }, /linha 3, coluna emojis: o 2º símbolo é de uma versão de emoji nova demais/],
    ['só 1 emoji', { emojis: '🍎' }, /linha 3, coluna emojis: deve ter de 2 a 10/],
    ['extra vazio', { extra: '' }, /linha 3, coluna emojis_extra: vazio/],
    ['resposta fora', { resposta: 'não está entre as opções' }, /linha 3, coluna resposta: não é igual a nenhuma/],
    ['opções iguais', { opcoes: ['Um', 'um!', 'Três', 'Quatro'], resposta: 'Três' }, /linha 3, coluna opcao_1 a opcao_4: devem ser distintas/],
    ['categoria', { categoria: 'musica' }, /linha 3, coluna categoria/],
  ];
  for (const [nome, mudar, esperado] of ruins) {
    const a = ambiente(csv([linha(1), linha(2, mudar)]));
    assert.equal(await a.rodar('--rascunho'), 1, nome);
    assert.match(a.gravados['r.md'], esperado, nome);
    assert.ok(!a.terminal().includes('zebra') && !/[🍎🇧🇷🥲]/u.test(a.terminal()), `${nome}: terminal sem conteúdo`);
  }
});

test('entre linhas: resposta e sequência repetidas são erro; mesma categoria 3 vezes seguidas é aviso', async () => {
  const igual = ambiente(csv([linha(1), linha(2, { opcoes: ['A1', 'B1', 'C1', SEGREDO('1-1')], resposta: SEGREDO('1-1') })]));
  assert.equal(await igual.rodar('--rascunho'), 1);
  assert.match(igual.gravados['r.md'], /coluna resposta: repete a da linha 2/);
  const seq = ambiente(csv([linha(1), linha(2, { emojis: linha(1).split(',')[3] })]));
  assert.equal(await seq.rodar('--rascunho'), 1);
  assert.match(seq.gravados['r.md'], /coluna emojis: repete a sequência da linha 2/);
  const cat = ambiente(csv([1, 2, 3].map((n) => linha(n, { categoria: 'filme' }))));
  assert.equal(await cat.rodar('--rascunho'), 0);
  assert.match(cat.gravados['r.md'], /a mesma categoria em 3 dias seguidos/);
});

test('reserva (dia vazio) é conferida e não entra na fila; lacuna de dia é erro', async () => {
  const ruim = ambiente(csv([linha(1), linha(2, { dia: '' , emojis: '🍎A' })]));
  assert.equal(await ruim.rodar('--rascunho'), 1);
  const boa = ambiente(csvDe(30, 3));
  assert.equal(await boa.rodar(), 0);
  assert.match(boa.terminal(), /30 dias/);
  const lacuna = ambiente(csv([linha(1), linha(3)]));
  assert.equal(await lacuna.rodar('--rascunho'), 1);
  assert.match(lacuna.gravados['r.md'], /lacuna/);
});

test('item igual ao do exemplo público é recusado, na fila e nas reservas', async () => {
  const exemplo = { fila: { dias: [{ dia: 1, opcoes: ['Opção Pública', 'B', 'C', 'D'], emojis: '🍎🍌' }] } };
  const naFila = ambiente(csv([linha(1, { opcoes: ['Opção pública!', 'X', 'Y', 'Z'], resposta: 'X' })]), { exemplo });
  assert.equal(await naFila.rodar('--rascunho'), 1);
  assert.match(naFila.gravados['r.md'], /repete (opção|a sequência) da fila de exemplo/);
  const naReserva = ambiente(csv([linha(1), linha(2, { dia: '', emojis: '🍌🍎' })]), { exemplo });
  assert.equal(await naReserva.rodar('--rascunho'), 0, 'ordem diferente dos emojis não é a mesma sequência');
  const igual = ambiente(csv([linha(1), linha(2, { dia: '', emojis: '🍎🍌' })]), { exemplo });
  assert.equal(await igual.rodar('--rascunho'), 1);
});

test('itensDoDia traz o texto normalizado de cada opção e a sequência sem seletor nem espaço', () => {
  const itens = JOGO.itensDoDia({ opcoes: ['Árvore, Grande', 'b', 'c', 'd'], emojis: '❤️ 🍌' });
  assert.deepEqual(itens, ['texto:arvore grande', 'texto:b', 'texto:c', 'texto:d', 'emojis:❤🍌']);
});

test('CSV sem coluna obrigatória e CSV malformado dão erro sem conteúdo', async () => {
  const a = ambiente('id,dia\n1,1');
  assert.equal(await a.rodar('--rascunho'), 1);
  assert.match(a.gravados['r.md'], /cabeçalho sem/);
  const b = ambiente(`${CAB}\n1,1,filme`);
  assert.equal(await b.rodar('--rascunho'), 1);
});

test('conferirEmojis nega faixas inteiras novas (inclusive buracos) e tom de pele em aperto de mão, beijo e casal', () => {
  const cp = (...c) => String.fromCodePoint(...c);
  for (const [nome, t] of Object.entries({
    'U+1F6D8': cp(0x1f34e, 0x1f6d8), 'U+1F6FF': cp(0x1f34e, 0x1f6ff), 'U+1F7EC': cp(0x1f34e, 0x1f7ec), 'aperto com tom': cp(0x1f34e, 0x1f91d, 0x1f3fd),
    'beijo com tom': cp(0x1f34e, 0x1f48f, 0x1f3fb), 'casal com tom': cp(0x1f34e, 0x1f491, 0x1f3ff),
  })) {
    const r = conferirEmojis(t);
    assert.equal(r.erros.length, 1, nome);
    assert.match(r.erros[0], /^o 2º símbolo/, nome);
  }
  assert.deepEqual(conferirEmojis(cp(0x1f34e, 0x1f91d)).erros, [], 'aperto de mão sem tom é do Emoji 3');
  assert.deepEqual(conferirEmojis(cp(0x1f34e, 0x1f44d, 0x1f3fd)).erros, [], 'outros tons continuam valendo');
});

test('ids 01 e 1 contam como repetidos; opção que é resposta de outro item gera aviso; cabeçalho cita as colunas', async () => {
  const dup = ambiente(csv([linha(1).replace(/^1,/, '01,'), linha(2).replace(/^2,/, '1,')]));
  assert.equal(await dup.rodar('--rascunho'), 1);
  assert.match(dup.gravados['r.md'], /coluna id: repetido/);
  const a = linha(1);
  const b = linha(2, { opcoes: [SEGREDO('1-1'), 'Outra', 'Mais uma', 'E outra'], resposta: 'Outra' });
  const aviso = ambiente(csv([a, b]));
  assert.equal(await aviso.rodar('--rascunho'), 0);
  assert.match(aviso.gravados['r.md'], /linha 3, coluna opcao_1: é a resposta da linha 2/);
  const cab = ambiente('id,dia\n1,1');
  await cab.rodar('--rascunho');
  assert.match(cab.gravados['r.md'], /coluna\(s\) obrigatória\(s\): categoria, emojis/);
});

test('"repete símbolo" compara por grafema', async () => {
  const a = ambiente(csv([linha(1, { emojis: '👍🏽🍌', extra: '👍🏽' })]));
  assert.equal(await a.rodar('--rascunho'), 0);
  assert.match(a.gravados['r.md'], /emojis_extra: repete símbolo/);
  const b = ambiente(csv([linha(1, { emojis: '👍🏽🍌', extra: '👍🏻' })]));
  await b.rodar('--rascunho');
  assert.doesNotMatch(b.gravados['r.md'], /repete símbolo/);
});

test('os emojis da fila de exemplo passam na regra do gancho', async () => {
  const { default: exemplo } = await import('../../../api/_lib/jogos/emojionario/fila.exemplo.js');
  for (const d of exemplo.fila.dias) {
    for (const campo of ['emojis', 'extra']) assert.deepEqual(conferirEmojis(d[campo]).erros, [], `dia ${d.dia} ${campo}`);
  }
});
