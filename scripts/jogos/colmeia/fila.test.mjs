// Script de Colmeia (docs/jogos/colmeia/PLANO.md, seção 11, item 2, e T6): montagem do dicionário com fontes falsas
// pequenas (palavras inventadas), recusa de trocar a v1 publicada e saída do terminal sem letra nem palavra.
// Nada de rede, nada de dia real: --verificar usa uma chave gerada aqui, nunca a real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gerarChave } from '../../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, sementeDoDia } from '../../../api/_lib/jogos/diario/chaves.js';
import { sortearDia } from '../../../api/_lib/jogos/colmeia/gerador.js';
import { somarDias } from '../../../src/jogos/diario/dia.js';
import { executar } from './fila.mjs';
import {
  CORTE_FREQUENCIA, CORTE_PANGRAMA, CORTE_PARTICIPIO, gerarModulo, lerFrequencias, lerLemas, montarDicionario, sha256DoTexto, textoDoDicionario,
} from './dicionario.mjs';
import { TETO_BYTES, baixarArquivo, prepararFontes, sha256De } from './baixar.mjs';
import { FONTES } from './fontes.mjs';
import { BLOQUEIO } from './bloqueio.mjs';
import { BLOQUEIO_REVISAO } from './bloqueio-revisao.mjs';
import { chaveDe } from '../../../src/jogos/colmeia/letras.js';
import { ACRESCIMOS } from './acrescimos.mjs';

const AGORA = new Date('2026-12-05T15:00:00Z');

async function rodar(argv, deps = {}) {
  const linhas = [];
  const codigo = await executar(argv, { log: (m) => linhas.push(m), agora: AGORA, env: {}, ...deps });
  return { codigo, texto: linhas.join('\n'), linhas };
}

// ---------- Fontes falsas: só palavras inventadas ----------

const tsv = (...linhas) => `${linhas.map((l) => (Array.isArray(l) ? l.join('\t') : l)).join('\n')}\n`;
const PART = 'VerbForm=Part|Gender=Masc';

/** Léxico falso. Cada linha é [forma, lema, traços]. */
const NOUN = tsv(
  ['abcdef', 'abcdef', 'Gender=Masc'], // fica
  ['abcdefg', 'abcdefg', 'Gender=Masc'], // fica, pangrama escolhível (7 letras distintas, frequência alta)
  ['abcdefgs', 'abcdefg', 'Number=Plur'], // outra forma do mesmo lema
  ['abcdefh', 'abcdefh', 'Gender=Masc'], // 7 letras distintas, mas fora do corte do pangrama: fica, sem pangrama
  ['abcdefgh', 'abcdefgh', 'Gender=Masc'], // 8 letras distintas: letras_demais
  ['abc', 'abc', 'Gender=Masc'], // curta
  ['abkde', 'abkde', 'Gender=Masc'], // k
  ['abwde', 'abwde', 'Gender=Masc'], // w
  ['abyde', 'abyde', 'Gender=Masc'], // y
  ['Abcde', 'Abcde', 'Gender=Masc'], // maiúscula (nome próprio)
  ['ab-cd', 'ab-cd', 'Gender=Masc'], // caractere fora do alfabeto
  ['ab1cd', 'ab1cd', 'Gender=Masc'],
  ['abcüd', 'abcüd', 'Gender=Masc'], // trema (grafia anterior ao Acordo)
  ['abcéia', 'abcéia', 'Gender=Fem'], // éi seguido de letra
  ['abcôo', 'abcôo', 'Gender=Masc'], // ôo
  ['abcêem', 'abcêem', 'Gender=Masc'], // êem
  ['pólo', 'pólo', 'Gender=Masc'], // acento diferencial que caiu
  ['abcôde', 'abcôde', 'Gender=Masc'], // ô que continua valendo: fica
  ['abcdex', 'abcdex', 'Gender=Masc'], // fora da lista de frequência: frequencia
  ['abcdea', 'abcdea', 'Foreign=Yes'], // estrangeirismo: nem entra
  ['abcded', 'abcded', 'Gender=Masc'], // a moderação (falsa) bloqueia
  ['abcdeb', 'abcdeb', 'Gender=Masc'], // a lista de bloqueio do jogo (falsa) bloqueia
  ['abcdee', 'abcdee', 'Gender=Masc'], // também é adjetivo-particípio, mas é substantivo: o corte do particípio não vale
  ['abçde', 'abçde', 'Gender=Masc'], // colisão de chave com abcde: perde por ser menos frequente
  ['abcde', 'abcde', 'Gender=Masc'],
  ['ábcdg', 'ábcdg', 'Gender=Masc'], // colisão com abcdg: a com acento é a mais frequente e vence
  ['abcdg', 'abcdg', 'Gender=Masc'],
  ['âbcdi', 'âbcdi', 'Gender=Masc'], // colisão entre duas com 1 marca: vence a mais frequente (ábcdi)
  ['ábcdi', 'ábcdi', 'Gender=Masc'],
  ['abcdfes', 'abcdfe', 'Number=Plur'], // o lema abcdfe vale pela melhor forma (abcdfes, posição 2)
  ['abcdfe', 'abcdfe', 'Gender=Masc'],
);
const ADJ = tsv(
  ['abcdee', 'abcdee', PART], // ver acima: também é substantivo
  ['abcdeg', 'abcdeg', PART], // só adjetivo-particípio, posição 8: acima do corte do particípio (6)
  ['abcdgg', 'abcdgg', PART], // só adjetivo-particípio, posição 4: dentro do corte
  ['abcdeh', 'abcdeh', 'Gender=Masc'], // adjetivo comum, posição 9: dentro do corte geral
);
const VERB = tsv(['abcdar', 'abcdar', 'VerbForm=Inf']);
/** Posição = linha. Nos testes unitários o corte é 20, o do particípio é 6 e o do pangrama é 4. */
const VOCAB = `${[
  'abcdef', // 0
  'abcdefg', // 1
  'abcdfes', // 2
  'abcde', // 3
  'abcdgg', // 4
  'abcdar', // 5
  'abçde', // 6
  'abcdee', // 7
  'abcdeg', // 8
  'abcdeh', // 9
  'ábcdg', // 10
  'abcdg', // 11
  'ábcdi', // 12
  'âbcdi', // 13
  'abcdefh', // 14
  'abcded', // 15
  'abcdeb', // 16
  'abcôde', // 17
].join('\n')}\n`;
const CORTES = { corte: 20, corteParticipio: 6, cortePangrama: 4 };
const CORTES_PADRAO = { corte: CORTE_FREQUENCIA, corteParticipio: CORTE_PARTICIPIO, cortePangrama: CORTE_PANGRAMA };

