// Testes do gancho da fila do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seção 11.2). Usa a tabela pública gerada, com
// municípios escolhidos por regra (nunca uma fila real), chave temporária e tudo em memória.
import test from 'node:test';
import assert from 'node:assert/strict';
import { campoCsv } from '../disco-de-ouro/csv.mjs';
import { gerarChave, decifrar } from '../../../api/_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import EXEMPLO from '../../../api/_lib/jogos/rumo-certo/fila.exemplo.js';
import tabela from '../../../src/jogos/rumo-certo/municipios.gerado.js';
import { montarIndice } from '../../../src/jogos/rumo-certo/tabela.js';
import { CAPITAIS, numeroDaRegiao } from '../../../src/jogos/rumo-certo/geo.js';
import { COLUNAS_OBRIGATORIAS, COLUNAS_TURISTICAS, conjuntoDeRespostas, executar, lerTuristicas, validarTuristicas } from './fila.mjs';

const HOJE = new Date('2026-12-05T15:00:00Z');
const COLUNAS = [...COLUNAS_OBRIGATORIAS, 'nota'];
const indice = montarIndice(tabela);
const ARQUIVO_FILA = 'scripts/jogos/rumo-certo/dados/fila.csv';
const ARQUIVO_TUR = 'scripts/jogos/rumo-certo/dados/turisticas.csv';
const SAIDA = 'api/_lib/jogos/rumo-certo/fila.gerada.js';
const RELATORIO = 'scripts/jogos/rumo-certo/dados/relatorio.md';

