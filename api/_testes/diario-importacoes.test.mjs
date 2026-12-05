// Guarda de importações dos jogos diários (docs/jogos/diario/PLANO.md, D-04, D-28 e T8):
// - em api/ e em src/jogos/ só existe import() com texto literal (a Vercel e o Vite só empacotam o que enxergam);
// - as pastas dos jogos diários não leem arquivo em tempo de execução;
// - nada em src/ importa de api/ nem a fila cifrada (o navegador nunca vê servidor, semente ou fila).
// O leitor usa o parser do TypeScript (comentário, texto e regex nunca viram código); os testes dele provam que pega o que deve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { SLUGS_DIARIOS } from '../../src/jogos/diario/contrato.js';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const EXTENSOES = /\.(?:[cm]?js|jsx|tsx?)$/;
const EH_TESTE = /(?:\.test\.|\.spec\.)[cm]?[jt]sx?$/;

/** Todos os arquivos de código de uma pasta, sem testes e sem node_modules. */
function listar(pasta, { comTestes = false } = {}) {
  const achados = [];
  const visitar = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
      const caminho = join(dir, e.name);
      if (e.isDirectory()) visitar(caminho);
      else if (EXTENSOES.test(e.name) && (comTestes || (!EH_TESTE.test(e.name) && e.name !== 'apoio-diario.mjs'))) achados.push(caminho);
    }
  };
  visitar(join(RAIZ, pasta));
  return achados;
}
const rel = (caminho) => relative(RAIZ, caminho).split(sep).join('/');

/**
 * Lê o texto com o parser do TypeScript. O tipo de script vem do nome do arquivo (jsx e tsx incluídos).
 * @param {string} texto
 * @param {string} [nome]
 */
export function analisar(texto, nome = 'arquivo.js') {
  return ts.createSourceFile(nome, texto, ts.ScriptTarget.ESNext, true);
}

/** Visita todos os nós da árvore. @param {ts.Node} no @param {(n: ts.Node) => void} fn */
function visitar(no, fn) {
  fn(no);
  ts.forEachChild(no, (filho) => visitar(filho, fn));
}

const linhaDe = (/** @type {ts.SourceFile} */ sf, /** @type {ts.Node} */ no) => sf.getLineAndCharacterOfPosition(no.getStart(sf)).line + 1;
const ehTexto = (/** @type {ts.Node | undefined} */ no) => !!no && ts.isStringLiteral(no);
const ehChamada = (/** @type {ts.Node} */ no) => ts.isCallExpression(no)
  && (no.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(no.expression) && no.expression.text === 'require'));

/** Linha de cada `import()` e `require()` cujo primeiro argumento não é um texto literal simples (aspas simples ou duplas). */
export function importsNaoLiterais(texto, nome) {
  const sf = analisar(texto, nome);
  const ruins = [];
  visitar(sf, (n) => {
    if (ehChamada(n) && !ehTexto(/** @type {ts.CallExpression} */ (n).arguments[0])) ruins.push(linhaDe(sf, n));
  });
  return ruins;
}

const NOMES_DE_LEITURA = new Set(['readFileSync', 'readFile', 'readdirSync', 'readdir', 'createReadStream', 'openSync', 'existsSync', 'statSync']);

/**
 * Usos de leitura de arquivo em código (fora de comentários, textos e regex), pelo nome. Importar o módulo de
 * arquivos (import estático, `import()` ou `require`) também conta: não há por que trazê-lo para estas pastas.
 */
export function leiturasDeArquivo(texto, nome) {
  const sf = analisar(texto, nome);
  const nomes = [];
  const modulos = [];
  const ehFs = (/** @type {string} */ d) => /^(?:node:)?fs(?:\/promises)?$/.test(d);
  visitar(sf, (n) => {
    if (ts.isIdentifier(n) && NOMES_DE_LEITURA.has(n.text)) nomes.push(n.text);
    const destino = destinoDe(n);
    if (destino !== null && ehFs(destino)) modulos.push(destino);
  });
  return [...nomes, ...modulos];
}

/** Destino literal de um import estático, `export ... from`, `import()` ou `require()`; null se o nó não for nada disso. */
function destinoDe(/** @type {ts.Node} */ n) {
  if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && ehTexto(n.moduleSpecifier)) return /** @type {ts.StringLiteral} */ (n.moduleSpecifier).text;
  if (ehChamada(n) && ehTexto(/** @type {ts.CallExpression} */ (n).arguments[0])) return /** @type {ts.StringLiteral} */ (/** @type {ts.CallExpression} */ (n).arguments[0]).text;
  return null;
}

