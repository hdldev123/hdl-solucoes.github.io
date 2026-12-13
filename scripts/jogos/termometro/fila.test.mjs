// Scripts do Termômetro (docs/jogos/termometro/PLANO.md, seção 11.2). Tudo com arquivos falsos e em memória: vocabulário de
// 50 palavras de teste (mais enchimento até o total do v1), vetores de 8 dimensões, safetensors falso e rede falsa.
// Nada vai ao disco do repositório, nada vai à internet e a chave é temporária. As palavras daqui são inventadas para o teste:
// nenhuma é secreta de fila real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { campoCsv } from '../disco-de-ouro/csv.mjs';
import { cifrar, decifrar, gerarChave } from '../../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import { moduloComoTexto } from '../fila-base.mjs';
import { decodificarRanking, codificarRanking } from '../../../src/jogos/termometro/regras.js';
import { VOCABULARIOS } from '../../../src/jogos/termometro/vocabulario-info.gerado.js';
import PALAVRAS_V1, { LICENCAS as LICENCAS_V1 } from '../../../src/jogos/termometro/vocabulario.v1.gerado.js';
import { validarFila } from '../../../api/_lib/jogos/termometro/validar-fila.js';
import { normalizarVetores, rankingDoDia } from './ranking.mjs';
import { exigirLittleEndian, lerCabecalho, lerLinhas as lerMatriz } from './safetensors.mjs';
import { BYTES_DO_CABECALHO, baixar, hostAceito } from './fontes.mjs';
import { estaBloqueada } from './bloqueio.mjs';
import {
  AVISO_MIT, BIT, CREDITO_MODELO, FORMA_ATE, LEMA_ATE, LICENCAS, chaveSemAcento, moduloDeInfo, moduloDoVocabulario, montarVocabulario, sha256Das,
} from './vocabulario.mjs';
import { lerVocabularioExemplo } from './exemplo.mjs';
import {
  ARQUIVO_EXEMPLO, ARQUIVO_FILA, ARQUIVO_INFO, ARQUIVO_META, ARQUIVO_VOCAB_EXEMPLO, COLUNAS_OBRIGATORIAS, MARCADOR_INICIO, TEMAS, executar,
  criarJogo, inicioDoTexto, lerExemplo, lerLinhas, trocarInicio, validarLinhas,
} from './fila.mjs';

const AGORA = new Date('2026-12-05T15:00:00Z'); // 12:00 em Brasília
const TOTAL = VOCABULARIOS[1].total;
const DIMS = 8;
const PASTA_FONTES = 'scripts/jogos/termometro/fontes';
const importar = (texto) => import(`data:text/javascript;base64,${Buffer.from(texto).toString('base64')}`);
const normal = (t) => t.replace(/\r\n/g, '\n');
const lerDoRepositorio = (c) => readFileSync(new URL(`../../../${c}`, import.meta.url), 'utf8');

// ---------- Fixture: 50 palavras de teste + enchimento ----------

const GRUPOS = [
  ['abelha', 'borboleta', 'cigarra', 'formiga', 'grilo', 'joaninha', 'libelula', 'mosquito'],
  ['balde', 'caneca', 'garrafa', 'jarro', 'panela', 'prato', 'tigela', 'xicara'],
  ['bola', 'boneca', 'carrinho', 'pipa', 'piao', 'quebracabeca', 'peteca', 'bambole'],
  ['camisa', 'casaco', 'jaqueta', 'meia', 'saia', 'sapato', 'vestido', 'chinelo'],
  ['cadeira', 'sofa', 'banco', 'cama', 'estante', 'mesa', 'poltrona', 'armario'],
];
const FAMILIA = ['pedra', 'pedrada', 'pedral', 'pedrado', 'pedraria']; // 4 vizinhas com as mesmas 5 letras
const ISOLADA = 'astro';
const RARA = 'raridade'; // frequência acima de 5.000 e até 10.000 (aviso)
const LONGE = 'longinqua'; // frequência acima de 10.000 (erro)
const ADJETIVO = 'bonito'; // não é substantivo
const BLOQUEADA = 'verme';
const FIXAS = [...GRUPOS.flat(), ...FAMILIA, ISOLADA, RARA, LONGE, ADJETIVO, BLOQUEADA];

/** Número de 0 a 1 que depende só do texto (FNV-1a). */
function ruido(texto) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h / 4294967295;
}
/** Nome só com letras para o enchimento (w + número em base 26 escrito com letras). */
const nomeDeEnchimento = (n) => `w${[...n.toString(26)].map((c) => (/\d/.test(c) ? String.fromCharCode(113 + Number(c)) : c)).join('')}`;

function montarDados() {
  const palavras = [...FIXAS];
  for (let n = 0; palavras.length < TOTAL; n++) palavras.push(nomeDeEnchimento(n));
  assert.equal(new Set(palavras).size, TOTAL, 'palavras repetidas no enchimento');
  const linhas = palavras.map((p, i) => (p === RARA ? 7000 : p === LONGE ? 12000 : i < FIXAS.length ? (i + 1) * 100 : 20000 + i));
  const classes = palavras.map((p, i) => (p === ADJETIVO ? BIT.ADJ : i < FIXAS.length ? BIT.NOUN : BIT.VERB));
  const m = new Float32Array(TOTAL * DIMS);
  const eixoDe = (p) => {
    const g = GRUPOS.findIndex((lista) => lista.includes(p));
    if (g >= 0) return g;
    if (FAMILIA.includes(p) || p === BLOQUEADA || p === RARA || p === LONGE || p === ADJETIVO) return 5;
    return p === ISOLADA ? 6 : 7;
  };
  palavras.forEach((p, i) => {
    const eixo = eixoDe(p);
    for (let d = 0; d < DIMS; d++) m[i * DIMS + d] = (ruido(`${p}:${d}`) - 0.5) * 0.1;
    m[i * DIMS + eixo] += eixo === 7 ? 1 : 3;
  });
  normalizarVetores(m, TOTAL, DIMS);
  return { versao: 1, palavras, linhas, classes, vetores: m, dims: DIMS };
}
const DADOS = montarDados();
const idDe = (p) => DADOS.palavras.indexOf(p);

// ---------- CSV ----------