const doIndice = (codigo) => indice.porCodigo.get(codigo);
/** Linha da fila com município e UF tirados da tabela. */
const linha = (k, codigo, extra = {}) => {
  const m = doIndice(codigo);
  const criterio = CAPITAIS.includes(codigo) ? 'capital' : '100mil';
  return { id: k, dia: k, codigo, municipio: m?.nome ?? 'Inexistente', uf: m?.uf ?? 'XX', criterio, revisado: 'sim', nota: 'justificado', ...extra };
};
const csv = (linhas, colunas = COLUNAS) => [colunas.join(','), ...linhas.map((l) => colunas.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');
const turCsv = (linhas) => [COLUNAS_TURISTICAS.join(','), ...linhas.map((l) => COLUNAS_TURISTICAS.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');

/** Cidades de 100 mil ou mais por região (código de 1 a 5), da maior para a menor. */
const grandesPorRegiao = Object.fromEntries([1, 2, 3, 4, 5].map((r) => [r, indice.lista.filter((m) => m.pop >= 100000 && numeroDaRegiao(m.codigo) === r).map((m) => m.codigo)]));
/** 30 dias: as regiões em rodízio (Sudeste, Nordeste, Sul, Norte, Centro-Oeste), 6 de cada, sem UF nem região repetidas em sequência. */
function trintaDias() {
  const ordem = [3, 2, 4, 1, 5];
  const usados = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  return Array.from({ length: 30 }, (_, i) => {
    const r = ordem[i % 5];
    return linha(i + 1, grandesPorRegiao[r][usados[r]++]);
  });
}

async function rodar(textoFila, { argv = [], turisticas = null, modulo = null, chave = gerarChave(), polos = [] } = {}) {
  const saidas = {};
  const logs = [];
  const codigo = await executar(argv, {
    env: { JOGOS_CHAVE_FILAS: chave },
    lerArquivo: async (c) => { if (c === ARQUIVO_FILA) return textoFila; throw new Error('arquivo inesperado'); },
    lerOpcional: async (c) => (c === ARQUIVO_TUR ? turisticas : null),
    lerModulo: async () => modulo,
    gravarArquivo: async (c, t) => { saidas[c] = t; },
    carregarExemplo: async () => EXEMPLO,
    polos,
    agora: HOJE,
    estreia: null,
    log: (m) => logs.push(m),
  });
  return { codigo, terminal: logs.join('\n'), saidas, relatorio: saidas[RELATORIO] ?? '', chave };
}

test('a fila de 30 dias bem misturada gera o módulo cifrado, e o terminal não mostra município', async () => {
  const linhas = trintaDias();
  const r = await rodar(csv(linhas), { polos: indice.lista.map((m) => m.codigo) });
  assert.equal(r.codigo, 0, r.relatorio);
  const modulo = r.saidas[SAIDA];
  assert.ok(modulo, 'gravou a fila cifrada');
  assert.match(modulo, /formato: 'cifrado'/);
  for (const l of linhas) {
    assert.ok(!modulo.includes(l.municipio) && !r.terminal.includes(l.municipio), 'sem nome no módulo nem no terminal');
    assert.ok(!r.terminal.includes(String(l.codigo)));
  }
  assert.match(r.terminal, /30 dias · início não definido/);
  // Decifra com a chave temporária e confere a forma do dia.
  const m = (await import(`data:text/javascript;base64,${Buffer.from(modulo).toString('base64')}`)).default;
  assert.equal(m.inicio, null);
  const fila = JSON.parse(decifrar(m.cifra, r.chave, aadDaFila('rumo-certo')));
  assert.equal(fila.dias.length, 30);
  assert.deepEqual(fila.dias[0], { dia: 1, codigo: linhas[0].codigo });
  assert.match(r.relatorio, /Município: .* · código \d{7}/);
});

test('o cabeçalho precisa das colunas certas', async () => {
  const r = await rodar(csv([], ['id', 'dia', 'codigo']));
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /cabeçalho sem coluna obrigatória: municipio, uf, criterio, revisado/);
  const r2 = await rodar(csv([], [...COLUNAS, 'extra']));
  assert.match(r2.relatorio, /coluna desconhecida: extra/);
});

test('município e UF precisam conferir com o código; as mensagens citam só linha e coluna', async () => {
  const [a, b] = [CAPITAIS[0], CAPITAIS[7]];
  const r = await rodar(csv([linha(1, a, { municipio: doIndice(b).nome }), linha(2, b, { uf: 'ZZ' }), linha(3, 1234567), linha(4, 9999999, { codigo: 'abc' })]), { argv: ['--rascunho'] });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /linha 2, coluna codigo: o código não confere com o município e a UF/);
  assert.match(r.relatorio, /linha 3, coluna codigo: o código não confere com o município e a UF/);
  assert.match(r.relatorio, /linha 4, coluna codigo: deve ter 7 dígitos e existir na tabela/);
  assert.match(r.relatorio, /linha 5, coluna codigo: deve ter 7 dígitos e existir na tabela/);
  const erros = r.relatorio.split('## Dias')[0];
  assert.ok(!erros.includes(doIndice(a).nome) && !erros.includes(String(a)), 'sem o valor na mensagem');
});

test('critério: capital, 100mil e turistica precisam valer para o município', async () => {
  const pequeno = indice.lista[indice.lista.length - 1].codigo;
  const naoCapital = indice.lista.find((m) => m.pop >= 100000 && !CAPITAIS.includes(m.codigo)).codigo;
  const r = await rodar(csv([
    linha(1, naoCapital, { criterio: 'capital' }),
    linha(2, pequeno, { criterio: '100mil' }),
    linha(3, pequeno, { criterio: 'turistica', id: 3, dia: '' }),
    linha(4, CAPITAIS[1], { criterio: 'outro' }),
  ]), { argv: ['--rascunho'] });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /linha 2, coluna criterio: o município não é capital/);
  assert.match(r.relatorio, /linha 3, coluna criterio: o município tem menos de 100 mil/);
  assert.match(r.relatorio, /linha 4, coluna criterio: o município não está em turisticas\.csv com revisado = sim/);
  assert.match(r.relatorio, /linha 5, coluna criterio: deve ser capital, 100mil ou turistica/);
});

test('turística revisada vale como critério; não revisada, não; e o código repetido na fila é erro', async () => {
  const pequeno = indice.lista[indice.lista.length - 1];
  const tur = (revisado) => turCsv([{ codigo: pequeno.codigo, municipio: pequeno.nome, uf: pequeno.uf, justificativa: 'Destino conhecido, justificativa inventada', revisado }]);
  const fila = csv([linha(1, pequeno.codigo, { criterio: 'turistica' })]);
  assert.equal((await rodar(fila, { argv: ['--rascunho'], turisticas: tur('sim') })).codigo, 0);
  assert.equal((await rodar(fila, { argv: ['--rascunho'], turisticas: tur('nao') })).codigo, 1);
  const repetido = await rodar(csv([linha(1, CAPITAIS[0]), linha(2, CAPITAIS[1], { dia: '' }), linha(3, CAPITAIS[0], { dia: '' })]), { argv: ['--rascunho'] });
  assert.match(repetido.relatorio, /linha 4, coluna codigo: repetido \(já na linha 2\)/);
});

test('a mesma UF em 2 dias seguidos e a mesma região em 3 dias seguidos são erros', async () => {
  const doEstado = indice.lista.filter((m) => m.uf === 'SP' && m.pop >= 100000).slice(0, 2).map((m) => m.codigo);
  const r = await rodar(csv([linha(1, doEstado[0]), linha(2, doEstado[1])]), { argv: ['--rascunho'] });
  assert.match(r.relatorio, /linha 3, coluna uf: a mesma UF do dia anterior/);
  const sudeste = ['SP', 'MG', 'RJ'].map((uf) => indice.lista.find((m) => m.uf === uf && m.pop >= 100000).codigo);
  const tres = await rodar(csv(sudeste.map((c, i) => linha(i + 1, c))), { argv: ['--rascunho'] });
  assert.equal(tres.codigo, 1);
  assert.match(tres.relatorio, /linha 4, coluna codigo: a mesma região em 3 dias seguidos/);
  const dois = await rodar(csv(sudeste.slice(0, 2).map((c, i) => linha(i + 1, c))), { argv: ['--rascunho'] });
  assert.equal(dois.codigo, 0, 'duas regiões iguais seguidas, mas de UFs diferentes, passam');
  // A reserva (sem dia) não conta como vizinha.
  const reserva = await rodar(csv([linha(1, doEstado[0]), linha(2, doEstado[1], { dia: '' })]), { argv: ['--rascunho'] });
  assert.equal(reserva.codigo, 0);
});

test('modo final: pede 30 dias sem lacuna, revisão e o mínimo por região', async () => {
  const dias = trintaDias();
  const faltando = await rodar(csv(dias.slice(0, 29)));
  assert.match(faltando.relatorio, /modo final: a fila tem 29 dias e precisa de pelo menos 30/);
  const lacuna = await rodar(csv(dias.filter((l) => l.dia !== 7)));
  assert.match(lacuna.relatorio, /faltam os dias: 7/);
  const naoRevisada = await rodar(csv(dias.map((l) => (l.dia === 3 ? { ...l, revisado: 'nao' } : l))));
  assert.match(naoRevisada.relatorio, /linha 4, coluna revisado: linha não revisada/);
  // Sem nenhuma cidade do Norte nos 30 dias (troca todas por outra região, de UF diferente da vizinha).
  const semNorte = dias.map((l) => (numeroDaRegiao(l.codigo) === 1 ? linha(l.dia, grandesPorRegiao[2][8 + l.dia]) : l));
  const r = await rodar(csv(semNorte));
  assert.match(r.relatorio, /região Norte com 0 dia\(s\) e o mínimo é 3/);
  // O rascunho aceita tudo isso.
  assert.equal((await rodar(csv(dias.slice(0, 5)), { argv: ['--rascunho'] })).codigo, 0);
});

test('reservas (dia vazio) e ids repetidos', async () => {
  const dias = trintaDias();
  const reservas = [linha(31, grandesPorRegiao[3][12], { dia: '' }), linha(32, grandesPorRegiao[4][12], { dia: '' })];
  assert.equal((await rodar(csv([...dias, ...reservas]), { polos: indice.lista.map((m) => m.codigo) })).codigo, 0);
  const igual = await rodar(csv([linha(1, CAPITAIS[0]), linha(1, CAPITAIS[5], { dia: 2 })]), { argv: ['--rascunho'] });
  assert.match(igual.relatorio, /linha 3, coluna id: repetido \(já na linha 2\)/);
});

test('aviso de cidade pouco conhecida (RC-14): 100 a 200 mil, fora das capitais e dos polos, sem nota', async () => {
  const candidata = indice.lista.find((m) => m.pop >= 100000 && m.pop < 200000 && !CAPITAIS.includes(m.codigo));
  const sem = await rodar(csv([linha(1, candidata.codigo, { nota: '' })]), { argv: ['--rascunho'] });
  assert.equal(sem.codigo, 0);
  assert.match(sem.relatorio, /linha 2, coluna nota: cidade de 100 a 200 mil habitantes/);
  const com = await rodar(csv([linha(1, candidata.codigo, { nota: 'Conhecida pelo festival' })]), { argv: ['--rascunho'] });
  assert.ok(!/coluna nota/.test(com.relatorio));
  const polo = await rodar(csv([linha(1, candidata.codigo, { nota: '' })]), { argv: ['--rascunho'], polos: [candidata.codigo] });
  assert.ok(!/coluna nota/.test(polo.relatorio), 'polo não gera aviso');
});

test('item da fila de exemplo pública é recusado', async () => {
  const exemplo = EXEMPLO.fila.dias[0].codigo;
  const m = doIndice(exemplo);
  const tur = turCsv([{ codigo: exemplo, municipio: m.nome, uf: m.uf, justificativa: 'Justificativa inventada de teste', revisado: 'sim' }]);
  const r = await rodar(csv([linha(1, exemplo, { criterio: 'turistica' })]), { argv: ['--rascunho'], turisticas: tur });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /dia 1: repete item da fila de exemplo pública/);
});