/** O que `executar` usa: os cortes padrão e o bloqueio e os acréscimos versionados (a moderação é a falsa, injetada). */
const DO_SCRIPT = { ...CORTES_PADRAO, bloqueio: BLOQUEIO, acrescimos: ACRESCIMOS };

const moderacaoFalsa = (t) => ({ bloqueado: t === 'abcded' });
const BLOQUEIO_FALSO = new Set(['abcdeb']);
const ACRESCIMOS_FALSOS = [
  { forma: 'abcdz', motivo: 'Forma que o léxico guarda de outro jeito' },
  { forma: 'abcdéz', motivo: 'Outra forma, com acento' },
  { forma: 'abcdef', motivo: 'Já está no dicionário' }, // ignorada
  { forma: 'abcdv', motivo: '' }, // sem justificativa: recusada
  { forma: 'abc', motivo: 'curta' }, // recusada
  { forma: 'abkdz', motivo: 'tem k' }, // recusada
  { forma: 'Abcdz', motivo: 'maiúscula' }, // recusada
  { forma: 'abcded', motivo: 'bloqueada pela moderação' }, // recusada
  { forma: 'abcdeb', motivo: 'bloqueada pela lista' }, // recusada
  { forma: 'abcdefgh', motivo: 'letras demais' }, // recusada
];

function montar(extra = {}, fontes = {}) {
  return montarDicionario({
    lexico: { NOUN, ADJ, VERB, ...fontes },
    vocab: VOCAB,
    bloqueio: BLOQUEIO_FALSO,
    acrescimos: ACRESCIMOS_FALSOS,
    contemPalavrao: moderacaoFalsa,
    ...CORTES,
    ...extra,
  });
}
const formas = (r) => r.entradas.map((e) => e.forma);

// ---------- Filtros do dicionário ----------

test('filtros: fica só o que tem letras do português, 4 letras ou mais, sem k, w e y, até 7 letras distintas', () => {
  const r = montar();
  const f = formas(r);
  for (const fica of ['abcdef', 'abcdefg', 'abcde', 'abcdar', 'abcdeh', 'abcôde']) assert.ok(f.includes(fica), fica);
  for (const sai of ['abcdefgh', 'abc', 'abkde', 'abwde', 'abyde', 'Abcde', 'ab-cd', 'ab1cd']) assert.ok(!f.includes(sai), sai);
  assert.equal(r.contagens.maiuscula, 1);
  assert.equal(r.contagens.curta, 1);
  assert.equal(r.contagens.kwy, 3);
  assert.equal(r.contagens.letras_demais, 1);
});