const COLUNAS = [...COLUNAS_OBRIGATORIAS, 'nota'];
const csvDe = (linhas) => [COLUNAS.join(','), ...linhas.map((l) => COLUNAS.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');
/** Dias da fila de teste: as 30 primeiras palavras dos grupos, com os temas em rodízio (nunca o mesmo duas vezes seguidas). */
const SECRETAS_30 = [...GRUPOS.flat(), ...FAMILIA].slice(0, 30);
const linhaDoDia = (i, extra = {}) => ({ id: i, dia: i, palavra: SECRETAS_30[i - 1], tema: TEMAS[i % TEMAS.length], revisado: 'sim', nota: '', ...extra });
const dias = (n, mudar = {}) => Array.from({ length: n }, (_, k) => linhaDoDia(k + 1, mudar[k + 1]));

// ---------- Ambiente falso do gancho ----------

const EXEMPLO_PALAVRAS = ['quiabo', 'abobora', 'chuchu'];

/** Arquivos em memória: `lerBinario`, `gravarBinario` e `gravarArquivo` falam com o mesmo Map. */
function ambiente({ csv = csvDe(dias(3)), chave = gerarChave(), modulo = null, exemplo = null, palavrasDoExemplo = EXEMPLO_PALAVRAS, extras = {} } = {}) {
  const arquivos = new Map([
    [`${PASTA_FONTES}/vetores.v1.bin`, Buffer.from(DADOS.vetores.buffer)],
    [`${PASTA_FONTES}/meta.v1.json`, Buffer.from(JSON.stringify({ linhas: DADOS.linhas, classes: DADOS.classes }))],
  ]);
  /** @type {string[]} */
  const logs = [];
  const gravados = new Map();
  const deps = {
    env: chave ? { [VARIAVEL_CHAVE_FILAS]: chave } : {},
    agora: AGORA,
    estreia: null,
    dimensoes: DIMS,
    info: { 0: { total: 72, sha256: 'x' }, 1: { total: TOTAL, sha256: 'y' } },
    palavras: DADOS.palavras,
    palavrasDoExemplo,
    lerBinario: async (c) => (arquivos.has(c) ? Buffer.from(arquivos.get(c)) : null),
    gravarBinario: async (c, d) => { arquivos.set(c, Buffer.from(d)); gravados.set(c, d); },
    lerArquivo: async () => csv,
    lerModulo: async () => modulo,
    gravarArquivo: async (p, c) => { arquivos.set(p, Buffer.from(c)); gravados.set(p, c); },
    carregarExemplo: async () => exemplo,
    log: (m) => logs.push(m),
    ...extras,
  };
  return { deps, arquivos, gravados, logs, chave };
}
async function gerar(argv, opcoes = {}) {
  const amb = ambiente(opcoes);
  const codigo = await executar(['--csv=in.csv', '--saida=saida.js', '--relatorio=rel.md', ...argv], amb.deps);
  return { ...amb, codigo, texto: amb.gravados.get('saida.js'), relatorio: String(amb.gravados.get('rel.md') ?? '') };
}
function decifrarFila(r) {
  const g = (nome) => new RegExp(`${nome}: '([^']+)'`).exec(r.texto)[1];
  return JSON.parse(decifrar({ iv: g('iv'), tag: g('tag'), dados: g('dados') }, r.chave, aadDaFila('termometro')));
}
/** A palavra aparece inteira no texto? (\b não serve: "á" conta como borda, e "Vocabulário" traria "rio".) */
const temPalavra = (texto, p) => new RegExp(`(?<!\\p{L})${p}(?!\\p{L})`, 'u').test(texto);
/** Nenhuma palavra de teste no terminal (D-28). */
const semPalavraNoTerminal = (logs) => {
  const tudo = logs.join('\n');
  for (const p of FIXAS) assert.ok(!temPalavra(tudo, p), `palavra no terminal: ${p}`);
  for (const p of EXEMPLO_PALAVRAS) assert.ok(!tudo.includes(p), 'palavra do exemplo no terminal');
};

// ---------- safetensors ----------

function safetensorsFalso({ linhas = 12, colunas = 8, dtype = 'F32', forma, offsets, nome = 'embeddings', cabecalho } = {}) {
  const cab = cabecalho ?? { [nome]: { dtype, shape: forma ?? [linhas, colunas], data_offsets: offsets ?? [0, linhas * colunas * 4] } };
  const json = Buffer.from(JSON.stringify(cab));
  const tamanho = Buffer.alloc(8);
  tamanho.writeBigUInt64LE(BigInt(json.length));
  const dados = Buffer.alloc(linhas * colunas * 4);
  for (let i = 0; i < linhas * colunas; i++) dados.writeFloatLE(i * 0.5, i * 4);
  return Buffer.concat([tamanho, json, dados]);
}
const ESPERADO = { nome: 'embeddings', linhas: 12, colunas: 8 };

test('safetensors: o cabeçalho certo dá o início dos dados, e a matriz lida bate com os bytes', () => {
  const arq = safetensorsFalso();
  const { inicioDosDados } = lerCabecalho(arq, ESPERADO);
  assert.equal(inicioDosDados, arq.length - 12 * 8 * 4);
  const m = lerMatriz(arq.subarray(inicioDosDados), 12, 8);
  assert.equal(m.length, 96);
  assert.equal(m[0], 0);
  assert.equal(m[95], 47.5);
  exigirLittleEndian();
});

test('safetensors: recusa o que não é F32, a forma errada, a posição inesperada, cabeçalho ruim e início incompleto', () => {
  const recusa = (arq, trecho) => assert.throws(() => lerCabecalho(arq, ESPERADO), (e) => e.message.includes(trecho), trecho);
  recusa(safetensorsFalso({ dtype: 'F16' }), 'F32');
  recusa(safetensorsFalso({ linhas: 12, colunas: 9 }), 'forma');
  recusa(safetensorsFalso({ forma: [13, 8] }), 'forma');
  recusa(safetensorsFalso({ forma: [12, 8, 1] }), 'forma');
  recusa(safetensorsFalso({ nome: 'outra' }), 'não encontrada');
  recusa(safetensorsFalso({ offsets: [4, 12 * 8 * 4 + 4] }), 'posição dos dados');
  recusa(safetensorsFalso({ offsets: [0, 100] }), 'posição dos dados');
  recusa(safetensorsFalso({ cabecalho: [1, 2] }), 'não encontrada');
  recusa(Buffer.from('curto'), 'incompleto');
  recusa(safetensorsFalso().subarray(0, 40), 'cabeçalho incompleto');
  const enorme = Buffer.alloc(16);
  enorme.writeBigUInt64LE(5n * 1024n * 1024n);
  recusa(enorme, 'tamanho do cabeçalho');
  recusa(Buffer.concat([Buffer.from([4, 0, 0, 0, 0, 0, 0, 0]), Buffer.from('{xx}')]), 'não é JSON');
});

test('safetensors: bytes a menos ou a mais que o esperado são recusados (download incompleto)', () => {
  const dados = Buffer.alloc(12 * 8 * 4);
  assert.throws(() => lerMatriz(dados.subarray(0, dados.length - 4), 12, 8), /diferente do esperado/);
  assert.throws(() => lerMatriz(Buffer.concat([dados, Buffer.alloc(4)]), 12, 8), /diferente do esperado/);
  assert.equal(lerMatriz(dados, 12, 8).length, 96);
});

// ---------- download (Range) ----------

const URL_FALSA = 'https://exemplo.test/arquivo';
/** fetch falso: serve `corpo` respeitando o cabeçalho Range, com defeitos opcionais. */
function servidorFalso(corpo, { ignorarRange = false, cortar = 0, redirecionar = null, status = null } = {}) {
  const pedidos = [];
  const fetchFn = async (url, opcoes) => {
    pedidos.push({ url, range: opcoes.headers.range ?? null, ua: opcoes.headers['user-agent'] });
    if (redirecionar && pedidos.length === 1) return new Response(null, { status: 302, headers: { location: redirecionar } });
    if (status) return new Response('x', { status });
    const m = /^bytes=(\d+)-(\d+)$/.exec(opcoes.headers.range ?? '');
    if (!m || ignorarRange) return new Response(corpo, { status: 200 });
    const fatia = corpo.subarray(Number(m[1]), Number(m[2]) + 1);
    return new Response(fatia.subarray(0, fatia.length - cortar), { status: 206 });
  };
  return { fetchFn, pedidos };
}

test('download: pede só a faixa de bytes, com User-Agent genérico, e devolve exatamente esses bytes', async () => {
  const corpo = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
  const { fetchFn, pedidos } = servidorFalso(corpo);
  const r = await baixar(fetchFn, URL_FALSA, { maximo: 2000, faixa: [100, 1099] });
  assert.deepEqual(r, corpo.subarray(100, 1100));
  assert.equal(pedidos[0].range, 'bytes=100-1099');
  assert.ok(!/davyd|hdl|solucoes/i.test(pedidos[0].ua), 'User-Agent sem identificação');
  const inteiro = await baixar(servidorFalso(corpo).fetchFn, URL_FALSA, { maximo: 6000 });
  assert.equal(inteiro.length, 5000);
  assert.equal(BYTES_DO_CABECALHO, 1024);
});

test('download: Range incompleto, servidor que ignora a faixa, só http, redirecionamento para http e arquivo grande são recusados', async () => {
  const corpo = Buffer.alloc(5000, 7);
  await assert.rejects(baixar(servidorFalso(corpo, { cortar: 10 }).fetchFn, URL_FALSA, { maximo: 2000, faixa: [0, 999] }), /incompleto/);
  await assert.rejects(baixar(servidorFalso(corpo, { ignorarRange: true }).fetchFn, URL_FALSA, { maximo: 2000, faixa: [0, 999] }), /ignorou a faixa/);
  await assert.rejects(baixar(servidorFalso(corpo).fetchFn, 'http://exemplo.test/a', { maximo: 2000 }), /https/);
  await assert.rejects(baixar(servidorFalso(corpo, { redirecionar: 'http://exemplo.test/b' }).fetchFn, URL_FALSA, { maximo: 6000 }), /https/);
  await assert.rejects(baixar(servidorFalso(corpo).fetchFn, URL_FALSA, { maximo: 100 }), /grande demais/);
  await assert.rejects(baixar(servidorFalso(corpo).fetchFn, URL_FALSA, { maximo: 100, faixa: [0, 999] }), /grande demais/);
  await assert.rejects(baixar(servidorFalso(corpo, { status: 500 }).fetchFn, URL_FALSA, { maximo: 6000 }), /resposta 500/);
  await assert.rejects(baixar(servidorFalso(corpo).fetchFn, 'nao é endereço', { maximo: 100 }), /inválido/);
  await assert.rejects(baixar(servidorFalso(corpo, { redirecionar: 'https://outro.test/c' }).fetchFn, URL_FALSA, { maximo: 6000 }), /não aceito/);
  const seguiu = servidorFalso(corpo, { redirecionar: 'https://cdn-lfs.huggingface.co/c' });
  assert.equal((await baixar(seguiu.fetchFn, URL_FALSA, { maximo: 6000 })).length, 5000);
  assert.equal(seguiu.pedidos[1].url, 'https://cdn-lfs.huggingface.co/c');
});

test('download: só segue redirecionamento para huggingface.co, *.huggingface.co, *.hf.co e raw.githubusercontent.com, e cancela o corpo do 3xx', async () => {
  for (const h of ['huggingface.co', 'cdn-lfs.huggingface.co', 'cas-bridge.xethub.hf.co', 'raw.githubusercontent.com']) assert.equal(hostAceito(h), true, h);
  for (const h of ['hf.co.exemplo.test', 'xhuggingface.co', 'exemplo.test', 'github.com', 'evilhf.co']) assert.equal(hostAceito(h), false, h);
  let cancelado = 0;
  const pedidos = [];
  const fetchFn = async (url) => {
    pedidos.push(url);
    if (pedidos.length === 1) {
      return { status: 302, ok: false, headers: new Headers({ location: 'https://cas-bridge.xethub.hf.co/x' }), body: { cancel: async () => { cancelado++; } } };
    }
    return new Response(Buffer.alloc(10, 1), { status: 200 });
  };
  assert.equal((await baixar(fetchFn, URL_FALSA, { maximo: 100 })).length, 10);
  assert.equal(cancelado, 1, 'o corpo do redirecionamento foi cancelado');
  const mau = async () => ({ status: 301, headers: new Headers({ location: 'https://exemplo.test/y' }), body: { cancel: async () => { cancelado++; } } });
  await assert.rejects(baixar(mau, URL_FALSA, { maximo: 100 }), /não aceito/);
  assert.equal(cancelado, 2);
});

// ---------- vocabulário ----------

/** vocab.txt de teste: enchimento até 100.100 linhas, com as palavras dadas nas posições dadas. */
function vocabTxt(posicoes) {
  const linhas = Array.from({ length: LEMA_ATE + 100 }, (_, i) => `x${i}`);
  for (const [p, i] of Object.entries(posicoes)) linhas[i] = p;
  return linhas.join('\r\n');
}
const tsv = (...itens) => itens.map(([forma, lema, tracos = 'Gender=Masc']) => `${forma}\t${lema}\t${tracos}`).join('\n');

test('vocabulário: os filtros da seção 2.5 (classe, Foreign, só letras, antes do Acordo, formas e linhas, bloqueio)', () => {
  const vocab = vocabTxt({
    casa: 10, casas: 11, pão: 12, pães: 13, país: 20, pais: 30, comer: 40, comemos: 41, bonito: 50, bonita: 51, Fulano: 60, 'guarda-chuva': 61,
    idéia: 70, vôo: 71, lingüiça: 72, mouse: 80, quase: FORMA_ATE - 1, tardias: FORMA_ATE + 1, tardia: 5000, limite: LEMA_ATE - 1, limites: 90,
    distante: LEMA_ATE, distantes: 91, verme: 100, vermes: 101, a: 110, justo: 120, justa: 121, eletrico: 130, sal: 140, sais: 141,
  });
  const lista = {
    NOUN: tsv(
      ['casas', 'casa'], ['pães', 'pão'], ['país', 'país'], ['pais', 'pais'], ['Fulano', 'Fulano'], ['guarda-chuva', 'guarda-chuva'],
      ['idéia', 'idéia'], ['vôo', 'vôo'], ['lingüiça', 'lingüiça'], ['mouse', 'mouse', 'Foreign=Yes'], ['quase', 'quase'], ['tardias', 'tardia'],
      ['limites', 'limite'], ['distantes', 'distante'], ['vermes', 'verme'], ['a', 'a'], ['justa', 'justo'], ['ausentes', 'ausente'], ['sais', 'sal'],
    ),
    ADJ: tsv(['bonita', 'bonito'], ['justa', 'justo'], ['elétrico', 'eletrico']),
    VERB: tsv(['comemos', 'comer']),
  };
  const r = montarVocabulario(lista, vocab);
  // TM-03: ordem da chave sem acento; na mesma chave, a mais frequente (menor linha) primeiro.
  assert.deepEqual(r.palavras, ['bonito', 'casa', 'comer', 'justo', 'limite', 'país', 'pais', 'pão', 'quase', 'sal']);
  assert.deepEqual(r.linhas, [50, 10, 40, 120, LEMA_ATE - 1, 20, 30, 12, FORMA_ATE - 1, 140]);
  const classeDe = (p) => r.classes[r.palavras.indexOf(p)];
  assert.equal(classeDe('casa'), BIT.NOUN);
  assert.equal(classeDe('bonito'), BIT.ADJ);
  assert.equal(classeDe('comer'), BIT.VERB);
  assert.equal(classeDe('justo'), BIT.NOUN | BIT.ADJ, 'uma palavra pode ter mais de uma classe');
  assert.deepEqual(r.contagem, { NOUN: 8, ADJ: 2, VERB: 1 });
  // Fora, cada um pelo seu motivo: maiúscula, hífen, grafia antiga, Foreign=Yes, forma depois de 40.000 (tardia),
  // lema na linha 100.000 (distante), bloqueada (verme), uma letra (a), sem linha (ausente), sem forma conhecida (eletrico)
  for (const fora of ['Fulano', 'guarda-chuva', 'idéia', 'vôo', 'lingüiça', 'mouse', 'tardia', 'distante', 'verme', 'a', 'ausente', 'eletrico']) {
    assert.ok(!r.palavras.includes(fora), fora);
  }
  assert.equal(estaBloqueada('verme'), true);
});

test('vocabulário: a chave sem acento, o SHA-256 e a recusa de caractere inesperado no módulo gerado', () => {
  assert.equal(chaveSemAcento('lençol'), 'lencol');
  assert.equal(chaveSemAcento('avião'), 'aviao');
  const palavras = ['abelha', 'pão', 'ônibus'];
  assert.equal(sha256Das(palavras), sha256Das(['abelha', 'pão', 'ônibus']));
  assert.notEqual(sha256Das(palavras), sha256Das(['abelha', 'pão']));
  assert.match(sha256Das(palavras), /^[0-9a-f]{64}$/);
  for (const ruim of ['a-b', 'a b', 'a`b', 'a${b}', 'a1', 'a\nb', '']) {
    assert.throws(() => moduloDoVocabulario({ versao: 1, palavras: ['bom', ruim], licencas: 'x' }), /caractere inesperado/, JSON.stringify(ruim));
  }
});

test('vocabulário: o módulo gerado importa de volta com as mesmas palavras e as licenças; o de informações também', async () => {
  const palavras = ['abelha', 'pão', 'ônibus'];
  const licencas = `${CREDITO_MODELO}\n\n${AVISO_MIT}`;
  const texto = moduloDoVocabulario({ versao: 2, palavras, licencas });
  const importado = await importar(texto);
  assert.deepEqual(importado.default, palavras);
  assert.equal(importado.LICENCAS, licencas);
  assert.match(texto, /^\/\/ @ts-check/);
  assert.ok(LICENCAS.includes('CC BY 4.0') && LICENCAS.includes('MIT License'));
  const lido = await importar(moduloDeInfo({ 1: { total: 10, sha256: 'b'.repeat(64) }, 0: { total: 3, sha256: 'a'.repeat(64) } }));
  assert.deepEqual(Object.entries(lido.VOCABULARIOS).map(([v, d]) => [Number(v), d.total]), [[0, 3], [1, 10]]);
  assert.ok(Object.isFrozen(lido.VOCABULARIOS));
});

test('o vocabulário v1 publicado e o arquivo de informações são exatamente o que o gerador escreve (nada editado à mão)', () => {
  assert.equal(normal(moduloDoVocabulario({ versao: 1, palavras: PALAVRAS_V1, licencas: LICENCAS_V1 })), normal(lerDoRepositorio('src/jogos/termometro/vocabulario.v1.gerado.js')));
  assert.equal(LICENCAS_V1, LICENCAS);
  assert.equal(normal(moduloDeInfo(VOCABULARIOS)), normal(lerDoRepositorio(ARQUIVO_INFO)));
});

// ---------- --atualizar-modelo, com tudo falso ----------

const LINHAS_FALSAS = 100;
const MODELO_LINHAS = 120;
function fontesFalsas() {
  const pal = {
    casa: 3, casas: 4, mesa: 5, mesas: 6, bonito: 7, bonita: 8, comer: 9, comemos: 10, idéia: 11, mouse: 12, rio: 13, rios: 14,
  };
  const vocab = Array.from({ length: LINHAS_FALSAS }, (_, i) => `x${i}`);
  for (const [p, i] of Object.entries(pal)) vocab[i] = p;
  return {
    'NOUN.tsv': tsv(['casas', 'casa'], ['mesas', 'mesa'], ['idéia', 'idéia'], ['mouse', 'mouse', 'Foreign=Yes'], ['rios', 'rio']),
    'ADJ.tsv': tsv(['bonita', 'bonito']),
    'VERB.tsv': tsv(['comemos', 'comer']),
    'vocab.txt': vocab.join('\n'),
    matriz: safetensorsFalso({ linhas: MODELO_LINHAS, colunas: DIMS }),
  };
}
function redeFalsa(fontes, { cortar = 0 } = {}) {
  const pedidos = [];
  const fetchFn = async (url, opcoes) => {
    pedidos.push(url);
    assert.ok(url.startsWith('https://exemplo.test/'));
    const nome = url.slice('https://exemplo.test/'.length);
    if (nome === 'embeddings.safetensors') {
      const m = /^bytes=(\d+)-(\d+)$/.exec(opcoes.headers.range);
      const fatia = fontes.matriz.subarray(Number(m[1]), Number(m[2]) + 1);
      return new Response(fatia.subarray(0, fatia.length - cortar), { status: 206 });
    }
    return new Response(fontes[nome], { status: 200 });
  };
  return { fetchFn, pedidos };
}
const ARQUIVOS_FALSOS = ['NOUN.tsv', 'ADJ.tsv', 'VERB.tsv', 'vocab.txt'].map((arquivo) => ({ arquivo, url: `https://exemplo.test/${arquivo}`, maximo: 1024 * 1024 }));
const depsDoModelo = { linhasDoModelo: MODELO_LINHAS, linhasBaixadas: LINHAS_FALSAS, dimensoes: DIMS, minimoDePalavras: 1, urlMatriz: 'https://exemplo.test/embeddings.safetensors', arquivosDeTexto: ARQUIVOS_FALSOS };
const naoVaiParaARede = () => { throw new Error('rede proibida'); };

test('--atualizar-modelo: baixa, monta o vocabulário v1 e os vetores normalizados, e o terminal só mostra contagens', async () => {
  const rede = redeFalsa(fontesFalsas());
  const amb = ambiente({ extras: { ...depsDoModelo, info: {}, fetchFn: rede.fetchFn } });
  const codigo = await executar(['--atualizar-modelo'], amb.deps);
  assert.equal(codigo, 0, amb.logs.join('\n'));
  assert.equal(rede.pedidos.length, 6, '4 arquivos de texto + cabeçalho + matriz');
  const palavras = (await importar(amb.gravados.get('src/jogos/termometro/vocabulario.v1.gerado.js'))).default;
  assert.deepEqual(palavras, ['bonito', 'casa', 'comer', 'mesa', 'rio']);
  const info = await importar(amb.gravados.get(ARQUIVO_INFO));
  assert.equal(info.VOCABULARIOS[1].total, 5);
  assert.equal(info.VOCABULARIOS[1].sha256, sha256Das(palavras));
  const vetores = new Float32Array(new Uint8Array(amb.gravados.get(`${PASTA_FONTES}/vetores.v1.bin`)).buffer);
  assert.equal(vetores.length, 5 * DIMS);
  for (let i = 0; i < 5; i++) {
    let n = 0;
    for (let d = 0; d < DIMS; d++) n += vetores[i * DIMS + d] ** 2;
    assert.ok(Math.abs(n - 1) < 1e-4, `vetor ${i} não está normalizado`);
  }
  const meta = JSON.parse(amb.gravados.get(`${PASTA_FONTES}/meta.v1.json`).toString());
  assert.deepEqual(meta.linhas, [7, 3, 9, 5, 13], 'linha de cada palavra na matriz');
  assert.ok(amb.logs.some((l) => /5 palavras/.test(l)));
  for (const p of palavras) assert.ok(!temPalavra(amb.logs.join('\n'), p), `palavra no terminal: ${p}`);
});

test('--atualizar-modelo: Range incompleto, matriz de forma errada e vocabulário pequeno demais são recusados sem gravar vocabulário', async () => {
  const fontes = fontesFalsas();
  const incompleto = ambiente({ extras: { ...depsDoModelo, info: {}, fetchFn: redeFalsa(fontes, { cortar: 8 }).fetchFn } });
  assert.equal(await executar(['--atualizar-modelo'], incompleto.deps), 1);
  assert.ok(incompleto.logs.some((l) => /incompleto/.test(l)));
  assert.ok(![...incompleto.gravados.keys()].some((c) => c.includes('vocabulario.v')), 'nada de vocabulário gravado');

  const errada = ambiente({ extras: { ...depsDoModelo, info: {}, fetchFn: redeFalsa({ ...fontes, matriz: safetensorsFalso({ linhas: MODELO_LINHAS, colunas: 9 }) }).fetchFn } });
  assert.equal(await executar(['--atualizar-modelo'], errada.deps), 1);
  assert.ok(errada.logs.some((l) => /forma da matriz/.test(l)));
  assert.ok(![...errada.gravados.keys()].some((c) => c.includes('vocabulario.v')));

  const pequeno = ambiente({ extras: { ...depsDoModelo, minimoDePalavras: 50, info: {}, fetchFn: redeFalsa(fontes).fetchFn } });
  assert.equal(await executar(['--atualizar-modelo'], pequeno.deps), 1);
  assert.ok(pequeno.logs.some((l) => /pequeno demais/.test(l)));
  assert.ok(![...pequeno.gravados.keys()].some((c) => c.includes('vocabulario.v')));
});

test('--atualizar-modelo --sem-baixar: sem os arquivos em fontes/ avisa e para; com eles usa o que há, sem rede', async () => {
  const sem = ambiente({ extras: { ...depsDoModelo, info: {}, fetchFn: naoVaiParaARede } });
  assert.equal(await executar(['--atualizar-modelo', '--sem-baixar'], sem.deps), 1);
  assert.ok(sem.logs.some((l) => /Faltam arquivos/.test(l)));

  const fontes = fontesFalsas();
  const com = ambiente({ extras: { ...depsDoModelo, info: {}, fetchFn: naoVaiParaARede } });
  for (const c of ['NOUN', 'ADJ', 'VERB']) com.arquivos.set(`${PASTA_FONTES}/${c}.tsv`, Buffer.from(fontes[`${c}.tsv`]));
  com.arquivos.set(`${PASTA_FONTES}/vocab.txt`, Buffer.from(fontes['vocab.txt']));
  const { inicioDosDados } = lerCabecalho(fontes.matriz, { nome: 'embeddings', linhas: MODELO_LINHAS, colunas: DIMS });
  com.arquivos.set(`${PASTA_FONTES}/vetores-brutos.f32`, fontes.matriz.subarray(inicioDosDados, inicioDosDados + LINHAS_FALSAS * DIMS * 4));
  assert.equal(await executar(['--atualizar-modelo', '--sem-baixar'], com.deps), 0, com.logs.join('\n'));
});

/** Módulo cifrado de uma fila real com um dia por vocabulário citado. */
const filaRealCom = (chave, ...vocabs) => ({
  versao: 1, formato: 'cifrado', jogo: 'termometro', inicio: '2099-01-01', geradoEm: '2026-12-04T12:00:00.000Z', totalDias: vocabs.length,
  cifra: cifrar(JSON.stringify({ dias: vocabs.map((vocab, i) => ({ dia: i + 1, vocab, ranking: 'AAAA' })) }), chave, aadDaFila('termometro')),
});

test('--atualizar-modelo recusa trocar o v1 publicado (SHA-256 diferente); com a mesma lista repete a v1; --nova-versao cria a v2', async () => {
  const fontes = fontesFalsas();
  const primeiro = ambiente({ extras: { ...depsDoModelo, info: {}, fetchFn: redeFalsa(fontes).fetchFn } });
  assert.equal(await executar(['--atualizar-modelo'], primeiro.deps), 0);
  const v1 = (await importar(primeiro.gravados.get(ARQUIVO_INFO))).VOCABULARIOS[1];

  const mesma = ambiente({ extras: { ...depsDoModelo, info: { 1: v1 }, fetchFn: redeFalsa(fontes).fetchFn } });
  assert.equal(await executar(['--atualizar-modelo'], mesma.deps), 0, 'mesma lista: continua a v1');
  assert.ok(mesma.gravados.has('src/jogos/termometro/vocabulario.v1.gerado.js'));

  const outra = { ...fontes, 'NOUN.tsv': `${fontes['NOUN.tsv']}\n${tsv(['sois', 'sol'])}`, 'vocab.txt': fontes['vocab.txt'].replace('x20', 'sol').replace('x21', 'sois') };
  const recusa = ambiente({ extras: { ...depsDoModelo, info: { 1: v1 }, fetchFn: redeFalsa(outra).fetchFn } });
  const chaveDaFila = recusa.chave;
  recusa.deps.lerModulo = async () => filaRealCom(chaveDaFila, 0, 1);
  assert.equal(await executar(['--atualizar-modelo'], recusa.deps), 1);
  assert.ok(recusa.logs.some((l) => /já foi publicado/.test(l) && /SHA-256 diferente/.test(l) && /--nova-versao/.test(l)));
  assert.ok(![...recusa.gravados.keys()].some((c) => c.includes('vocabulario.v') || c === ARQUIVO_INFO), 'nada gravado na recusa');

  const nova = ambiente({ extras: { ...depsDoModelo, info: { 1: v1 }, fetchFn: redeFalsa(outra).fetchFn } });
  nova.deps.lerModulo = async () => filaRealCom(nova.chave, 1);
  assert.equal(await executar(['--atualizar-modelo', '--nova-versao'], nova.deps), 0);
  assert.ok(nova.gravados.has('src/jogos/termometro/vocabulario.v2.gerado.js'));
  assert.ok(nova.gravados.has(`${PASTA_FONTES}/vetores.v2.bin`));
  assert.ok(nova.logs.some((l) => /Vocabulário v2/.test(l)));
  const info = await importar(nova.gravados.get(ARQUIVO_INFO));
  assert.deepEqual(Object.keys(info.VOCABULARIOS), ['1', '2'], 'a v1 continua no arquivo de informações');
});

test('--atualizar-modelo troca a última versão enquanto nenhuma fila real a usa (fila ausente ou de outra versão); recusa com fila real que a usa ou sem chave', async () => {
  const fontes = fontesFalsas();
  const primeiro = ambiente({ extras: { ...depsDoModelo, info: {}, fetchFn: redeFalsa(fontes).fetchFn } });
  assert.equal(await executar(['--atualizar-modelo'], primeiro.deps), 0);
  const v1 = (await importar(primeiro.gravados.get(ARQUIVO_INFO))).VOCABULARIOS[1];
  const outra = { ...fontes, 'NOUN.tsv': `${fontes['NOUN.tsv']}\n${tsv(['sois', 'sol'])}`, 'vocab.txt': fontes['vocab.txt'].replace('x20', 'sol').replace('x21', 'sois') };
  const tentar = async (lerModulo, { chave = true } = {}) => {
    const amb = ambiente({ chave: chave ? undefined : null, extras: { ...depsDoModelo, info: { 1: v1 }, fetchFn: redeFalsa(outra).fetchFn } });
    if (lerModulo) amb.deps.lerModulo = lerModulo(amb.chave);
    amb.codigo = await executar(['--atualizar-modelo'], amb.deps);
    return amb;
  };
  const semFila = await tentar(null);
  assert.equal(semFila.codigo, 0, semFila.logs.join('\n'));
  assert.ok(semFila.gravados.has('src/jogos/termometro/vocabulario.v1.gerado.js'), 'a v1 foi substituída');
  assert.ok(!semFila.gravados.has('src/jogos/termometro/vocabulario.v2.gerado.js'));
  const novaInfo = await importar(semFila.gravados.get(ARQUIVO_INFO));
  assert.deepEqual(Object.keys(novaInfo.VOCABULARIOS), ['1']);
  assert.notEqual(novaInfo.VOCABULARIOS[1].sha256, v1.sha256);
  assert.ok(semFila.logs.some((l) => /Nenhuma fila real usa/.test(l)));

  const deOutraVersao = await tentar((chave) => async () => filaRealCom(chave, 0, 0));
  assert.equal(deOutraVersao.codigo, 0, 'fila real só com dias de outra versão: permite');

  const usando = await tentar((chave) => async () => filaRealCom(chave, 1, 1));
  assert.equal(usando.codigo, 1);
  assert.ok(usando.logs.some((l) => /já foi publicado/.test(l)));
  assert.ok(![...usando.gravados.keys()].some((c) => c.includes('vocabulario.v')));

  const semChave = await tentar((chave) => async () => filaRealCom(chave, 0), { chave: false });
  assert.equal(semChave.codigo, 1, 'fila real e sem chave: não dá para conferir, recusa');
  const chaveErrada = await tentar(() => async () => filaRealCom(gerarChave(), 0));
  assert.equal(chaveErrada.codigo, 1, 'chave que não abre a fila: recusa');
});

// ---------- ranking ----------

test('ranking: a secreta é a posição 1, as posições formam uma permutação e a ordem segue o cosseno', () => {
  for (const p of ['abelha', 'pedra', ISOLADA, 'sofa']) {
    const s = idDe(p);
    const r = rankingDoDia(DADOS.vetores, TOTAL, DIMS, s);
    assert.equal(r.posicao[s], 1);
    assert.equal(r.ordem[0], s);
    const posicao = decodificarRanking(r.ranking, TOTAL);
    assert.ok(posicao, 'permutação completa de 1 a total');
    assert.deepEqual([...posicao], [...r.posicao]);
    // ordem conferida à parte: cosseno calculado aqui, sem usar a função
    let anterior = Infinity;
    for (let k = 1; k < TOTAL; k++) {
      const id = r.ordem[k];
      let sim = 0;
      for (let d = 0; d < DIMS; d++) sim += DADOS.vetores[s * DIMS + d] * DADOS.vetores[id * DIMS + d];
      assert.ok(sim <= anterior + 1e-9, `posição ${k + 1} mais parecida que a anterior`);
      anterior = sim;
    }
    assert.equal(new Set(r.ordem).size, TOTAL);
  }
  const r = rankingDoDia(DADOS.vetores, TOTAL, DIMS, idDe('abelha'));
  for (const p of GRUPOS[0].filter((x) => x !== 'abelha')) assert.ok(r.posicao[idDe(p)] <= 8, `${p} do mesmo grupo fica nas primeiras posições`);
});

test('ranking: empate pelo menor id, secreta primeiro mesmo com vetor repetido, e secreta fora do vocabulário lança erro', () => {
  const m = normalizarVetores(Float32Array.from([1, 0, 1, 0, 1, 0, 0, 1, 1, 0]), 5, 2);
  const r = rankingDoDia(m, 5, 2, 3);
  assert.equal(r.ordem[0], 3);
  assert.deepEqual([...r.ordem].slice(1), [0, 1, 2, 4], 'ids parecidos em ordem de id');
  assert.equal(r.posicao[3], 1);
  const igual = rankingDoDia(normalizarVetores(Float32Array.from([1, 0, 1, 0]), 2, 2), 2, 2, 1);
  assert.equal(igual.ordem[0], 1, 'vetor repetido não tira a secreta da posição 1');
  for (const ruim of [-1, 5, 1.5, NaN]) assert.throws(() => rankingDoDia(m, 5, 2, ruim), /fora do vocabulário/);
});

test('ranking: normalizarVetores deixa comprimento 1 e linha nula continua nula', () => {
  const m = normalizarVetores(Float32Array.from([3, 4, 0, 0, 0, 2]), 3, 2);
  assert.ok(Math.abs(m[0] - 0.6) < 1e-6 && Math.abs(m[1] - 0.8) < 1e-6);
  assert.deepEqual([m[2], m[3]], [0, 0]);
  assert.equal(m[5], 1);
});

// ---------- CSV e regras da fila ----------

test('csv: cabeçalho com coluna a menos ou a mais é recusado, e o texto lido vira números, vazio e minúsculas', () => {
  assert.ok(lerLinhas('id,dia,palavra,tema\n1,1,casa,casa').erros[0].includes('revisado'));
  assert.ok(lerLinhas(`${COLUNAS.join(',')},extra\n`).erros[0].includes('extra'));
  const { linhas, erros } = lerLinhas(`${COLUNAS.join(',')}\n7,,Casa ,Comida,SIM,\n`);
  assert.deepEqual(erros, []);
  assert.deepEqual(linhas[0], { numero: 2, id: 7, dia: null, palavra: 'Casa', tema: 'comida', revisado: 'sim', nota: '' });
});

const validar = (l, modo = 'parcial') => validarLinhas(lerLinhas(csvDe(l)).linhas, { modo }, DADOS);

test('csv: palavra e tema em NFD são normalizados para NFC e a palavra passa na validação', () => {
  const acentuada = 'jaboticabé'; // palavra de teste, só neste vocabulário falso
  const tema = 'profissões';
  assert.notEqual(acentuada.normalize('NFD'), acentuada);
  assert.notEqual(tema.normalize('NFD'), tema);
  const { linhas } = lerLinhas(`${COLUNAS.join(',')}\n1,1,${acentuada.normalize('NFD')},${tema.normalize('NFD')},sim,\n`);
  assert.equal(linhas[0].palavra, acentuada);
  assert.equal(linhas[0].tema, tema);
  const dados = { ...DADOS, palavras: [...DADOS.palavras.slice(0, -1), acentuada] };
  const idDaAcentuada = dados.palavras.length - 1;
  dados.linhas = DADOS.linhas.map((l, i) => (i === idDaAcentuada ? 100 : l));
  dados.classes = DADOS.classes.map((c, i) => (i === idDaAcentuada ? BIT.NOUN : c));
  assert.deepEqual(validarLinhas(linhas, { modo: 'parcial' }, dados).erros, []);
});

test('regras do CSV: cada erro cita linha e coluna, nunca o valor', () => {
  const casos = {
    'palavra que não está no vocabulário': [{ palavra: 'palavraquenaoexiste' }, 'palavra'],
    'palavra com forma errada (precisa ser exata)': [{ palavra: 'ABELHA' }, 'palavra'],
    'adjetivo (não é substantivo)': [{ palavra: ADJETIVO }, 'palavra'],
    'frequência acima de 10.000': [{ palavra: LONGE }, 'palavra'],
    'palavra bloqueada': [{ palavra: BLOQUEADA }, 'palavra'],
    'tema inválido': [{ tema: 'assunto' }, 'tema'],
    'revisado inválido': [{ revisado: 'talvez' }, 'revisado'],
    'id zero': [{ id: 0 }, 'id'],
    'id decimal': [{ id: '1.5' }, 'id'],
    'dia 401': [{ dia: 401 }, 'dia'],
    'dia 0': [{ dia: 0 }, 'dia'],
    'dia que não é número': [{ dia: 'ontem' }, 'dia'],
  };
  for (const [nome, [mudanca, coluna]] of Object.entries(casos)) {
    const r = validar([linhaDoDia(1, mudanca)]);
    assert.ok(r.erros.length >= 1, nome);
    assert.ok(r.erros.every((e) => new RegExp(`^linha 2, coluna ${coluna}: `).test(e)), `${nome}: ${r.erros}`);
    const valor = String(Object.values(mudanca)[0]);
    if (valor.length > 4) assert.ok(!r.erros.join('\n').includes(valor), `${nome}: o erro citou o valor`);
  }
});

test('regras do CSV: repetidos (id, dia, palavra) e o mesmo tema em 2 dias seguidos são erros', () => {
  assert.deepEqual(validar([linhaDoDia(1), linhaDoDia(2, { id: 1 })]).erros, ['linha 3, coluna id: repetido (já na linha 2)']);
  assert.deepEqual(validar([linhaDoDia(1), linhaDoDia(2, { dia: 1 })]).erros, ['linha 3, coluna dia: dia 1 repetido (já na linha 2)']);
  assert.deepEqual(validar([linhaDoDia(1), linhaDoDia(2, { palavra: SECRETAS_30[0] })]).erros, ['linha 3, coluna palavra: repetida (já na linha 2)']);
  assert.deepEqual(validar([linhaDoDia(1, { tema: 'comida' }), linhaDoDia(2, { tema: 'comida' })]).erros, ['linha 3, coluna tema: o mesmo tema do dia anterior']);
  assert.deepEqual(validar([linhaDoDia(1, { tema: 'comida' }), linhaDoDia(2, { tema: 'casa' }), linhaDoDia(3, { tema: 'comida' })]).erros, []);
  assert.deepEqual(validar([linhaDoDia(1, { tema: 'comida' }), linhaDoDia(2, { dia: '', tema: 'comida' })]).erros, [], 'reserva (sem dia) não conta como dia seguinte');
});

test('regras do CSV: modo final exige tudo revisado, 30 dias e nenhuma lacuna; rascunho aceita fila curta', () => {
  assert.deepEqual(validar(dias(3)).erros, []);
  assert.ok(validar(dias(3), 'final').erros.some((e) => /modo final: a fila tem 3 dias e precisa de pelo menos 30/.test(e)));
  assert.deepEqual(validar(dias(30), 'final').erros, []);
  assert.ok(validar(dias(30, { 4: { revisado: 'nao' } }), 'final').erros.some((e) => /^linha 5, coluna revisado: linha não revisada/.test(e)));
  assert.deepEqual(validar(dias(3, { 2: { revisado: 'nao' } })).erros, [], 'no rascunho, não revisado passa');
  const lacuna = validar([...dias(29), linhaDoDia(31, { id: 40, dia: 31, palavra: SECRETAS_30[29] })], 'final');
  assert.ok(lacuna.erros.some((e) => /faltam os dias: 30/.test(e)));
  assert.ok(validarLinhas([], { modo: 'parcial' }, null).erros[0].includes('vocabulário não encontrado'));
});

test('regras do CSV: palavra pouco comum é aviso; o mesmo tema mais de 5 vezes nos 30 dias também', () => {
  const pouco = validar([linhaDoDia(1, { palavra: RARA })]);
  assert.deepEqual(pouco.erros, []);
  assert.deepEqual(pouco.avisos, ['linha 2, coluna palavra: pouco comum (acima da posição 5.000 de frequência)']);
  const muitos = dias(30);
  muitos.forEach((l, i) => { l.tema = i % 2 ? 'comida' : TEMAS[2 + (i % 12)]; });
  const r = validar(muitos);
  assert.deepEqual(r.erros, []);
  assert.ok(r.avisos.some((a) => /o tema "comida" aparece 15 vezes/.test(a)));
  assert.deepEqual(validar(dias(3)).avisos, []);
});

// ---------- Geração da fila ----------

test('geração em rascunho: a fila sai cifrada, sem a palavra, com a secreta na posição 1 e cada dia uma permutação completa', async () => {
  const r = await gerar(['--rascunho'], { csv: csvDe(dias(5)) });
  assert.equal(r.codigo, 0, r.logs.join('\n'));
  const fila = decifrarFila(r);
  assert.equal(fila.rascunho, true);
  assert.equal(fila.jogo, 'termometro');
  assert.equal(fila.dias.length, 5);
  fila.dias.forEach((d, i) => {
    assert.deepEqual(Object.keys(d).sort(), ['dia', 'ranking', 'vocab']);
    assert.equal(d.dia, i + 1);
    assert.equal(d.vocab, 1);
    const posicao = decodificarRanking(d.ranking, TOTAL);
    assert.ok(posicao, `dia ${d.dia}: permutação de 1 a ${TOTAL}`);
    assert.equal(posicao.indexOf(1), idDe(SECRETAS_30[i]), 'a secreta é a posição 1');
  });
  assert.equal(validarFila(fila, { modo: 'parcial' }).ok, true);
  const textoDaFila = JSON.stringify(fila);
  for (const p of FIXAS) assert.ok(!textoDaFila.includes(`"${p}"`), 'a palavra não vai na fila');
  assert.ok(!r.texto.includes(fila.dias[0].ranking.slice(0, 24)), 'e o ranking não aparece em texto no módulo');
  semPalavraNoTerminal(r.logs);
  assert.ok(r.logs.some((l) => /Fila \(rascunho, cifrada\)/.test(l) && /5 dias/.test(l)));
});

test('geração final de 30 dias: passa em validarFila no modo final', async () => {
  const r = await gerar([], { csv: csvDe(dias(30)) });
  assert.equal(r.codigo, 0, r.relatorio.slice(0, 400));
  const fila = decifrarFila(r);
  assert.equal(fila.rascunho, false);
  assert.equal(fila.dias.length, 30);
  assert.deepEqual(validarFila(fila, { modo: 'final' }), { ok: true, erros: [] });
  semPalavraNoTerminal(r.logs);
});

test('avisos do relatório: vizinhos fracos, fácil por derivação e pouco comum; dia normal não tem aviso; o terminal só conta', async () => {
  const csv = csvDe([
    linhaDoDia(1, { palavra: 'abelha', tema: 'animais' }),
    linhaDoDia(2, { palavra: ISOLADA, tema: 'natureza' }),
    linhaDoDia(3, { palavra: 'pedra', tema: 'objetos' }),
    linhaDoDia(4, { palavra: RARA, tema: 'casa' }),
  ]);
  const r = await gerar(['--rascunho'], { csv });
  assert.equal(r.codigo, 0, r.logs.join('\n'));
  const avisos = r.relatorio.split('## Avisos')[1]?.split('## Dias')[0] ?? '';
  assert.match(avisos, /dia 2: vizinhos fracos \(a posição 2 tem similaridade -?\d\.\d\d, abaixo de 0\.4\)/);
  assert.match(avisos, /dia 3: fácil por derivação/);
  assert.match(avisos, /linha 5, coluna palavra: pouco comum/);
  assert.equal((avisos.match(/pouco comum/g) ?? []).length, 1, 'o aviso não se repete');
  assert.ok(!/dia 1:/.test(avisos), 'o dia normal não tem aviso');
  assert.ok(!/dia 2: (fácil|pouco)/.test(avisos));
  // O relatório (só no arquivo) traz a palavra e os 30 vizinhos com a similaridade.
  assert.match(r.relatorio, /Palavra: abelha · tema animais/);
  assert.equal((/Vizinhos: (.*)/.exec(r.relatorio)[1].match(/\(-?\d\.\d\d\)/g) ?? []).length, 30);
  assert.ok(r.logs.some((l) => /3 aviso\(s\) no relatório/.test(l)));
  assert.ok(!r.logs.join('\n').includes('vizinhos fracos'), 'o terminal não repete o aviso');
  semPalavraNoTerminal(r.logs);
});

test('erros do CSV impedem a fila: sai 1, não grava o módulo, o relatório cita linha e coluna e o terminal não mostra a palavra', async () => {
  const csv = csvDe(dias(3, { 2: { tema: dias(3)[0].tema }, 3: { palavra: ADJETIVO } }));
  const r = await gerar(['--rascunho'], { csv });
  assert.equal(r.codigo, 1);
  assert.equal(r.texto, undefined, 'o módulo não foi gravado');
  assert.match(r.relatorio, /linha 3, coluna tema: o mesmo tema do dia anterior/);
  assert.match(r.relatorio, /linha 4, coluna palavra: deve ser substantivo/);
  assert.ok(!r.relatorio.includes(ADJETIVO), 'o relatório de erros não repete a palavra');
  semPalavraNoTerminal(r.logs);
});

test('palavra da fila de exemplo é recusada: o mesmo item num dia real impede a fila', async () => {
  const exemplo = { fila: { dias: [{ dia: 1, vocab: 0, ranking: codificarRanking([1, 2, 3]) }] } }; // a secreta do exemplo é a 1ª palavra
  const coincide = await gerar(['--rascunho'], { csv: csvDe(dias(2)), exemplo, palavrasDoExemplo: ['abelha', 'borboleta', 'cigarra'] });
  assert.equal(coincide.codigo, 1);
  assert.match(coincide.relatorio, /dia 1: repete item da fila de exemplo pública/);
  assert.equal(coincide.texto, undefined);
  semPalavraNoTerminal(coincide.logs);
  const diferente = await gerar(['--rascunho'], { csv: csvDe(dias(2)), exemplo });
  assert.equal(diferente.codigo, 0, 'sem coincidência, tudo certo');
});

test('itensDoDia lança erro sem conteúdo (só o número do dia) quando a lista do vocab do dia não está disponível', () => {
  const jogo = criarJogo({ dados: DADOS, palavrasDe: () => null });
  const dia = { dia: 7, vocab: 5, ranking: 'AAAA' };
  assert.throws(() => jogo.itensDoDia(dia), (e) => /dia 7/.test(e.message) && !/AAAA/.test(e.message));
  const comLista = criarJogo({ dados: DADOS, palavrasDe: (v) => (v === 5 ? ['a', 'b', 'c'] : null) });
  assert.deepEqual(comLista.itensDoDia({ dia: 1, vocab: 5, ranking: codificarRanking([2, 1, 3]) }), ['palavra:b']);
  assert.deepEqual(jogo.itensDoDia({ dia: 1, vocab: 1, ranking: codificarRanking(DADOS.palavras.map((_, i) => (i === idDe('mesa') ? 1 : i + (i < idDe('mesa') ? 2 : 1)))) }), ['palavra:mesa']);
});

test('lerExemplo: devolve null só quando o arquivo não existe e lança nos outros erros', async () => {
  assert.equal(await lerExemplo({ importarExemplo: async () => { throw Object.assign(new Error('x'), { code: 'ERR_MODULE_NOT_FOUND' }); } }), null);
  assert.equal(await lerExemplo({ importarExemplo: async () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); } }), null);
  await assert.rejects(lerExemplo({ importarExemplo: async () => { throw new SyntaxError('quebrado'); } }), /quebrado/);
  assert.deepEqual(await lerExemplo({ importarExemplo: async () => ({ default: ['a'] }) }), ['a']);
  assert.deepEqual(await lerExemplo({ palavrasDoExemplo: ['b'] }), ['b']);
});

