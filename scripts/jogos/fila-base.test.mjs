import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chaveValida, decifrar, gerarChave } from '../../api/_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../../api/_lib/jogos/diario/chaves.js';
import { validarModuloFila } from '../../api/_lib/jogos/diario/modulo-fila.js';
import {
  diasPublicadosAlterados, executarFilaDiaria, gerarChaveNoEnv, lerArgs, moduloComoTexto, situacaoDaFila,
} from './fila-base.mjs';
import { ordenarComChave } from './ordem.mjs';

const SLUG = 'panelinhas';
const AGORA = new Date('2026-12-04T12:00:00Z');
const HOJE = '2026-12-04';
// Marcas fáceis de procurar na saída do terminal: nenhuma pode aparecer lá.
const SEGREDO = (i) => `segredo-${String(i).padStart(2, '0')}-zebra`;

/** Jogo falso: CSV "dia,item,revisado"; o item é o conteúdo sigiloso. */
const jogoFalso = {
  slug: SLUG,
  titulo: 'Jogo falso',
  lerCsv(texto) {
    const [cabecalho, ...corpo] = texto.trim().split(/\r?\n/);
    if (cabecalho !== 'dia,item,revisado') return { linhas: [], erros: ['cabeçalho do CSV inesperado'] };
    return { linhas: corpo.map((l, i) => { const [dia, item, revisado] = l.split(','); return { numero: i + 2, dia: Number(dia), item, revisado }; }), erros: [] };
  },
  validarLinhas(linhas, { modo }) {
    const erros = [];
    for (const l of linhas) {
      if (modo === 'final' && l.revisado !== 'sim') erros.push(`linha ${l.numero}: revisado deve ser sim (valor "${l.item}")`);
    }
    return { erros, avisos: [], linhasOrdenadas: [...linhas].sort((a, b) => a.dia - b.dia) };
  },
  montarDia: (linha) => ({ dia: linha.dia, item: linha.item }),
  validarFila: (fila) => ({ ok: fila.dias.every((d) => typeof d.item === 'string'), erros: ['item inválido'] }),
  itensDoDia: (d) => [d.item],
  relatorioDia: (linha) => [`Item: ${linha.item}`],
};

const csvDe = (n, mudar = {}) => ['dia,item,revisado', ...Array.from({ length: n }, (_, k) => `${k + 1},${mudar[k + 1] ?? SEGREDO(k + 1)},sim`)].join('\n');

function ambiente({ csv, modulo = null, chave = gerarChave(), estreia = null, exemplo = null } = {}) {
  const arquivos = { 'dados/fila.csv': csv };
  const gravados = {};
  const logs = [];
  let moduloAtual = modulo;
  const deps = {
    env: { JOGOS_CHAVE_FILAS: chave },
    agora: AGORA,
    estreia,
    log: (m) => logs.push(m),
    lerArquivo: async (p) => { if (!(p in arquivos) && p !== 'scripts/jogos/panelinhas/dados/fila.csv') throw new Error(`arquivo não encontrado: ${p}`); return csv; },
    gravarArquivo: async (p, t) => { gravados[p] = t; },
    lerModulo: async () => moduloAtual,
    carregarExemplo: async () => exemplo,
  };
  return {
    deps, gravados, chave, logs: () => logs.join('\n'),
    definirModulo: (m) => { moduloAtual = m; },
  };
}

/** Lê o módulo gravado como objeto, sem importar arquivo. */
function moduloDe(texto) {
  const m = /iv: '([^']+)', tag: '([^']+)', dados: '([^']+)'/.exec(texto);
  const inicio = /inicio: (null|'[^']+')/.exec(texto)[1];
  return {
    versao: 1, formato: 'cifrado', jogo: SLUG, inicio: inicio === 'null' ? null : inicio.slice(1, -1),
    geradoEm: /geradoEm: '([^']+)'/.exec(texto)[1], totalDias: Number(/totalDias: (\d+)/.exec(texto)[1]), cifra: { iv: m[1], tag: m[2], dados: m[3] },
  };
}

const SAIDA = 'api/_lib/jogos/panelinhas/fila.gerada.js';
const RELATORIO = 'scripts/jogos/panelinhas/dados/relatorio.md';