test('filtros: grafia anterior ao Acordo de 1990 (trema, éi e ói, ôo, êem) e acento diferencial que caiu', () => {
  const r = montar();
  for (const antiga of ['abcüd', 'abcéia', 'abcôo', 'abcêem', 'pólo']) assert.ok(!formas(r).includes(antiga), antiga);
  // O trema e o hífen caem já no filtro de caracteres; o resto, no da grafia antiga. Em qualquer caso, sai.
  assert.equal(r.contagens.caractere + r.contagens.grafia_antiga, 7);
  assert.equal(r.contagens.grafia_antiga, 4);
});

test('filtros: estrangeirismo do léxico nem entra, e a frequência corta pelo melhor posto das formas do lema', () => {
  const r = montar();
  assert.ok(!formas(r).includes('abcdea'));
  assert.equal(r.contagens.estrangeirismo_linhas, 1);
  assert.ok(!formas(r).includes('abcdex'), 'fora da lista de frequência');
  assert.equal(r.contagens.frequencia, 1);
  // O lema vale pela melhor forma: abcdfe tem a forma flexionada na posição 2, e ela segura o lema.
  const lema = r.entradas.find((e) => e.forma === 'abcdfe');
  assert.ok(lema);
  assert.equal(lema.rank, 2);
  // No limite do corte (posição 14) fica; um a mais, não.
  assert.ok(formas(montar({ corte: 14 })).includes('abcdefh'));
  assert.ok(!formas(montar({ corte: 13 })).includes('abcdefh'));
  assert.ok(montar({ corte: 1000 }).entradas.length >= r.entradas.length);
});

test('filtros: particípio que só é adjetivo precisa ficar no corte menor; se também é substantivo, vale o corte geral', () => {
  const r = montar();
  const f = formas(r);
  assert.ok(f.includes('abcdgg'), 'particípio dentro do corte menor');
  assert.ok(!f.includes('abcdeg'), 'particípio fora do corte menor');
  assert.ok(f.includes('abcdee'), 'também é substantivo');
  assert.ok(f.includes('abcdeh'), 'adjetivo comum no mesmo posto fica');
  assert.equal(r.contagens.participio, 1);
  assert.ok(formas(montar({ corteParticipio: 8 })).includes('abcdeg'));
});

test('filtros: bloqueio da moderação e da lista do jogo, cada um contado à parte, sem palavra na contagem', () => {
  const r = montar();
  assert.ok(!formas(r).includes('abcded'));
  assert.ok(!formas(r).includes('abcdeb'));
  assert.equal(r.contagens.bloqueio_moderacao, 1);
  assert.equal(r.contagens.bloqueio_lista, 1);
  assert.deepEqual(r.descartadas.filter((d) => d.motivo !== 'colisao').map((d) => d.motivo).sort(), ['lista', 'moderacao']);
  for (const valor of Object.values(r.contagens)) assert.equal(typeof valor, 'number');
  for (const nome of Object.keys(r.contagens)) assert.match(nome, /^[a-z_]+$/);
});

test('colisão de chave: vence a forma mais frequente (no empate, a de menos marcas); sempre uma só por chave', () => {
  const r = montar();
  const f = formas(r);
  assert.ok(f.includes('abcde') && !f.includes('abçde'), 'a mais frequente vence, sem cedilha');
  assert.ok(f.includes('ábcdg') && !f.includes('abcdg'), 'a mais frequente vence, mesmo com acento');
  assert.ok(f.includes('ábcdi') && !f.includes('âbcdi'), 'duas com marca: a mais frequente');
  assert.equal(new Set(r.entradas.map((e) => e.chave)).size, r.entradas.length);
  assert.equal(r.contagens.colisao, 3);
  assert.equal(r.descartadas.filter((d) => d.motivo === 'colisao').length, 3);
});

test('acréscimos: entram os que passam nos mesmos filtros, com motivo; o resto é recusado e o que já existe é ignorado', () => {
  const r = montar();
  const f = formas(r);
  assert.ok(f.includes('abcdz') && f.includes('abcdéz'));
  const extra = r.entradas.find((e) => e.forma === 'abcdz');
  assert.deepEqual(extra.classes, ['acrescimo']);
  assert.equal(extra.rank, null);
  assert.equal(extra.pangrama, false);
  assert.equal(r.contagens.acrescimos, 2);
  assert.equal(r.contagens.acrescimos_recusados, ACRESCIMOS_FALSOS.length - 2, 'inclui o que já estava no dicionário');
  for (const recusada of ['abcdv', 'abkdz', 'Abcdz', 'abcdefgh']) assert.ok(!f.includes(recusada), recusada);
  assert.equal(f.filter((x) => x === 'abcdef').length, 1);
});