test('combinações recusadas: --estreia=, --exemplo e --atualizar-modelo não se misturam entre si nem com --saida=, --csv= ou --relatorio=', async () => {
  const combos = [
    ['--estreia=2027-01-10', '--exemplo'], ['--exemplo', '--atualizar-modelo'], ['--estreia=2027-01-10', '--atualizar-modelo'],
    ['--exemplo', '--saida=x.js'], ['--atualizar-modelo', '--csv=x.csv'], ['--estreia=2027-01-10', '--relatorio=x.md'],
  ];
  for (const argv of combos) {
    const amb = ambiente({ extras: { fetchFn: naoVaiParaARede } });
    assert.equal(await executar(argv, amb.deps), 1, argv.join(' '));
    assert.equal(amb.gravados.size, 0, 'nada gravado');
    assert.equal(amb.logs.length, 1);
    assert.ok(amb.logs[0].length < 200);
  }
});

test('sem a chave das filas o script recusa e não grava nada', async () => {
  const r = await gerar(['--rascunho'], { chave: null });
  assert.equal(r.codigo, 1);
  assert.equal(r.gravados.size, 0);
  assert.ok(r.logs.some((l) => l.includes(VARIAVEL_CHAVE_FILAS)));
});

test('sem os vetores do vocabulário o script avisa e para sem gravar a fila', async () => {
  const amb = ambiente({ csv: csvDe(dias(2)) });
  amb.arquivos.delete(`${PASTA_FONTES}/vetores.v1.bin`);
  const codigo = await executar(['--csv=in.csv', '--saida=saida.js', '--relatorio=rel.md', '--rascunho'], amb.deps);
  assert.equal(codigo, 1);
  assert.equal(amb.gravados.get('saida.js'), undefined);
});