/** Destinos de import, export ... from, import() e require() em código. */
export function destinosDeImport(texto, nome) {
  const sf = analisar(texto, nome);
  const destinos = [];
  visitar(sf, (n) => {
    const d = destinoDe(n);
    if (d !== null) destinos.push(d);
  });
  return destinos;
}

// ---- o leitor, testado com trechos de propósito ruins ----
test('leitor: pega import() e require() com caminho montado, variável e template', () => {
  assert.deepEqual(importsNaoLiterais('const a = await import(`./${slug}/jogo.js`);'), [1]);
  assert.deepEqual(importsNaoLiterais('\n\nawait import(caminho);'), [3]);
  assert.deepEqual(importsNaoLiterais("await import('./' + slug + '.js')"), [1]);
  assert.deepEqual(importsNaoLiterais('await import(\n  `./x.js`)'), [1], 'template, mesmo sem interpolação, não é literal aceito');
  assert.deepEqual(importsNaoLiterais('import(/* vite-ignore */ nome)'), [1]);
  assert.deepEqual(importsNaoLiterais('const m = require(nome);'), [1]);
});

test('leitor: aceita import() literal, inclusive com opções e em várias linhas, e ignora comentários, textos e regex', () => {
  assert.deepEqual(importsNaoLiterais("const m = await import('./x.js');"), []);
  assert.deepEqual(importsNaoLiterais('lazy(() => import("./panelinhas/Jogo"))', 'a.tsx'), []);
  assert.deepEqual(importsNaoLiterais("import('./dados.json', { with: { type: 'json' } })"), []);
  assert.deepEqual(importsNaoLiterais("// await import(variavel)\n/* import(`./${x}`) */\nconst s = 'import(x)';"), []);
  assert.deepEqual(importsNaoLiterais("/** @type {import('./x.js').Tipo} */\nconst a = 1;"), []);
  assert.deepEqual(importsNaoLiterais('const url = `https://x.test/${a}`; await import("./x.js");'), []);
  assert.deepEqual(importsNaoLiterais("const t: import('./x').Tipo = 1;", 'a.ts'), [], 'tipo importado não é import()');
});

test('leitor: crase, aspas e barras dentro de regex ou de texto não o confundem', () => {
  // Um regras.js futuro pode ter regex com crase ou aspas; o leitor antigo se perdia nisso.
  const texto = [
    "const CRASE = /[`]+/g;",
    "const ASPAS = /['\"]/;",
    "const t = 'crase ` e import(x)';",
    'const u = "aspa \' e require(y)";',
    "await import('./ok.js');",
  ].join('\n');
  assert.deepEqual(importsNaoLiterais(texto), []);
  assert.deepEqual(destinosDeImport(texto), ['./ok.js']);
  assert.deepEqual(leiturasDeArquivo(texto), []);
});

test('leitor: pega leitura de arquivo e ignora o que está em comentário ou texto', () => {
  assert.deepEqual(leiturasDeArquivo("import { readFileSync } from 'node:fs';\nreadFileSync(x);"), ['readFileSync', 'readFileSync', 'node:fs']);
  assert.deepEqual(leiturasDeArquivo("const fs = await import('fs/promises'); fs.readFile(x)"), ['readFile', 'fs/promises']);
  assert.deepEqual(leiturasDeArquivo("const fs = require('node:fs');"), ['node:fs']);
  assert.deepEqual(leiturasDeArquivo("// readFileSync não\nconst t = 'readFileSync'; /* readdir */"), []);
});

test('leitor: acha os destinos de import, export from, import() e require()', () => {
  assert.deepEqual(
    destinosDeImport("import a from './a.js';\nexport { b } from \"../b.js\";\nawait import('./c.js');\nrequire('./e.js');\n// from './d.js'"),
    ['./a.js', '../b.js', './c.js', './e.js'],
  );
  assert.deepEqual(destinosDeImport('const t = `a ${`b ${1}`} c`; await import("./x.js");'), ['./x.js']);
});

// ---- as guardas de verdade ----
const ARQUIVOS_API = listar('api');
const ARQUIVOS_JOGOS_SRC = listar('src/jogos');
const PASTAS_DIARIAS = [
  'api/_lib/jogos/diario', 'src/jogos/diario',
  ...SLUGS_DIARIOS.flatMap((s) => [`api/_lib/jogos/${s}`, `src/jogos/${s}`]),
];
const ARQUIVOS_DIARIOS = PASTAS_DIARIAS.flatMap((p) => listar(p));