test('pangrama escolhível: 7 letras distintas e frequência até o corte do pangrama', () => {
  const r = montar();
  const por = (forma) => r.entradas.find((e) => e.forma === forma);
  assert.equal(por('abcdefg').pangrama, true);
  assert.equal(por('abcdefh').pangrama, false, 'tem 7 letras, mas passa do corte do pangrama');
  assert.equal(por('abcdef').pangrama, false, 'só 6 letras');
  assert.equal(r.contagens.pangramas, 2);
  assert.equal(r.contagens.pangramas_escolhiveis, 1);
  assert.equal(r.contagens.dicionario, r.entradas.length);
});

test('o resultado não depende da ordem das linhas das fontes e sai na ordem da chave', () => {
  const inverter = (t) => `${t.trim().split('\n').reverse().join('\n')}\n`;
  const a = montar();
  const b = montarDicionario({
    lexico: { NOUN: inverter(NOUN), ADJ: inverter(ADJ), VERB }, vocab: VOCAB, bloqueio: BLOQUEIO_FALSO,
    acrescimos: [...ACRESCIMOS_FALSOS].reverse(), contemPalavrao: moderacaoFalsa, ...CORTES,
  });
  assert.equal(textoDoDicionario(a.entradas), textoDoDicionario(b.entradas));
  assert.equal(sha256DoTexto(textoDoDicionario(a.entradas)), sha256DoTexto(textoDoDicionario(b.entradas)));
  const chaves = a.entradas.map((e) => e.chave);
  assert.deepEqual([...chaves].sort(), chaves);
});

test('leitura das fontes: posição = linha (a primeira ocorrência vale) e linhas com CRLF', () => {
  const rank = lerFrequencias('aaa\r\nbbb\r\naaa\r\n\r\nccc\r\n');
  assert.equal(rank.get('aaa'), 0);
  assert.equal(rank.get('bbb'), 1);
  assert.equal(rank.get('ccc'), 4);
  const { lemas } = lerLemas({ NOUN: 'x\ty\tGender=Masc\r\nlinha curta\r\n', ADJ: '', VERB: '' }, new Map([['x', 3]]));
  assert.equal(lemas.get('y').rank, 3);
  assert.equal(lemas.size, 1);
});

// ---------- Módulo gerado ----------