// ---------- Início: marcador e --estreia= ----------

const moduloAnterior = (inicio) => ({
  versao: 1, formato: 'cifrado', jogo: 'termometro', inicio, geradoEm: '2026-12-04T12:00:00.000Z', totalDias: 3,
  cifra: { iv: 'AAAAAAAAAAAAAAAA', tag: 'AAAAAAAAAAAAAAAAAAAAAA==', dados: 'AAAA' },
});

test('o marcador 2099-01-01 é gravado depois da geração, no arquivo gerado, e a data que já existe não muda', async () => {
  const r = await gerar(['--rascunho'], { csv: csvDe(dias(3)) });
  assert.equal(r.codigo, 0);
  assert.equal(MARCADOR_INICIO, '2099-01-01');
  assert.equal(inicioDoTexto(r.texto), '2099-01-01');
  assert.ok(r.logs.includes('Início provisório 2099-01-01 gravado (o PR de release grava a data com --estreia=).'));
  assert.equal(r.gravados.has(ARQUIVO_FILA), false, 'com --saida=, o arquivo real do jogo não é tocado');
  assert.match(r.texto, /^\/\/ Gerado por npm run jogos:fila -- termometro/);
  const outra = await gerar(['--rascunho'], { csv: csvDe(dias(3)), modulo: moduloAnterior('2099-01-01') });
  assert.equal(inicioDoTexto(outra.texto), '2099-01-01');
  assert.ok(!outra.logs.some((l) => /Início provisório .* gravado/.test(l)), 'não grava (nem avisa) quando o marcador já existe');
  const comData = await gerar(['--rascunho'], { csv: csvDe(dias(3)), modulo: moduloAnterior('2027-01-10') });
  assert.equal(comData.codigo, 0, comData.logs.join('\n'));
  assert.equal(inicioDoTexto(comData.texto), '2027-01-10', 'não mexe num inicio que já seja uma data');
});