test('lerArgs: padrões do jogo, opções e argumento desconhecido', () => {
  const a = lerArgs([], SLUG);
  assert.equal(a.csv, 'scripts/jogos/panelinhas/dados/fila.csv');
  assert.equal(a.saida, SAIDA);
  assert.equal(a.relatorio, RELATORIO);
  assert.deepEqual([a.rascunho, a.forcar, a.verificar], [false, false, false]);
  const b = lerArgs(['--rascunho', '--forcar', '--verificar', '--csv=x.csv', '--saida=y.js', '--relatorio=z.md'], SLUG);
  assert.deepEqual([b.rascunho, b.forcar, b.verificar, b.csv, b.saida, b.relatorio], [true, true, true, 'x.csv', 'y.js', 'z.md']);
  assert.throws(() => lerArgs(['--inicio=2026-01-01'], SLUG), /argumento desconhecido/);
});

test('gera a fila cifrada com o AAD do jogo, sem inicio, e o terminal não mostra conteúdo', async () => {
  const amb = ambiente({ csv: csvDe(5) });
  assert.equal(await executarFilaDiaria([], jogoFalso, amb.deps), 0);
  const texto = amb.gravados[SAIDA];
  const modulo = moduloDe(texto);
  assert.ok(validarModuloFila(modulo, { jogo: SLUG }).ok);
  assert.equal(modulo.inicio, null);
  assert.match(texto, new RegExp(`AAD "${SLUG}:fila:v1"`));
  const fila = JSON.parse(decifrar(modulo.cifra, amb.chave, aadDaFila(SLUG)));
  assert.equal(fila.jogo, SLUG);
  assert.equal(fila.rascunho, false);
  assert.deepEqual(fila.dias.map((d) => d.item), [1, 2, 3, 4, 5].map(SEGREDO));
  // O conteúdo não aparece no módulo em texto nem no terminal; só no relatório (fora do git).
  assert.ok(!texto.includes('zebra'));
  assert.ok(!amb.logs().includes('zebra'));
  assert.match(amb.gravados[RELATORIO], /segredo-01-zebra/);
  // AAD de outro jogo não decifra.
  assert.throws(() => decifrar(modulo.cifra, amb.chave, aadDaFila('emojionario')));
});

test('erros de CSV e de regras vão só para o relatório, não para o terminal', async () => {
  const amb = ambiente({ csv: csvDe(3).replace('3,segredo-03-zebra,sim', '3,segredo-03-zebra,nao') });
  assert.equal(await executarFilaDiaria([], jogoFalso, amb.deps), 1);
  assert.ok(!(SAIDA in amb.gravados));
  assert.ok(!amb.logs().includes('zebra'));
  assert.match(amb.logs(), /1 erro\(s\)/);
  assert.match(amb.gravados[RELATORIO], /linha 4: revisado deve ser sim/);

  const ruim = ambiente({ csv: 'a,b\n1,segredo-zebra' });
  assert.equal(await executarFilaDiaria([], jogoFalso, ruim.deps), 1);
  assert.ok(!ruim.logs().includes('zebra'));
});

test('--rascunho aceita não revisado e marca rascunho', async () => {
  const amb = ambiente({ csv: csvDe(2).replace('2,segredo-02-zebra,sim', '2,segredo-02-zebra,nao') });
  assert.equal(await executarFilaDiaria(['--rascunho'], jogoFalso, amb.deps), 0);
  const fila = JSON.parse(decifrar(moduloDe(amb.gravados[SAIDA]).cifra, amb.chave, aadDaFila(SLUG)));
  assert.equal(fila.rascunho, true);
});

test('sem chave válida: recusa e aponta --gerar-chave', async () => {
  const amb = ambiente({ csv: csvDe(2) });
  amb.deps.env = {};
  assert.equal(await executarFilaDiaria([], jogoFalso, amb.deps), 1);
  assert.match(amb.logs(), /JOGOS_CHAVE_FILAS ausente ou inválida.*--gerar-chave/);
  amb.deps.env = { JOGOS_CHAVE_FILAS: 'curta' };
  assert.equal(await executarFilaDiaria([], jogoFalso, amb.deps), 1);
  assert.ok(!(SAIDA in amb.gravados));
});

test('recusa item igual ao do exemplo público, sem mostrar o item', async () => {
  const exemplo = { fila: { dias: [{ dia: 1, item: SEGREDO(2) }] } };
  const amb = ambiente({ csv: csvDe(3), exemplo });
  assert.equal(await executarFilaDiaria([], jogoFalso, amb.deps), 1);
  assert.ok(!(SAIDA in amb.gravados));
  assert.match(amb.gravados[RELATORIO], /dia 2: repete item da fila de exemplo pública/);
  assert.ok(!amb.logs().includes('zebra'));
});