test('o módulo gerado traz o aviso MIT, o aviso CC BY, as fontes fixadas e confere o próprio SHA-256', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'colmeia-modulo-'));
  try {
    const r = montar();
    const modulo = gerarModulo({
      entradas: r.entradas, licencaMit: 'MIT License\n\nCopyright (c) 2023 Fulana\n', commitLexico: 'c'.repeat(40),
      revisaoNilc: 'd'.repeat(40), shas: { 'NOUN.tsv': 'a'.repeat(64) },
    });
    assert.match(modulo, /Copyright \(c\) 2023 Fulana/);
    assert.match(modulo, /MIT/);
    assert.match(modulo, /CC BY 4\.0/);
    assert.match(modulo, new RegExp(`commit ${'c'.repeat(40)}`));
    assert.match(modulo, new RegExp(`NOUN.tsv  ${'a'.repeat(64)}`));
    const caminho = join(pasta, 'dic.js');
    await writeFile(caminho, modulo);
    const { DICIONARIO_V1 } = await import(pathToFileURL(caminho).href);
    assert.equal(DICIONARIO_V1.total, r.entradas.length);
    assert.equal(DICIONARIO_V1.sha256, sha256DoTexto(DICIONARIO_V1.texto));
    assert.equal(DICIONARIO_V1.texto, textoDoDicionario(r.entradas));
    assert.equal(DICIONARIO_V1.texto.split('\n').length, DICIONARIO_V1.total);
    assert.ok(DICIONARIO_V1.texto.split('\n').some((l) => l.startsWith('*')), 'o pangrama escolhível leva *');
    assert.ok(Object.isFrozen(DICIONARIO_V1));
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test('gerarModulo recusa texto com caractere inesperado (crase, aspas, barra) para nunca gerar código quebrado', () => {
  for (const forma of ['ab`cd', 'ab${cd', 'ab\\cd', "ab'cd", 'abcd1']) {
    assert.throws(() => gerarModulo({
      entradas: [{ forma, chave: forma, rank: 1, classes: [], pangrama: false }], licencaMit: 'x', commitLexico: 'c', revisaoNilc: 'd', shas: {},
    }), /caractere inesperado/);
  }
});

// ---------- executar: --atualizar-dicionario, --revisao e a v1 publicada ----------

async function ambiente() {
  const pasta = await mkdtemp(join(tmpdir(), 'colmeia-script-'));
  const a = {
    pasta,
    saidaModulo: join(pasta, 'api', 'dicionario.gerado.js'),
    pastaDados: join(pasta, 'dados'),
    fontes: { NOUN, ADJ, VERB },
    vocab: VOCAB,
    chamadas: [],
    limpar: () => rm(pasta, { recursive: true, force: true }),
  };
  a.preparar = async (p) => {
    a.chamadas.push(p.baixar);
    return {
      textos: { 'NOUN.tsv': a.fontes.NOUN, 'ADJ.tsv': a.fontes.ADJ, 'VERB.tsv': a.fontes.VERB, 'vocab.txt': a.vocab, LICENSE: 'MIT License\nCopyright (c) 2023 Fulana\n' },
      shas: { 'NOUN.tsv': 'a'.repeat(64) },
    };
  };
  a.deps = (extra = {}) => ({
    pastaDados: a.pastaDados, saidaModulo: a.saidaModulo, preparar: a.preparar, contemPalavrao: moderacaoFalsa, publicado: null, ...extra,
  });
  return a;
}
const existe = (caminho) => access(caminho).then(() => true, () => false);
const TODAS_AS_FORMAS = ['abcdef', 'abcdefg', 'abcde', 'abcdar', 'abcdeh', 'abcded', 'abcdeb', 'abcdz', 'abcdea', 'abçde', 'abcüd', 'abcdgg', 'abcôde'];
// Os bloqueios do script real (bloqueio.mjs) não entram aqui: o script usa o BLOQUEIO real com as fontes falsas, e nenhuma
// palavra falsa está nele.

test('--atualizar-dicionario --sem-baixar grava o módulo e mostra só contagens, nenhuma palavra', async () => {
  const a = await ambiente();
  try {
    const r = await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps());
    assert.equal(r.codigo, 0, r.texto);
    assert.deepEqual(a.chamadas, [false], 'com --sem-baixar, não baixa');
    assert.match(r.texto, /contagens por filtro, nenhuma palavra é mostrada/);
    assert.match(r.texto, /Gravado .*: \d+ palavras, SHA-256 [0-9a-f]{12}…/);
    for (const forma of TODAS_AS_FORMAS) assert.ok(!r.texto.includes(forma), `a saída trouxe "${forma}"`);
    // Cada linha é um rótulo de contagem em minúsculas com número, ou uma das mensagens fixas.
    for (const l of r.linhas) assert.ok(/^\s+[a-z_]+\s+\d+$/.test(l) || /^(Dicionário|Gravado)/.test(l), l);
    const { DICIONARIO_V1 } = await import(`${pathToFileURL(a.saidaModulo).href}?v=1`);
    assert.equal(DICIONARIO_V1.total, montar(DO_SCRIPT).entradas.length);
  } finally { await a.limpar(); }
});

test('--atualizar-dicionario sem --sem-baixar manda baixar; sem --atualizar-dicionario nunca baixa', async () => {
  const a = await ambiente();
  try {
    assert.equal((await rodar(['--atualizar-dicionario'], a.deps())).codigo, 0);
    assert.equal((await rodar(['--revisao'], a.deps())).codigo, 0);
    assert.deepEqual(a.chamadas, [true, false]);
  } finally { await a.limpar(); }
});

test('a v1 já publicada não troca: o mesmo texto regrava, texto diferente recusa e deixa o módulo como estava', async () => {
  const a = await ambiente();
  try {
    assert.equal((await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps())).codigo, 0);
    const antes = await readFile(a.saidaModulo, 'utf8');
    const sha = /sha256: '([0-9a-f]{64})'/.exec(antes)[1];

    // Mesmo texto, v1 publicada: tudo bem.
    assert.equal((await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps({ publicado: sha }))).codigo, 0);
    assert.equal(await readFile(a.saidaModulo, 'utf8'), antes);

    // Uma palavra nova na fonte (com posição de frequência): o texto muda e a v1 publicada recusa.
    a.fontes = { ...a.fontes, NOUN: `${NOUN}${tsv(['abcdad', 'abcdad', 'Gender=Masc'])}` };
    a.vocab = `${VOCAB}abcdad\n`;
    const recusa = await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps({ publicado: sha }));
    assert.equal(recusa.codigo, 1);
    assert.match(recusa.texto, /v1 do dicionário já foi publicada/);
    assert.match(recusa.texto, /v2/);
    assert.equal(await readFile(a.saidaModulo, 'utf8'), antes, 'o módulo não mudou');
    assert.ok(!recusa.texto.includes('abcdad'));

    // Antes de publicar (sem SHA congelado), o script pode trocar.
    assert.equal((await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps({ publicado: null }))).codigo, 0);
    assert.notEqual(await readFile(a.saidaModulo, 'utf8'), antes);
  } finally { await a.limpar(); }
});

