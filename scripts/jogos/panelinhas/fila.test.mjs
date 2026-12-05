// Gancho da fila da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 10.2). CSV temporário, em memória, com marcas
// fáceis de procurar ("QX"): nada disso aparece no terminal. A chave é gerada aqui; nunca se usa a real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { campoCsv } from '../disco-de-ouro/csv.mjs';
import { decifrar, gerarChave } from '../../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import { validarFila } from '../../../api/_lib/jogos/panelinhas/validar-fila.js';
import EXEMPLO from '../../../api/_lib/jogos/panelinhas/fila.exemplo.js';
import { COLUNAS, lerLinhasFila, validarLinhas } from './csv.mjs';
import { executar, montarDia } from './fila.mjs';

const AGORA = new Date('2026-12-05T12:00:00Z');
const MARCA = 'QX';

function linhaDoDia(i, extra = {}) {
  const v = { id: i, dia: i, tecnologia: (i % 4) + 1, revisado: 'sim', nota: `nota ${MARCA}`, ...extra };
  for (let g = 1; g <= 4; g++) {
    v[`tema_${g}`] = `Tema ${MARCA}${i}G${g}`;
    v[`palavras_${g}`] = [1, 2, 3, 4].map((k) => `${MARCA}${i}G${g}P${k}`).join('|');
  }
  return { ...v, ...extra };
}
const csvDe = (linhas) => [COLUNAS.join(','), ...linhas.map((l) => COLUNAS.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');
const dias = (n, mudar = {}) => Array.from({ length: n }, (_, k) => linhaDoDia(k + 1, mudar[k + 1]));

function rodar(csv, { argv = [], chave = gerarChave(), exemplo = EXEMPLO, modulo = null } = {}) {
  const gravados = new Map();
  const logs = [];
  const deps = {
    env: chave ? { [VARIAVEL_CHAVE_FILAS]: chave } : {},
    agora: AGORA,
    estreia: null,
    lerArquivo: async () => csv,
    lerModulo: async () => modulo,
    gravarArquivo: async (p, c) => { gravados.set(p, c); },
    carregarExemplo: async () => exemplo,
    log: (m) => logs.push(m),
  };
  const saida = 'saida.js';
  return executar(['--csv=in.csv', `--saida=${saida}`, '--relatorio=rel.md', ...argv], deps).then((codigo) => ({ codigo, gravados, logs, chave, saida, relatorio: gravados.get('rel.md') ?? '' }));
}
/** Decifra o módulo gravado (o texto `export default { ... }`) sem importar arquivo. */
function decifrarSaida(r) {
  const texto = r.gravados.get(r.saida);
  const g = (nome) => new RegExp(`${nome}: '([^']+)'`).exec(texto)[1];
  return JSON.parse(decifrar({ iv: g('iv'), tag: g('tag'), dados: g('dados') }, r.chave, aadDaFila('panelinhas')));
}

test('modo final: 30 dias cifrados, sem início, e nada de conteúdo no terminal', async () => {
  const r = await rodar(csvDe(dias(30)));
  assert.equal(r.codigo, 0);
  assert.ok(!r.logs.join('\n').includes(MARCA), 'o terminal não mostra conteúdo');
  const texto = r.gravados.get(r.saida);
  assert.match(texto, /formato: 'cifrado'/);
  assert.match(texto, /inicio: null/);
  assert.match(texto, /totalDias: 30/);
  assert.ok(!texto.includes('Tema') && !texto.includes('QX1G1P1'), 'o módulo não traz conteúdo em claro');
  const fila = decifrarSaida(r);
  assert.equal(fila.dias.length, 30);
  assert.equal(fila.rascunho, false);
  assert.deepEqual(validarFila(fila, { modo: 'final' }), { ok: true, erros: [] });
});

test('os itens apontam para as palavras do grupo certo e a tecnologia fica na fila', async () => {
  const r = await rodar(csvDe(dias(30)));
  const fila = decifrarSaida(r);
  for (const d of fila.dias) {
    d.grupos.forEach((g, n) => {
      assert.equal(g.nivel, n + 1);
      assert.deepEqual(g.itens, [...g.itens].sort((a, b) => a - b));
      for (const i of g.itens) assert.ok(d.palavras[i].startsWith(`${MARCA}${d.dia}G${n + 1}P`), `dia ${d.dia} nível ${n + 1}`);
    });
    assert.equal(d.tecnologia, (d.dia % 4) + 1);
  }
});

test('com a mesma chave a fila sai igual; com outra chave a ordem muda', async () => {
  const chave = gerarChave();
  const csv = csvDe(dias(30));
  const a = decifrarSaida(await rodar(csv, { chave }));
  const b = decifrarSaida(await rodar(csv, { chave }));
  assert.deepEqual(a.dias, b.dias);
  const c = decifrarSaida(await rodar(csv, { chave: gerarChave() }));
  assert.notDeepEqual(a.dias.map((d) => d.palavras), c.dias.map((d) => d.palavras));
});

test('montarDia: a ordem depende só do dia e da chave', () => {
  const [linha] = lerLinhasFila(csvDe(dias(1))).linhas;
  const chave = gerarChave();
  assert.deepEqual(montarDia(linha, { chave }), montarDia(linha, { chave }));
  assert.deepEqual([...montarDia(linha, { chave }).palavras].sort(), linha.palavras.flat().sort());
});

test('reservas ficam fora da fila e são conferidas', async () => {
  const reserva = linhaDoDia(31, { dia: '' });
  const r = await rodar(csvDe([...dias(30), reserva]));
  assert.equal(r.codigo, 0);
  assert.equal(decifrarSaida(r).dias.length, 30);
  assert.match(r.relatorio, /1 reserva\(s\) conferida\(s\)/);
  // Uma reserva com erro derruba a geração.
  const ruim = await rodar(csvDe([...dias(30), linhaDoDia(31, { dia: '', palavras_2: 'só|três|palavras' })]));
  assert.equal(ruim.codigo, 1);
  assert.match(ruim.relatorio, /linha 32, coluna palavras_2: esperadas 4 palavras separadas por "\|", vieram 3/);
});

test('toda mensagem cita linha e coluna (ou o dia) e nunca o conteúdo', async () => {
  const casos = {
    id_repetido: { 3: { id: 2 } },
    dia_repetido: { 3: { dia: 2 } },
    tecnologia: { 4: { tecnologia: 9 } },
    tema_vazio: { 5: { tema_2: '' } },
    palavra_longa: { 6: { palavras_1: `${MARCA}1234567890123|a|b|c` } },
    caractere: { 7: { palavras_3: `a!|b|c|d` } },
    revisado: { 8: { revisado: 'talvez' } },
    tema_repetido: { 9: { tema_2: 'Tema QX1G1' } },
    palavra_igual_ao_tema: { 10: { tema_1: 'QX10G1P1' } },
    palavra_repetida_na_linha: { 11: { palavras_2: 'qx11g1p1|a|b|c' } },
  };
  for (const [nome, mudar] of Object.entries(casos)) {
    const r = await rodar(csvDe(dias(30, mudar)));
    assert.equal(r.codigo, 1, nome);
    assert.ok(!r.logs.join('\n').includes(MARCA), `${nome}: terminal`);
    const erros = r.relatorio.split('## Avisos')[0].split('\n').filter((l) => l.startsWith('- '));
    assert.ok(erros.length > 0, nome);
    for (const e of erros) {
      assert.match(e, /^- (linha \d+, coluna? \w+|dia \d+|fila)/, `${nome}: ${e}`);
      assert.ok(!e.includes(MARCA), `${nome}: a mensagem traz conteúdo`);
    }
  }
});

test('grupo com as mesmas 4 palavras em outra linha é recusado', async () => {
  const r = await rodar(csvDe(dias(30, { 5: { palavras_3: 'QX4G2P1|QX4G2P2|QX4G2P3|QX4G2P4', tema_3: 'Outro tema' } })));
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /linha 6, coluna palavras_3: grupo com as mesmas 4 palavras da linha 5, coluna palavras_2/);
});

test('a mesma palavra em dias diferentes é só aviso', async () => {
  const r = await rodar(csvDe(dias(30, { 5: { palavras_1: 'QX4G1P1|a1|a2|a3' } })));
  assert.equal(r.codigo, 0);
  assert.match(r.relatorio, /linha 6, coluna palavras_1: palavra também aparece na linha 5/);
});

test('o modo final exige 30 dias e revisado = sim; o rascunho aceita menos', async () => {
  const curta = await rodar(csvDe(dias(10)));
  assert.equal(curta.codigo, 1);
  assert.match(curta.relatorio, /exige pelo menos 30 dias/);
  const rascunho = await rodar(csvDe(dias(10, { 3: { revisado: 'nao' } })), { argv: ['--rascunho'] });
  assert.equal(rascunho.codigo, 0);
  assert.equal(decifrarSaida(rascunho).rascunho, true);
  const naoRevisado = await rodar(csvDe(dias(30, { 7: { revisado: 'nao' } })));
  assert.equal(naoRevisado.codigo, 1);
  assert.match(naoRevisado.relatorio, /linha 8, coluna revisado: o modo final exige "sim"/);
});

test('lacuna entre os dias é recusada, até no rascunho', async () => {
  const csv = csvDe(dias(30).filter((l) => l.dia !== 4));
  for (const argv of [[], ['--rascunho']]) {
    const r = await rodar(csv, { argv });
    assert.equal(r.codigo, 1);
    assert.match(r.relatorio, /dias de 1 a N sem lacuna/);
  }
});

test('item igual ao do exemplo é recusado, no dia e na reserva', async () => {
  const d = EXEMPLO.fila.dias[0];
  const tema = d.grupos[0].tema;
  const palavra = d.palavras[0];
  for (const mudar of [{ 4: { tema_1: tema } }, { 4: { palavras_2: `${palavra}|a1|a2|a3` } }, { 4: { tema_1: tema.toUpperCase() } }]) {
    const r = await rodar(csvDe(dias(30, mudar)));
    assert.equal(r.codigo, 1);
    assert.match(r.relatorio, /linha 5, colunas tema_\* e palavras_\*: repete item da fila de exemplo pública/);
  }
  const reserva = await rodar(csvDe([...dias(30), linhaDoDia(31, { dia: '', tema_1: tema })]));
  assert.equal(reserva.codigo, 1);
  assert.match(reserva.relatorio, /linha 32, colunas tema_\* e palavras_\*: repete item da fila de exemplo pública/);
});

test('sem chave não gera nada', async () => {
  const r = await rodar(csvDe(dias(30)), { chave: null });
  assert.equal(r.codigo, 1);
  assert.equal(r.gravados.size, 0);
});

test('cabeçalho sem coluna e CSV malformado dão erro com linha', () => {
  const sem = lerLinhasFila('id,dia\n1,1\n');
  assert.ok(sem.erros.every((e) => /^linha 1, coluna \w+:/.test(e)));
  assert.ok(lerLinhasFila('a,b\n"aberta').erros[0].startsWith('CSV inválido'));
});

test('validarLinhas: reserva não revisada vira aviso, e a fila vazia é erro', () => {
  const { linhas } = lerLinhasFila(csvDe([linhaDoDia(1, { dia: '', revisado: 'nao' })]));
  const r = validarLinhas(linhas, { modo: 'parcial', chavesExemplo: [] });
  assert.ok(r.avisos.some((a) => /reserva ainda não revisada/.test(a)));
  assert.ok(r.erros.some((e) => /nenhum dia/.test(e)));
});