test('a própria fila (sem o invólucro { fila }) também vale como exemplo', async () => {
  const amb = ambiente({ csv: csvDe(3), exemplo: { dias: [{ dia: 1, item: SEGREDO(2) }] } });
  assert.equal(await executarFilaDiaria([], jogoFalso, amb.deps), 1);
  assert.match(amb.gravados[RELATORIO], /dia 2: repete item da fila de exemplo pública/);
});

test('sem arquivo de exemplo (ENOENT) segue sem conferência; outro erro falha sem mostrar conteúdo', async () => {
  const semArquivo = ambiente({ csv: csvDe(3) });
  semArquivo.deps.carregarExemplo = async () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); };
  assert.equal(await executarFilaDiaria([], jogoFalso, semArquivo.deps), 0);

  const quebrado = ambiente({ csv: csvDe(3) });
  quebrado.deps.carregarExemplo = async () => { throw new SyntaxError(`trecho secreto ${SEGREDO(1)}`); };
  assert.equal(await executarFilaDiaria([], jogoFalso, quebrado.deps), 1);
  assert.match(quebrado.logs(), /Não consegui ler a fila de exemplo/);
  assert.ok(!quebrado.logs().includes('secreto'));
  assert.ok(!(SAIDA in quebrado.gravados));

  const formaErrada = ambiente({ csv: csvDe(3), exemplo: { fila: { dias: 'não é lista' } } });
  assert.equal(await executarFilaDiaria([], jogoFalso, formaErrada.deps), 1);
  assert.match(formaErrada.logs(), /forma inválida/);
});

test('dia já publicado não muda sem --forcar; dia novo pode mudar; --forcar libera', async () => {
  const chave = gerarChave();
  const primeira = ambiente({ csv: csvDe(5), chave });
  assert.equal(await executarFilaDiaria([], jogoFalso, primeira.deps), 0);
  // Estreia em 2026-12-03: os dias 1 e 2 já foram ao ar (hoje é o dia 2).
  const publicado = { ...moduloDe(primeira.gravados[SAIDA]), inicio: '2026-12-03' };

  const mexeu = ambiente({ csv: csvDe(5, { 2: 'outro-item-2' }), modulo: publicado, chave });
  assert.equal(await executarFilaDiaria([], jogoFalso, mexeu.deps), 1);
  assert.ok(!(SAIDA in mexeu.gravados));
  assert.match(mexeu.gravados[RELATORIO], /já publicado\(s\) mudaram: 2\./);
  assert.ok(!mexeu.logs().includes('outro-item'));

  const futuro = ambiente({ csv: csvDe(5, { 3: 'outro-item-3' }), modulo: publicado, chave });
  assert.equal(await executarFilaDiaria([], jogoFalso, futuro.deps), 0);
  assert.equal(moduloDe(futuro.gravados[SAIDA]).inicio, '2026-12-03', 'preserva o inicio do módulo');

  const forcado = ambiente({ csv: csvDe(5, { 2: 'outro-item-2' }), modulo: publicado, chave });
  assert.equal(await executarFilaDiaria(['--forcar'], jogoFalso, forcado.deps), 0);
  assert.match(forcado.logs(), /--forcar/);

  // Chave trocada: não lê a fila publicada e recusa sem --forcar.
  const outraChave = ambiente({ csv: csvDe(5), modulo: publicado });
  assert.equal(await executarFilaDiaria([], jogoFalso, outraChave.deps), 1);
  assert.match(outraChave.gravados[RELATORIO], /não consegui ler a fila já publicada/);
});

test('a estreia conjunta também protege os dias, mesmo com inicio null', async () => {
  const chave = gerarChave();
  const primeira = ambiente({ csv: csvDe(4), chave });
  await executarFilaDiaria([], jogoFalso, primeira.deps);
  const publicado = moduloDe(primeira.gravados[SAIDA]); // inicio null
  const mexeu = ambiente({ csv: csvDe(4, { 1: 'novo-1' }), modulo: publicado, chave, estreia: HOJE });
  assert.equal(await executarFilaDiaria([], jogoFalso, mexeu.deps), 1);
  const antes = ambiente({ csv: csvDe(4, { 1: 'novo-1' }), modulo: publicado, chave, estreia: '2026-12-10' });
  assert.equal(await executarFilaDiaria([], jogoFalso, antes.deps), 0);
});