test('com a v1 publicada diferente do módulo que está no disco, o script não trava (é outro estado, não a v1)', async () => {
  const a = await ambiente();
  try {
    assert.equal((await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps())).codigo, 0);
    const r = await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps({ publicado: 'f'.repeat(64) }));
    assert.equal(r.codigo, 0, r.texto);
  } finally { await a.limpar(); }
});

test('--revisao grava o CSV e os blocos para os revisores, sem mexer no módulo, e mostra só o caminho e o total', async () => {
  const a = await ambiente();
  try {
    const r = await rodar(['--revisao', '--sem-baixar'], a.deps());
    assert.equal(r.codigo, 0, r.texto);
    assert.equal(await existe(a.saidaModulo), false, 'sem --atualizar-dicionario, o módulo não é gravado');
    const csv = (await readFile(join(a.pastaDados, 'revisao.csv'), 'utf8')).trim().split('\n');
    assert.equal(csv[0], 'forma,chave,classes,posicao_de_frequencia,pangrama');
    assert.equal(csv.length - 1, montar(DO_SCRIPT).entradas.length);
    const descartadas = await readFile(join(a.pastaDados, 'revisao-descartadas.csv'), 'utf8');
    assert.match(descartadas, /^forma,motivo\n/);
    assert.match(descartadas, /moderacao/);
    const blocos = await readdir(join(a.pastaDados, 'revisao-blocos'));
    assert.ok(blocos.length >= 1 && blocos.every((b) => /^bloco-\d\d\.txt$/.test(b)));
    assert.match(r.texto, /Revisão gravada em .*: \d+ palavras, \d+ descartadas por bloqueio ou colisão\./);
    for (const forma of TODAS_AS_FORMAS) assert.ok(!r.texto.includes(forma), `a saída trouxe "${forma}"`);
  } finally { await a.limpar(); }
});

test('fonte ausente ou com SHA-256 errado: sai com 1, explica, não grava o módulo e não mostra palavra', async () => {
  const a = await ambiente();
  try {
    const falha = async () => { throw new Error('Fonte ausente: NOUN.tsv. Rode sem --sem-baixar.'); };
    const r = await rodar(['--atualizar-dicionario', '--sem-baixar'], a.deps({ preparar: falha }));
    assert.equal(r.codigo, 1);
    assert.match(r.texto, /Fonte ausente/);
    assert.equal(await existe(a.saidaModulo), false);
  } finally { await a.limpar(); }
});

test('opção desconhecida, ausente, repetida ou combinação sem sentido: mostra o uso e sai com 1', async () => {
  for (const argv of [
    [], ['--rascunho'], ['--medir', '--verificar'], ['--medir', '--medir'], ['--csv=x'], ['colmeia'], ['--sem-baixar'],
    ['--medir', '--atualizar-dicionario'], ['--verificar', '--revisao'],
  ]) {
    const r = await rodar(argv);
    assert.equal(r.codigo, 1, argv.join(' '));
    assert.match(r.texto, /Uso: npm run jogos:fila -- colmeia/);
  }
});

// ---------- --medir e --verificar (T6): a saída nunca traz letra nem palavra ----------

const LINHAS_DA_MEDICAO = [
  /^Colmeia: medição de 365 dias com a semente de ensaio \(nenhuma letra nem palavra é mostrada\)\.$/,
  /^Tempo por dia \(a primeira carga do dicionário entra na conta\): mediana [\d.]+ ms · p99 [\d.]+ · máx [\d.]+$/,
  /^Tentativas: máx \d+ · mediana \d+$/,
  /^Palavras por dia: p10 \d+ · mediana \d+ · p90 \d+ \(aceito de 20 a 70\)$/,
  /^Pontuação máxima do dia: mediana \d+ · pangramas por dia: mediana \d+$/,
  /^Conferência \(conteúdo válido, nada bloqueado\): 365 de 365 ok\.$/,
];