test('turisticas.csv: confere código, nome, UF, justificativa e repetição; avisa o que sobra ou é pequeno demais', () => {
  const pequeno = indice.lista[indice.lista.length - 1];
  const medio = indice.lista.find((m) => m.pop > 8000 && m.pop < 20000);
  const grande = CAPITAIS[19];
  const base = (m, extra = {}) => ({ codigo: m.codigo, municipio: m.nome, uf: m.uf, justificativa: 'Justificativa inventada de teste', revisado: 'sim', ...extra });
  const lidas = lerTuristicas(turCsv([
    base(medio), base(medio), base(doIndice(grande)), base(pequeno, { uf: 'ZZ' }), base(medio, { codigo: medio.codigo + 1 }),
    base(indice.lista[3000], { justificativa: 'curta' }), base(indice.lista[3001], { revisado: 'talvez' }),
  ]));
  assert.equal(lidas.erros.length, 0);
  const v = validarTuristicas(lidas.linhas, indice);
  assert.ok(v.erros.some((e) => /linha 3, coluna codigo: repetido \(já na linha 2\)/.test(e)));
  assert.ok(v.erros.some((e) => /linha 5, coluna codigo: o código não confere/.test(e)));
  assert.ok(v.erros.some((e) => /linha 6, coluna codigo: deve ser um código de 7 dígitos que existe/.test(e)));
  assert.ok(v.erros.some((e) => /linha 7, coluna justificativa/.test(e)));
  assert.ok(v.erros.some((e) => /linha 8, coluna revisado/.test(e)));
  assert.ok(v.avisos.some((a) => /linha 4, coluna codigo: já está no conjunto de respostas/.test(a)));
  assert.ok(v.erros.every((e) => !e.includes(medio.nome)), 'sem valor na mensagem');
  const miudo = validarTuristicas(lerTuristicas(turCsv([base(pequeno)])).linhas, indice);
  assert.ok(miudo.avisos.some((a) => /menos de 5000 habitantes/.test(a)));
  assert.ok(lerTuristicas('a,b\n1,2').erros.length >= 1);
});