test('diasPublicadosAlterados usa a forma do dia e ignora dias futuros', () => {
  const antiga = { dias: [{ dia: 1, a: 1, capa: 'x' }, { dia: 2, a: 2, capa: 'x' }, { dia: 3, a: 3, capa: 'x' }] };
  const nova = { dias: [{ dia: 1, a: 1, capa: 'y' }, { dia: 2, a: 9, capa: 'y' }, { dia: 3, a: 8, capa: 'y' }] };
  const forma = ({ a }) => ({ a });
  assert.deepEqual(diasPublicadosAlterados(antiga, nova, '2026-12-03', HOJE, forma), [2]);
  assert.deepEqual(diasPublicadosAlterados(antiga, nova, '2026-12-03', HOJE), [1, 2]);
  assert.deepEqual(diasPublicadosAlterados(antiga, nova, '2026-12-10', HOJE, forma), []);
});

test('--verificar mostra só contagens e sai com 1 quando a fila acaba logo', async () => {
  const chave = gerarChave();
  const primeira = ambiente({ csv: csvDe(8), chave });
  await executarFilaDiaria([], jogoFalso, primeira.deps);
  const base = moduloDe(primeira.gravados[SAIDA]);

  const curta = ambiente({ csv: '', modulo: { ...base, inicio: '2026-12-04' }, chave });
  assert.equal(await executarFilaDiaria(['--verificar'], jogoFalso, curta.deps), 1, 'restam 7 dias: alerta');
  const longa = ambiente({ csv: csvDe(30), chave });
  await executarFilaDiaria([], jogoFalso, longa.deps);
  const ok = ambiente({ csv: '', modulo: { ...moduloDe(longa.gravados[SAIDA]), inicio: '2026-12-04' }, chave });
  assert.equal(await executarFilaDiaria(['--verificar'], jogoFalso, ok.deps), 0);
  assert.match(ok.logs(), /Fila de 30 dias: de 2026-12-04 até 2027-01-02 \(restam 29 dia\(s\)/);
  for (const a of [curta, ok]) assert.ok(!a.logs().includes('zebra'));

  const semData = ambiente({ csv: '', modulo: base, chave });
  assert.equal(await executarFilaDiaria(['--verificar'], jogoFalso, semData.deps), 0);
  assert.match(semData.logs(), /sem data de início/);

  const outraChave = ambiente({ csv: '', modulo: base });
  assert.equal(await executarFilaDiaria(['--verificar'], jogoFalso, outraChave.deps), 1);
  assert.match(outraChave.logs(), /Não consegui decifrar/);

  const semFila = ambiente({ csv: '', chave });
  assert.equal(await executarFilaDiaria(['--verificar'], jogoFalso, semFila.deps), 1);
});

test('módulo existente de outro jogo é recusado', async () => {
  const chave = gerarChave();
  const a = ambiente({ csv: csvDe(3), chave });
  await executarFilaDiaria([], jogoFalso, a.deps);
  const b = ambiente({ csv: csvDe(3), chave, modulo: { ...moduloDe(a.gravados[SAIDA]), jogo: 'emojionario' } });
  assert.equal(await executarFilaDiaria([], jogoFalso, b.deps), 1);
  assert.match(b.logs(), /módulo em .* está inválido/);
});

test('situacaoDaFila', () => {
  assert.deepEqual(situacaoDaFila({ inicio: null, totalDias: 30 }, HOJE), { situacao: 'sem_data', restam: null, ultimo: null });
  assert.equal(situacaoDaFila({ inicio: '2026-12-10', totalDias: 30 }, HOJE).situacao, 'aguardando');
  assert.equal(situacaoDaFila({ inicio: '2026-12-04', totalDias: 30 }, HOJE).restam, 29);
  assert.equal(situacaoDaFila({ inicio: '2026-12-04', totalDias: 8 }, HOJE).situacao, 'acaba_logo');
  assert.equal(situacaoDaFila({ inicio: '2026-12-04', totalDias: 9 }, HOJE).situacao, 'em_curso');
  assert.equal(situacaoDaFila({ inicio: '2026-11-01', totalDias: 10 }, HOJE).situacao, 'encerrada');
});

test('moduloComoTexto traz o jogo e o AAD, sem inicio por padrão', () => {
  const t = moduloComoTexto({ slug: SLUG, inicio: null, geradoEm: AGORA.toISOString(), totalDias: 3, cifra: { iv: 'a', tag: 'b', dados: 'c' } });
  assert.match(t, /jogo: 'panelinhas',\n {2}inicio: null,/);
  assert.match(t, /Gerado por npm run jogos:fila -- panelinhas/);
});

test('gerarChaveNoEnv grava JOGOS_CHAVE_FILAS sem imprimir o valor e recusa se já existe', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'fila-chave-'));
  try {
    const arquivoEnv = join(pasta, '.env.local');
    const logs = [];
    const { appendFile } = await import('node:fs/promises');
    const deps = {
      arquivoEnv,
      lerOpcional: async (p) => { try { return await readFile(p, 'utf8'); } catch { return null; } },
      acrescentar: async (p, t) => appendFile(p, t, 'utf8'),
      log: (m) => logs.push(m),
    };
    assert.equal(await gerarChaveNoEnv(deps), 0);
    const texto = await readFile(arquivoEnv, 'utf8');
    const m = /^JOGOS_CHAVE_FILAS=(.+)\n$/.exec(texto);
    assert.ok(m && chaveValida(m[1]));
    assert.ok(!logs.join('').includes(m[1]));
    logs.length = 0;
    assert.equal(await gerarChaveNoEnv(deps), 1);
    assert.equal(await readFile(arquivoEnv, 'utf8'), texto);
    assert.ok(!logs.join('').includes(m[1]));
    const outro = join(pasta, 'outro');
    await writeFile(outro, 'OUTRA=1', 'utf8');
    assert.equal(await gerarChaveNoEnv({ ...deps, arquivoEnv: outro }), 0);
    assert.match(await readFile(outro, 'utf8'), /^OUTRA=1\nJOGOS_CHAVE_FILAS=.+\n$/);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test('ordenarComChave: determinística, depende da chave, do jogo e do rótulo, e é uma permutação', () => {
  const chave = gerarChave();
  const itens = ['a', 'b', 'c', 'd'];
  const r1 = ordenarComChave(chave, SLUG, 'dia-1', itens);
  assert.deepEqual(ordenarComChave(chave, SLUG, 'dia-1', itens), r1);
  assert.deepEqual([...r1.itens].sort(), itens);
  assert.deepEqual(r1.indices.map((i) => itens[i]), r1.itens);
  const varia = (f) => new Set(Array.from({ length: 30 }, (_, i) => f(i).itens.join(''))).size > 1;
  assert.ok(varia((i) => ordenarComChave(chave, SLUG, `dia-${i}`, itens)), 'o rótulo muda a ordem');
  assert.ok(varia(() => ordenarComChave(gerarChave(), SLUG, 'dia-1', itens)), 'a chave muda a ordem');
  assert.notDeepEqual(
    Array.from({ length: 20 }, (_, i) => ordenarComChave(chave, 'emojionario', `d${i}`, itens).itens.join('')),
    Array.from({ length: 20 }, (_, i) => ordenarComChave(chave, SLUG, `d${i}`, itens).itens.join('')),
    'o jogo muda a ordem',
  );
  // Sem viés grosseiro: cada item cai em cada posição de 4 em ~25% de 2000 sorteios.
  const contagem = Array.from({ length: 4 }, () => Array(4).fill(0));
  for (let i = 0; i < 2000; i++) ordenarComChave(chave, SLUG, `d${i}`, itens).itens.forEach((x, pos) => { contagem[itens.indexOf(x)][pos]++; });
  for (const linha of contagem) for (const n of linha) assert.ok(n > 400 && n < 600, `distribuição: ${n}`);
  // Mais de 256 itens: o sorteio de 1 byte nunca terminaria; com 4 bytes é uma permutação completa.
  const muitos = Array.from({ length: 400 }, (_, i) => i);
  const grande = ordenarComChave(chave, SLUG, 'grande', muitos);
  assert.deepEqual([...grande.itens].sort((a, b) => a - b), muitos);
  assert.deepEqual(ordenarComChave(chave, SLUG, 'grande', muitos), grande);
  assert.ok(grande.itens.some((x, i) => x !== i), 'embaralhou');
  assert.ok(grande.itens.slice(256).some((x) => x < 256) && grande.itens.slice(0, 256).some((x) => x >= 256), 'mistura além de 256');
  assert.deepEqual(ordenarComChave(chave, SLUG, 'x', []).itens, []);
  assert.deepEqual(ordenarComChave(chave, SLUG, 'x', ['u']).itens, ['u']);
});