test('--medir: 365 dias com a semente de ensaio, só tempos e contagens em linhas de modelo fixo, dentro da meta', async () => {
  const r = await rodar(['--medir']);
  assert.equal(r.codigo, 0, r.texto);
  assert.equal(r.linhas.length, LINHAS_DA_MEDICAO.length);
  LINHAS_DA_MEDICAO.forEach((re, i) => assert.match(r.linhas[i], re));
  const [, p99, max] = /p99 ([\d.]+) · máx ([\d.]+)/.exec(r.linhas[1]);
  assert.ok(Number(p99) <= 50, `p99 ${p99} ms`);
  assert.ok(Number(max) <= 200, `máximo ${max} ms`);
  const [, p10, mediana, p90] = /p10 (\d+) · mediana (\d+) · p90 (\d+)/.exec(r.linhas[3]);
  assert.ok(Number(p10) >= 20 && Number(p90) <= 70 && Number(mediana) >= Number(p10) && Number(mediana) <= Number(p90));
});

test('--medir não mostra letra nem palavra de nenhum dos 365 dias de ensaio', async () => {
  const r = await rodar(['--medir']);
  for (let k = 0; k < 365; k++) {
    const d = sortearDia(sementeDoDia({ slug: 'colmeia', dia: somarDias('2026-12-05', k), ensaio: true })).conteudo;
    assert.ok(!r.texto.includes(d.letras), 'a saída trouxe as letras de um dia');
    assert.ok(!r.texto.includes(d.palavras.join(',')) && !r.texto.includes(d.palavras.join('\n')) && !r.texto.includes(d.palavras.join(' ')));
  }
});

test('--verificar com chave: 30 dias ok, faixas de contagem e maior tempo, em uma linha de modelo fixo', async () => {
  const chave = gerarChave();
  const r = await rodar(['--verificar'], { env: { [VARIAVEL_CHAVE_FILAS]: chave } });
  assert.equal(r.codigo, 0, r.texto);
  assert.equal(r.linhas.length, 1);
  assert.match(r.texto, /^30 dias ok \(próximos 30 dias, semente real\)\. Palavras por dia: de \d+ a \d+\. Maior tempo de geração: [\d.]+ ms\.$/);
  const [, de, ate] = /de (\d+) a (\d+)/.exec(r.texto);
  assert.ok(Number(de) >= 20 && Number(ate) <= 70 && Number(de) <= Number(ate));
  assert.ok(!r.texto.includes(chave), 'a chave nunca aparece');
  for (let k = 0; k < 30; k++) {
    const d = sortearDia(sementeDoDia({ chave, slug: 'colmeia', dia: somarDias('2026-12-05', k), ensaio: false })).conteudo;
    assert.ok(!r.texto.includes(d.letras));
    assert.ok(!r.texto.includes(d.palavras.join(',')));
  }
});

test('--verificar sem chave ou com chave inválida: sai com 1, explica e não mostra o valor dado', async () => {
  for (const env of [{}, { [VARIAVEL_CHAVE_FILAS]: 'nao-e-chave' }, { [VARIAVEL_CHAVE_FILAS]: '' }]) {
    const r = await rodar(['--verificar'], { env });
    assert.equal(r.codigo, 1);
    assert.match(r.texto, /JOGOS_CHAVE_FILAS/);
    assert.ok(!r.texto.includes('nao-e-chave'));
  }
});

// ---------- Download ----------

/** Resposta falsa com corpo em partes. */
const resposta = (partes, { status = 200, headers = {} } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (n) => headers[n.toLowerCase()] ?? null },
  body: {
    getReader: () => {
      let i = 0;
      return { read: async () => (i < partes.length ? { done: false, value: partes[i++] } : { done: true }), cancel: async () => {} };
    },
  },
});
const bytes = (texto) => new TextEncoder().encode(texto);

test('baixarArquivo: só https, recusa resposta de erro e envia User-Agent genérico', async () => {
  await assert.rejects(baixarArquivo('http://exemplo.test/x'), /https/);
  await assert.rejects(baixarArquivo('ftp://exemplo.test/x'), /https/);
  await assert.rejects(baixarArquivo('https://exemplo.test/x', async () => resposta([], { status: 404 })), /404/);
  let opcoesVistas = null;
  const dados = await baixarArquivo('https://exemplo.test/x', async (url, opcoes) => {
    opcoesVistas = opcoes;
    return resposta([bytes('o'), bytes('i')]);
  });
  assert.equal(dados.toString(), 'oi');
  assert.equal(opcoesVistas.headers['user-agent'], 'dicionario-colmeia/1');
  assert.equal(opcoesVistas.redirect, 'manual');
});