test('a guarda varre os arquivos esperados (e não uma pasta vazia)', () => {
  assert.ok(ARQUIVOS_API.length > 20);
  assert.ok(ARQUIVOS_JOGOS_SRC.length > 20);
  assert.ok(ARQUIVOS_API.some((f) => rel(f) === 'api/_lib/jogos/diario/motor.js'));
  assert.ok(ARQUIVOS_API.some((f) => rel(f) === 'api/_lib/jogos/diario/registro.js'));
  assert.ok(ARQUIVOS_API.some((f) => rel(f).startsWith('api/jogos/')));
  assert.ok(ARQUIVOS_JOGOS_SRC.some((f) => rel(f) === 'src/jogos/componentes.ts'));
  assert.ok(ARQUIVOS_JOGOS_SRC.some((f) => rel(f) === 'src/jogos/diario/CascaDiaria.tsx'));
  for (const slug of SLUGS_DIARIOS) {
    assert.ok(ARQUIVOS_DIARIOS.some((f) => rel(f) === `api/_lib/jogos/${slug}/jogo.js`), slug);
    assert.ok(ARQUIVOS_DIARIOS.some((f) => rel(f) === `src/jogos/${slug}/meta.js`), slug);
  }
});

test('o leitor entende todos os arquivos de api/ e de src/jogos/ (o parser não aponta erro de sintaxe)', () => {
  for (const f of [...ARQUIVOS_API, ...ARQUIVOS_JOGOS_SRC]) {
    const erros = /** @type {any} */ (analisar(readFileSync(f, 'utf8'), f)).parseDiagnostics;
    assert.equal(erros.length, 0, `${rel(f)}: erro de sintaxe na leitura`);
  }
});

test('em api/ e em src/jogos/ só existe import() com caminho literal', () => {
  const ruins = [];
  for (const f of [...ARQUIVOS_API, ...ARQUIVOS_JOGOS_SRC]) {
    for (const linha of importsNaoLiterais(readFileSync(f, 'utf8'), f)) ruins.push(`${rel(f)}:${linha}`);
  }
  assert.deepEqual(ruins, [], 'import() montado não é rastreado pela Vercel nem pelo Vite');
});

test('as pastas dos jogos diários não leem arquivo em tempo de execução', () => {
  const ruins = [];
  for (const f of ARQUIVOS_DIARIOS) {
    const usos = leiturasDeArquivo(readFileSync(f, 'utf8'), f);
    if (usos.length) ruins.push(`${rel(f)}: ${[...new Set(usos)].join(', ')}`);
  }
  assert.deepEqual(ruins, [], 'dado do servidor é módulo JS gerado, importado de forma estática ou com import() literal');
});

test('a função única dos jogos diários não importa nada fora do que a Vercel enxerga', () => {
  // Todo import estático ou literal de api/ precisa apontar para um arquivo que existe.
  const faltando = [];
  for (const f of ARQUIVOS_API) {
    for (const destino of destinosDeImport(readFileSync(f, 'utf8'), f)) {
      if (!destino.startsWith('.')) continue;
      const alvo = resolve(dirname(f), destino);
      try {
        readFileSync(alvo);
      } catch {
        faltando.push(`${rel(f)} -> ${destino}`);
      }
    }
  }
  assert.deepEqual(faltando, []);
});

// Dívida anterior aos jogos diários (admin e Caderno importam helpers puros de api/). Nenhum jogo pode entrar aqui,
// e a lista não cresce: um import novo de api/ em src/ falha este teste.
const IMPORTS_ANTIGOS_DE_API = [
  'src/admin/telas/Agendamentos.jsx -> ../../../api/_lib/caderno/agenda.js',
  'src/caderno/CapaPost.jsx -> ../../api/_lib/imagens-reserva.js',
];

test('nada em src/ importa de api/, e a fila cifrada nunca chega ao navegador', () => {
  const dentroDeApi = join(RAIZ, 'api') + sep;
  const ruins = [];
  for (const f of listar('src')) {
    for (const destino of destinosDeImport(readFileSync(f, 'utf8'), f)) {
      const resolvido = destino.startsWith('.') ? resolve(dirname(f), destino) : null;
      if (resolvido && (resolvido + sep).startsWith(dentroDeApi)) ruins.push(`${rel(f)} -> ${destino}`);
      if (/^(?:@\/)?api(?:\/|$)/.test(destino)) ruins.push(`${rel(f)} -> ${destino}`);
      if (/fila\.gerada/.test(destino)) ruins.push(`${rel(f)} -> ${destino} (fila cifrada no navegador)`);
    }
  }
  assert.equal(ruins.some((r) => r.startsWith('src/jogos/')), false, 'os jogos nunca importam de api/');
  assert.deepEqual(ruins.filter((r) => !IMPORTS_ANTIGOS_DE_API.includes(r)), []);
});