test('o marcador vai para o arquivo certo mesmo no caminho padrão do jogo, e não é gravado quando a geração falha', async () => {
  const amb = ambiente({ csv: csvDe(dias(3)) });
  assert.equal(await executar(['--csv=in.csv', '--relatorio=rel.md', '--rascunho'], amb.deps), 0);
  assert.equal(inicioDoTexto(amb.gravados.get(ARQUIVO_FILA)), MARCADOR_INICIO);
  const falha = await gerar(['--rascunho'], { csv: csvDe(dias(2, { 2: { palavra: ADJETIVO } })) });
  assert.equal(falha.codigo, 1);
  assert.equal(falha.texto, undefined);
  assert.equal(falha.gravados.get(ARQUIVO_FILA), undefined);
});

test('--verificar avisa que o início ainda é o provisório e não mostra conteúdo', async () => {
  const gerou = await gerar([], { csv: csvDe(dias(30)) });
  assert.equal(gerou.codigo, 0);
  const amb = ambiente({ chave: gerou.chave });
  amb.arquivos.set('saida.js', Buffer.from(gerou.texto));
  const modulo = (await importar(gerou.texto)).default;
  amb.deps.lerModulo = async () => modulo;
  const codigo = await executar(['--verificar', '--saida=saida.js'], amb.deps);
  assert.ok(amb.logs.some((l) => l.includes('Início provisório (2099-01-01)') && l.includes('--estreia=AAAA-MM-DD')), amb.logs.join('\n'));
  assert.ok(amb.logs.some((l) => /Fila de 30 dias/.test(l)));
  assert.equal(codigo, 0);
  semPalavraNoTerminal(amb.logs);
});