test('baixarArquivo: segue redirecionamento https, recusa salto para http e limita os saltos', async () => {
  const chamadas = [];
  const dados = await baixarArquivo('https://exemplo.test/x', async (url) => {
    chamadas.push(url);
    return chamadas.length === 1 ? resposta([], { status: 302, headers: { location: '/y' } }) : resposta([bytes('ok')]);
  });
  assert.equal(dados.toString(), 'ok');
  assert.deepEqual(chamadas, ['https://exemplo.test/x', 'https://exemplo.test/y']);
  let n = 0;
  await assert.rejects(
    baixarArquivo('https://exemplo.test/x', async () => { n++; return resposta([], { status: 301, headers: { location: 'http://exemplo.test/z' } }); }),
    /https/,
  );
  assert.equal(n, 1, 'não faz a requisição para o endereço http');
  await assert.rejects(
    baixarArquivo('https://exemplo.test/x', async () => resposta([], { status: 302, headers: { location: 'https://exemplo.test/x' } })),
    /demais/,
  );
  await assert.rejects(baixarArquivo('https://exemplo.test/x', async () => resposta([], { status: 302 })), /sem destino/);
});

test('baixarArquivo: recusa pelo content-length acima do teto sem ler e corta o corpo que passa do teto', async () => {
  let leu = false;
  const grande = resposta([], { headers: { 'content-length': String(TETO_BYTES + 1) } });
  grande.body.getReader = () => { leu = true; return { read: async () => ({ done: true }), cancel: async () => {} }; };
  await assert.rejects(baixarArquivo('https://exemplo.test/x', async () => grande), /teto/);
  assert.equal(leu, false);
  // Sem content-length: lê em partes e para ao passar do teto (o fetch falso entrega partes de 1 MB, sem alocar o teto inteiro).
  let entregues = 0;
  let cancelou = false;
  const semTamanho = resposta([]);
  semTamanho.body.getReader = () => ({
    read: async () => { entregues++; return { done: false, value: new Uint8Array(1024 * 1024) }; },
    cancel: async () => { cancelou = true; },
  });
  await assert.rejects(baixarArquivo('https://exemplo.test/x', async () => semTamanho), /teto/);
  assert.equal(cancelou, true);
  assert.equal(entregues, TETO_BYTES / (1024 * 1024) + 1);
});

test('prepararFontes: confere o SHA-256 de cada fonte, com ou sem download, e avisa de fonte ausente', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'colmeia-fontes-'));
  try {
    const conteudo = Buffer.from('conteudo falso\n');
    const fontes = [{ arquivo: 'a.txt', url: 'https://exemplo.test/a.txt', sha256: sha256De(conteudo) }];
    const fetchFn = async () => resposta([conteudo]);
    const baixado = await prepararFontes({ pasta, fontes, baixar: true, fetchFn });
    assert.equal(baixado.textos['a.txt'], 'conteudo falso\n');
    assert.equal(baixado.shas['a.txt'], fontes[0].sha256);
    const lido = await prepararFontes({ pasta, fontes, baixar: false });
    assert.equal(lido.textos['a.txt'], 'conteudo falso\n');
    await assert.rejects(prepararFontes({ pasta, fontes: [{ ...fontes[0], sha256: 'f'.repeat(64) }], baixar: false }), /diferente do fixado/);
    await assert.rejects(prepararFontes({ pasta, fontes: [{ ...fontes[0], arquivo: 'nao-existe.txt' }], baixar: false }), /Fonte ausente/);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test('prepararFontes: SHA-256 errado no download não grava arquivo em fontes/', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'colmeia-fontes-'));
  try {
    const fontes = [{ arquivo: 'b.txt', url: 'https://exemplo.test/b.txt', sha256: 'f'.repeat(64) }];
    await assert.rejects(prepararFontes({ pasta, fontes, baixar: true, fetchFn: async () => resposta([bytes('outro conteudo')]) }), /diferente do fixado/);
    assert.deepEqual(await readdir(pasta), []);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test('o bloqueio real já está no formato de chave e a revisão não tem repetidos', () => {
  BLOQUEIO.forEach((b, i) => assert.equal(chaveDe(b), b, `entrada ${i} do BLOQUEIO fora do formato de chave`));
  BLOQUEIO_REVISAO.forEach((b, i) => assert.equal(chaveDe(b), b, `entrada ${i} do BLOQUEIO_REVISAO fora do formato de chave`));
  assert.equal(new Set(BLOQUEIO_REVISAO).size, BLOQUEIO_REVISAO.length, 'BLOQUEIO_REVISAO tem repetidos');
});

test('as fontes fixadas: só https, commit e revisão fixados nos endereços e SHA-256 de 64 caracteres em todas', () => {
  assert.equal(FONTES.length, 5);
  for (const f of FONTES) {
    assert.match(f.url, /^https:\/\//);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
  }
  assert.ok(FONTES.some((f) => f.url.includes('315e063da1f89c89e2097c6e72428ebefb9ab1d1')));
  assert.ok(FONTES.some((f) => f.url.includes('6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2')));
});