test('--respostas mostra só a contagem do conjunto de respostas', async () => {
  const pequeno = indice.lista[indice.lista.length - 1];
  const medio = indice.lista.find((m) => m.pop > 8000 && m.pop < 20000);
  const tur = turCsv([
    { codigo: medio.codigo, municipio: medio.nome, uf: medio.uf, justificativa: 'Justificativa inventada de teste', revisado: 'sim' },
    { codigo: pequeno.codigo, municipio: pequeno.nome, uf: pequeno.uf, justificativa: 'Justificativa inventada de teste', revisado: 'nao' },
  ]);
  const r = await rodar('', { argv: ['--respostas'], turisticas: tur });
  assert.equal(r.codigo, 0);
  const grandes = indice.lista.filter((m) => m.pop >= 100000).length;
  assert.equal(r.terminal, `Respostas possíveis: ${grandes + 1} (27 capitais, ${grandes} com 100 mil+, 1 turística); 1 turística sem revisão`);
  assert.ok(!r.terminal.includes(medio.nome));
  assert.equal(Object.keys(r.saidas).length, 0, 'não grava nada');
  assert.equal((await rodar('', { argv: ['--respostas'], turisticas: null })).codigo, 1);
  const c = conjuntoDeRespostas(indice, new Map([[CAPITAIS[0], 'sim']]));
  assert.equal(c.turisticas, 0, 'capital na lista de turísticas não soma de novo');
});