const META_TEXTO = (inicio) => `// @ts-check\n// comentário com inicio: null não pode ser trocado\nexport const META = Object.freeze({\n  slug: 'termometro',\n  grupo: 'palavras',\n  pronto: true,\n  inicio: ${inicio === null ? 'null' : `'${inicio}'`},\n});\n`;
const MODULO_TEXTO = (inicio, totalDias = 30) => moduloComoTexto({
  slug: 'termometro', inicio, geradoEm: '2026-12-04T12:00:00.000Z', totalDias, cifra: { iv: 'AAAAAAAAAAAAAAAA', tag: 'AAAAAAAAAAAAAAAAAAAAAA==', dados: 'AAAA' },
});
async function estreia(data, { modulo = MODULO_TEXTO(MARCADOR_INICIO), meta = META_TEXTO(MARCADOR_INICIO), agora = AGORA } = {}) {
  const amb = ambiente({ chave: null });
  if (modulo !== null) amb.arquivos.set(ARQUIVO_FILA, Buffer.from(modulo));
  if (meta !== null) amb.arquivos.set(ARQUIVO_META, Buffer.from(meta));
  amb.deps.agora = agora;
  const codigo = await executar([`--estreia=${data}`], amb.deps);
  return {
    codigo, logs: amb.logs, gravados: amb.gravados, modulo: amb.arquivos.get(ARQUIVO_FILA)?.toString(), meta: amb.arquivos.get(ARQUIVO_META)?.toString(),
  };
}

test('--estreia: troca o marcador pela data no módulo da fila e no meta.js (as duas iguais), sem precisar da chave', async () => {
  const r = await estreia('2026-12-20');
  assert.equal(r.codigo, 0, r.logs.join('\n'));
  assert.equal(inicioDoTexto(r.modulo), '2026-12-20');
  assert.equal(inicioDoTexto(r.meta), '2026-12-20');
  assert.ok(r.modulo.includes('totalDias: 30'), 'o resto do módulo não muda');
  assert.ok(r.meta.includes("slug: 'termometro'") && r.meta.includes('// comentário com inicio: null'), 'o resto do meta.js e os comentários não mudam');
  assert.deepEqual(r.logs, ['Estreia definida: 2026-12-20 · 30 dias na fila.']);
});

test('--estreia: data de hoje vale (dia de Brasília, não o de Greenwich), e uma data futura ainda pode mudar de novo', async () => {
  assert.equal((await estreia('2026-12-05', { agora: new Date('2026-12-06T02:00:00Z') })).codigo, 0, '23:00 em Brasília ainda é dia 05');
  assert.equal((await estreia('2026-12-06', { agora: new Date('2026-12-06T02:00:00Z') })).codigo, 0);
  const adiada = await estreia('2026-12-27', { modulo: MODULO_TEXTO('2026-12-20'), meta: META_TEXTO('2026-12-20') });
  assert.equal(adiada.codigo, 0, 'release atrasou: uma data que ainda não chegou pode mudar');
  assert.equal(inicioDoTexto(adiada.modulo), '2026-12-27');
  assert.equal(inicioDoTexto(adiada.meta), '2026-12-27');
  assert.equal((await estreia('2026-12-20', { modulo: MODULO_TEXTO(null), meta: META_TEXTO(null) })).codigo, 0, 'inicio null também troca');
});

test('--estreia: data passada, data inválida e opção vazia são recusadas sem gravar nada', async () => {
  for (const ruim of ['2026-12-04', '2025-01-01', '2026-02-30', '2026-13-01', 'amanhã', '', '20261220', '2026-12-6']) {
    const r = await estreia(ruim);
    assert.equal(r.codigo, 1, JSON.stringify(ruim));
    assert.equal(r.gravados.size, 0, `nada gravado para ${JSON.stringify(ruim)}`);
    assert.equal(inicioDoTexto(r.modulo), MARCADOR_INICIO);
    assert.equal(inicioDoTexto(r.meta), MARCADOR_INICIO);
  }
  assert.deepEqual((await estreia('2026-12-04')).logs, ['✖ A data da estreia não pode ser anterior a hoje.']);
});

test('--estreia: inicio que já começou (ou começa hoje) não muda mais, no módulo ou no meta.js', async () => {
  for (const [modulo, meta] of [
    ['2026-12-01', '2026-12-01'], ['2026-12-05', '2026-12-05'], ['2026-12-01', MARCADOR_INICIO], [MARCADOR_INICIO, '2026-12-01'], ['2026-12-20', '2026-12-05'],
  ]) {
    const r = await estreia('2026-12-30', { modulo: MODULO_TEXTO(modulo), meta: META_TEXTO(meta) });
    assert.equal(r.codigo, 1, `${modulo} / ${meta}`);
    assert.equal(r.gravados.size, 0, 'nada gravado');
    assert.ok(r.logs.some((l) => /já começou/.test(l)));
  }
});

test('--estreia: sem fila gerada (export default null) ou sem os arquivos, avisa e não grava', async () => {
  const semFila = await estreia('2026-12-20', { modulo: 'export default null;\n' });
  assert.equal(semFila.codigo, 1);
  assert.ok(semFila.logs.some((l) => /Gere a fila antes/.test(l)));
  assert.equal(semFila.gravados.size, 0);
  const semModulo = await estreia('2026-12-20', { modulo: null });
  assert.equal(semModulo.codigo, 1);
  assert.ok(semModulo.logs.some((l) => /Não achei o módulo/.test(l)));
  assert.equal((await estreia('2026-12-20', { meta: null })).codigo, 1);
  const metaSemInicio = await estreia('2026-12-20', { meta: 'export const META = {};\n' });
  assert.equal(metaSemInicio.codigo, 1);
  assert.equal(metaSemInicio.gravados.size, 0);
});

test('o meta.js do repositório tem a linha de início que o --estreia= sabe ler e trocar, e o módulo gerado (se houver) usa a mesma data', () => {
  const meta = lerDoRepositorio(ARQUIVO_META);
  assert.equal(typeof inicioDoTexto(meta), 'string', 'meta.js: inicio é uma data, nunca null');
  assert.equal(inicioDoTexto(trocarInicio(meta, '2030-02-03')), '2030-02-03');
  assert.equal(trocarInicio(meta, inicioDoTexto(meta)), meta, 'trocar pelo mesmo valor não muda nada');
  const doModulo = inicioDoTexto(lerDoRepositorio(ARQUIVO_FILA));
  if (doModulo !== undefined) assert.equal(doModulo, inicioDoTexto(meta), 'as duas datas batem quando a fila existe');
});

// ---------- Fila de exemplo ----------

const VOCAB_EXEMPLO_CSV = ['palavra,grupo', 'abacaxi,fruta', 'banana,fruta', 'cereja,fruta', 'barco,veiculo', 'navio,veiculo', 'trem,veiculo', 'gato,bicho', 'cavalo,bicho'].join('\n');
const FILA_EXEMPLO_CSV = ['id,dia,palavra,tema,revisado,nota', '1,1,banana,comida,sim,', '2,2,navio,transporte,sim,', '3,3,gato,animais,sim,'].join('\n');
const CSV_VOCAB = 'scripts/jogos/termometro/dados/vocabulario.exemplo.csv';
const CSV_FILA = 'scripts/jogos/termometro/dados/fila.exemplo.csv';

test('--exemplo: gera o vocabulário inventado, o arquivo de informações (versão 0) e a fila aberta de 3 dias, sem chave e sem rede', async () => {
  const amb = ambiente({ chave: null, extras: { info: { 1: { total: TOTAL, sha256: 'y' } } } });
  amb.arquivos.set(CSV_VOCAB, Buffer.from(VOCAB_EXEMPLO_CSV));
  amb.arquivos.set(CSV_FILA, Buffer.from(FILA_EXEMPLO_CSV));
  assert.equal(await executar(['--exemplo'], amb.deps), 0, amb.logs.join('\n'));
  const fila = (await importar(amb.gravados.get(ARQUIVO_EXEMPLO))).default;
  assert.equal(fila.formato, 'aberto');
  assert.equal(fila.inicio, null);
  assert.equal(fila.fila.dias.length, 3);
  const lista = (await importar(amb.gravados.get(ARQUIVO_VOCAB_EXEMPLO))).default;
  assert.deepEqual(lista, ['abacaxi', 'banana', 'barco', 'cavalo', 'cereja', 'gato', 'navio', 'trem']);
  fila.fila.dias.forEach((d, i) => {
    assert.equal(d.vocab, 0);
    assert.equal(decodificarRanking(d.ranking, 8).indexOf(1), lista.indexOf(['banana', 'navio', 'gato'][i]));
  });
  const info = await importar(amb.gravados.get(ARQUIVO_INFO));
  assert.equal(info.VOCABULARIOS[0].total, 8);
  assert.equal(info.VOCABULARIOS[0].sha256, sha256Das(lista));
  assert.equal(info.VOCABULARIOS[1].total, TOTAL, 'a versão 1 continua');
  assert.equal(amb.gravados.has(ARQUIVO_FILA), false);
  assert.ok(amb.logs.length === 1 && /3 dias/.test(amb.logs[0]) && !/banana|navio|gato/.test(amb.logs[0]));
});

test('--exemplo: CSV com palavra repetida, dia com lacuna ou palavra fora da lista dá erro sem gravar', async () => {
  const ruins = {
    'vocabulário com palavra repetida': [`${VOCAB_EXEMPLO_CSV}\nbanana,fruta`, FILA_EXEMPLO_CSV],
    'vocabulário com cabeçalho trocado': [VOCAB_EXEMPLO_CSV.replace('palavra,grupo', 'a,b'), FILA_EXEMPLO_CSV],
    'fila com palavra que não está no vocabulário': [VOCAB_EXEMPLO_CSV, FILA_EXEMPLO_CSV.replace('gato', 'unicornio')],
    'fila com lacuna nos dias': [VOCAB_EXEMPLO_CSV, FILA_EXEMPLO_CSV.replace('3,3,gato', '3,4,gato')],
  };
  for (const [nome, [v, f]] of Object.entries(ruins)) {
    const amb = ambiente({ chave: null });
    amb.arquivos.set(CSV_VOCAB, Buffer.from(v));
    amb.arquivos.set(CSV_FILA, Buffer.from(f));
    assert.equal(await executar(['--exemplo'], amb.deps), 1, nome);
    assert.equal(amb.gravados.size, 0, nome);
    assert.ok(!amb.logs.join('\n').includes('unicornio'), `${nome}: o terminal não mostra a palavra`);
  }
  assert.throws(() => lerVocabularioExemplo('palavra,grupo\nBanana,fruta'), /inválida ou repetida/);
  assert.throws(() => lerVocabularioExemplo('palavra,grupo\nbanana-prata,fruta'), /inválida/);
});

test('o exemplo versionado (vocabulário, informações e fila) é exatamente o que --exemplo gera a partir dos CSVs do repositório', async () => {
  const gravados = new Map();
  const log = [];
  const codigo = await executar(['--exemplo'], { log: (m) => log.push(m), gravarBinario: async (c, d) => { gravados.set(c, d.toString()); } });
  assert.equal(codigo, 0, log.join('\n'));
  for (const c of [ARQUIVO_EXEMPLO, ARQUIVO_VOCAB_EXEMPLO, ARQUIVO_INFO]) {
    assert.equal(normal(gravados.get(c)), normal(lerDoRepositorio(c)), `${c} está desatualizado: rode npm run jogos:fila -- termometro --exemplo`);
  }
});
