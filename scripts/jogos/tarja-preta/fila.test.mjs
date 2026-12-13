// Gancho da fila da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.2). CSV temporário, em memória, com artigos
// inventados e marcas fáceis de procurar ("zorbo"): nada disso aparece no terminal. Sem rede (fetch falso) e sem a chave real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { campoCsv } from '../disco-de-ouro/csv.mjs';
import { decifrar, gerarChave } from '../../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import { pareceLink, validarFila } from '../../../api/_lib/jogos/tarja-preta/validar-fila.js';
import EXEMPLO from '../../../api/_lib/jogos/tarja-preta/fila.exemplo.js';
import { palavrasDe } from '../../../src/jogos/tarja-preta/texto.js';
import { INTERVALO_MS, USER_AGENT, buscarArtigos, buscarPagina, chaveDeBusca, lerResposta, urlDaBusca, visitasPorMes } from './buscar.mjs';
import { COLUNAS, COLUNAS_DICAS, lerLinhasFila, validarLinhas } from './csv.mjs';
import { cortarNaFrase, montarTrecho, paragrafosDoExtrato, tirarParentesesDeFora, tituloSemParenteses } from './trecho.mjs';
import { DICAS_DESDE, executar, montarDia } from './fila.mjs';

const AGORA = new Date('2026-12-05T12:00:00Z');
const MARCA = 'zorbo';
const VOCABULARIO = ['alfa', 'beta', 'gama', 'delta', 'omega', 'sigma', 'kappa', 'lambda', 'rio', 'serra', 'vale', 'ponte', 'barco', 'feira'];

/** Parágrafo inventado de `n` palavras, com ponto no fim (e um ponto no meio a cada 12). */
const paragrafo = (n, semente = 0) => Array.from({ length: n }, (_, k) => {
  const p = VOCABULARIO[(k * 7 + semente) % VOCABULARIO.length];
  return k === n - 1 || (k + 1) % 12 === 0 ? `${p}.` : p;
}).join(' ');
const extratoDe = (i, ...tamanhos) => `${MARCA} qx${i} abre o texto. ${(tamanhos.length ? tamanhos : [70]).map((n, k) => paragrafo(n, k)).join('\n')}`;

const artigoDe = (i, extra = {}) => ({
  titulo: `Zorbo Qx${i}`, pageid: 1000 + i, revid: 5000 + i, dataRevisao: '2026-06-01', extrato: extratoDe(i), visitas: 9000, buscadoEm: '2026-12-05T00:00:00.000Z', ...extra,
});
const artigosDe = (n, mudar = {}) => Object.fromEntries(Array.from({ length: n }, (_, k) => [`Pagina qx${k + 1}`, artigoDe(k + 1, mudar[k + 1])]));

function linhaDoDia(i, extra = {}) {
  return { id: i, dia: i, pagina: `Pagina qx${i}`, titulo_jogo: '', tema: i % 2 ? 'brasil' : 'mundo', area: ['historia', 'cultura', 'ciencia', 'esporte'][i % 4], revisado: 'sim', nota: 'nota', ...extra };
}
const csvDe = (linhas) => [COLUNAS.join(','), ...linhas.map((l) => COLUNAS.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');
const dias = (n, mudar = {}) => Array.from({ length: n }, (_, k) => linhaDoDia(k + 1, mudar[k + 1]));

function rodar(csv, { argv = [], chave = gerarChave(), artigos = artigosDe(40), exemplo = EXEMPLO, modulo = null, deps: extra = {} } = {}) {
  const gravados = new Map();
  const logs = [];
  const deps = {
    env: chave ? { [VARIAVEL_CHAVE_FILAS]: chave } : {},
    agora: AGORA,
    estreia: null,
    lerArquivo: async () => csv,
    lerArtigos: async () => artigos,
    lerModulo: async () => modulo,
    gravarArquivo: async (p, c) => { gravados.set(p, c); },
    carregarExemplo: async () => exemplo,
    log: (m) => logs.push(m),
    // Os testes não dependem da DICAS_DESDE gravada no módulo (o PR de release grava uma data): cada um diz a sua.
    dicasDesde: null,
    ...extra,
  };
  const saida = 'saida.js';
  // `--conferir` só grava o relatório dentro de scripts/jogos/tarja-preta/dados/.
  const rel = argv.includes('--conferir') ? 'scripts/jogos/tarja-preta/dados/rel.md' : 'rel.md';
  return executar(['--csv=in.csv', `--saida=${saida}`, `--relatorio=${rel}`, ...argv], deps).then((codigo) => ({ codigo, gravados, logs, chave, saida, relatorio: gravados.get(rel) ?? '' }));
}
function decifrarSaida(r) {
  const texto = r.gravados.get(r.saida);
  const g = (nome) => new RegExp(`${nome}: '([^']+)'`).exec(texto)[1];
  return JSON.parse(decifrar({ iv: g('iv'), tag: g('tag'), dados: g('dados') }, r.chave, aadDaFila('tarja-preta')));
}

// ---------- Trecho (TP-10) ----------

test('trecho: parágrafos inteiros até passar de 120 palavras', () => {
  const t = montarTrecho([paragrafo(50), paragrafo(50), paragrafo(50), paragrafo(50)].join('\n'));
  assert.equal(t.ok, true);
  assert.equal(t.palavras, 150, 'para ao passar de 120: 3 parágrafos');
  assert.equal(t.texto.split('\n').length, 3);
});

test('trecho: respeita o teto de 300 palavras sem cortar parágrafo no meio', () => {
  const t = montarTrecho([paragrafo(100), paragrafo(100), paragrafo(150)].join('\n'));
  assert.equal(t.ok, true);
  assert.ok(t.palavras <= 300);
  assert.equal(t.texto.split('\n').length, 2);
  const grande = montarTrecho([paragrafo(110), paragrafo(250)].join('\n'));
  assert.equal(grande.ok, true);
  assert.equal(grande.palavras, 110, 'o parágrafo que passaria de 300 fica de fora');
});

test('trecho: primeiro parágrafo com mais de 300 palavras é cortado no fim da última frase', () => {
  const t = montarTrecho(paragrafo(420));
  assert.equal(t.ok, true);
  assert.ok(t.palavras <= 300 && t.palavras > 250, `${t.palavras}`);
  assert.ok(t.texto.endsWith('.'));
  assert.equal(cortarNaFrase('Um dois três. Quatro cinco seis. Sete oito', 5), 'Um dois três.');
  assert.equal(cortarNaFrase('Um dois três quatro cinco seis sete', 3), null);
});

test('trecho: menos de 60 palavras é erro, sem citar o texto', () => {
  const t = montarTrecho(paragrafo(40));
  assert.equal(t.ok, false);
  assert.ok(!t.erro.includes('alfa'));
  assert.equal(montarTrecho('').ok, false);
  const longoSemFrase = montarTrecho(Array.from({ length: 400 }, () => 'alfa').join(' '));
  assert.equal(longoSemFrase.ok, false);
});

test('trecho: tira parênteses com escrita não latina, pronúncia IPA, notas e caracteres de formato', () => {
  assert.equal(tirarParentesesDeFora('A cidade (в русском) fica ali (desde 1900).'), 'A cidade fica ali (desde 1900).');
  assert.equal(tirarParentesesDeFora('Rio (pronúncia: ʁiu) grande'), 'Rio grande');
  assert.equal(tirarParentesesDeFora('Nome (日本語; nihongo) fim'), 'Nome fim');
  assert.deepEqual(paragrafosDoExtrato('Um[1] texto­ com (); soft​ hyphen.\n\nOutro   parágrafo , ok.'), ['Um texto com; soft hyphen.', 'Outro parágrafo, ok.']);
  assert.equal(tituloSemParenteses('Zorbo Alado (peixe)'), 'Zorbo Alado');
  assert.equal(tituloSemParenteses('Zorbo Alado'), 'Zorbo Alado');
});

test('trecho: tira restos de marcação da Wikipédia (marcas, variantes pt-BR/pt-PT e "?") e põe o espaço que falta', () => {
  assert.deepEqual(paragrafosDoExtrato('Um barco[carece de fontes] navega.'), ['Um barco navega.']);
  assert.deepEqual(paragrafosDoExtrato('Um barco carece de fontes navega [nota: texto] hoje.'), ['Um barco navega hoje.']);
  assert.deepEqual(paragrafosDoExtrato('O gol(pt-BR) ou golo(pt-PT?). Fim.'), ['O gol ou golo. Fim.']);
  assert.deepEqual(paragrafosDoExtrato('A ponte (pt-br; pt-pt?) é velha (?) e longa [?].'), ['A ponte é velha e longa.']);
  assert.deepEqual(paragrafosDoExtrato('Fim da frase.Outra frase,sem espaço:Mais.'), ['Fim da frase. Outra frase, sem espaço: Mais.']);
  assert.deepEqual(paragrafosDoExtrato('Valem 3,5 e 1.500 na S.A. do Dr.Silva e a.C.'), ['Valem 3,5 e 1.500 na S.A. do Dr.Silva e a.C.']);
  assert.deepEqual(paragrafosDoExtrato('Texto (desde 1900) fica.'), ['Texto (desde 1900) fica.']);
});

test('trecho: pronúncia com IPA entre colchetes dentro de parênteses sai inteira, e a limpeza não junta parágrafos', () => {
  assert.deepEqual(paragrafosDoExtrato('O rio (/ˈʁi.u/ [ˈʁiu]) corre longe.'), ['O rio corre longe.']);
  assert.deepEqual(paragrafosDoExtrato('Primeiro parágrafo[1]\n[2] Segundo parágrafo (pt-BR)\ncarece de fontes\nTerceiro.'), ['Primeiro parágrafo', 'Segundo parágrafo', 'Terceiro.']);
});

test('csv: título do jogo só vale como prefixo em fronteira de palavra', () => {
  const { linhas } = lerLinhasFila(csvDe(dias(2, { 1: { titulo_jogo: 'Zorbo Q' }, 2: { titulo_jogo: 'Zorbo' } })));
  const r = validarLinhas(linhas, { modo: 'parcial', hoje: '2026-12-05' }, artigosDe(2));
  assert.ok(r.erros.some((e) => /^linha 2, coluna titulo_jogo/.test(e)));
  assert.ok(!r.erros.some((e) => /^linha 3, coluna titulo_jogo/.test(e)));
});

test('revisão mudada: --buscar --atualizar avisa, e o modo final recusa até revid_revisado ser refeito', async () => {
  const gravados = new Map();
  const logs = [];
  const base = {
    agora: AGORA, estreia: null, lerArquivo: async () => csvDe(dias(1)), lerArtigos: async () => artigosDe(1), lerModulo: async () => null,
    gravarArquivo: async (p, c) => { gravados.set(p, c); }, fetchFn: async () => apiOk(), esperar: async () => {}, log: (m) => logs.push(m),
  };
  assert.equal(await executar(['--buscar', '--atualizar', '--csv=in.csv'], base), 1);
  assert.match(gravados.get('scripts/jogos/tarja-preta/dados/relatorio-busca.md'), /linha 2: a revisão mudou; leia de novo e marque revisado/);
  assert.match(logs.join('\n'), /1 página\(s\) com a revisão mudada/);
  const artigos = JSON.parse(gravados.get('scripts/jogos/tarja-preta/dados/artigos.json'));
  const artigo = artigos['Pagina qx1'];
  assert.equal(artigo.mudouRevisao, true);
  const linhaDe = (rev) => lerLinhasFila(csvDe(dias(1, { 1: { revid_revisado: rev } }))).linhas;
  const sem = validarLinhas(linhaDe(''), { modo: 'parcial', hoje: '2026-12-05' }, artigos);
  assert.ok(sem.erros.some((e) => /^linha 2, coluna revid_revisado: a revisão mudou/.test(e)));
  const com = validarLinhas(linhaDe(String(artigo.revid)), { modo: 'parcial', hoje: '2026-12-05' }, artigos);
  assert.ok(!com.erros.some((e) => /revid_revisado/.test(e)));
});

test('busca: página fora do espaço de artigos é recusada', () => {
  assert.deepEqual(lerResposta({ query: { pages: [paginaApi({ ns: 10 })] } }, 'h'), { ok: false, motivo: 'página fora do espaço de artigos' });
});

// ---------- Busca (TP-11 e TP-12) ----------

const respostaFalsa = (json, { status = 200, cabecalhos = {} } = {}) => ({
  ok: status >= 200 && status < 300, status, headers: { get: (k) => cabecalhos[k.toLowerCase()] ?? null }, json: async () => json,
});
const paginaApi = (extra = {}) => ({
  pageid: 1, ns: 0, title: 'Zorbo Alado', extract: extratoDe(1), revisions: [{ revid: 77, parentid: 76, timestamp: '2026-11-25T09:08:14Z' }],
  pageviews: { '2026-10-01': 3000, '2026-10-02': 1000, '2026-10-03': null }, ...extra,
});
const apiOk = (pagina = paginaApi()) => respostaFalsa({ batchcomplete: true, query: { pages: [pagina] } });

test('a busca leva o User-Agent combinado, maxlag e um título só', async () => {
  const url = new URL(urlDaBusca('Zorbo Alado'));
  assert.equal(url.origin + url.pathname, 'https://pt.wikipedia.org/w/api.php');
  assert.equal(url.searchParams.get('maxlag'), '5');
  assert.equal(url.searchParams.get('titles'), 'Zorbo Alado');
  assert.equal(url.searchParams.get('redirects'), '1');
  assert.equal(url.searchParams.get('exintro'), '1');
  assert.equal(url.searchParams.get('explaintext'), '1');
  assert.match(url.searchParams.get('prop'), /extracts/);
  assert.match(url.searchParams.get('prop'), /revisions/);
  assert.equal(USER_AGENT, 'HDL-Jogos-Curadoria/1.0 (+https://www.hdlsolucoes.dev.br/jogos/)');
  assert.ok(!/@/.test(USER_AGENT), 'sem e-mail');
  const pedidos = [];
  const r = await buscarPagina('Zorbo Alado', { fetchFn: async (u, o) => { pedidos.push({ u, o }); return apiOk(); }, esperar: async () => {}, agora: () => 'hoje' });
  assert.equal(r.ok, true);
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].o.headers['User-Agent'], USER_AGENT);
  assert.equal(r.artigo.revid, 77);
  assert.equal(r.artigo.dataRevisao, '2026-11-25');
  assert.equal(r.artigo.titulo, 'Zorbo Alado');
  assert.equal(r.artigo.visitas, Math.round(((3000 + 1000) / 2) * 30));
});

test('a busca trata página inexistente, desambiguação, resposta incompleta e 403', async () => {
  const f = (json, status) => ({ fetchFn: async () => respostaFalsa(json, { status }), esperar: async () => {}, agora: () => 'h' });
  const q = (pagina) => ({ query: { pages: [pagina] } });
  assert.deepEqual(await buscarPagina('x', f(q({ title: 'x', missing: true }))), { ok: false, motivo: 'página inexistente' });
  assert.deepEqual(await buscarPagina('x', f(q(paginaApi({ pageprops: { disambiguation: '' } })))), { ok: false, motivo: 'página de desambiguação' });
  assert.equal((await buscarPagina('x', f(q(paginaApi({ revisions: [] }))))).ok, false);
  assert.equal((await buscarPagina('x', f(q(paginaApi({ extract: '  ' }))))).ok, false);
  const recusada = await buscarPagina('x', f({}, 403));
  assert.equal(recusada.ok, false);
  assert.equal(recusada.fatal, true);
  assert.equal(lerResposta({}, 'h').ok, false);
  assert.equal(visitasPorMes(null), null);
  assert.equal(visitasPorMes({ a: null }), null);
});

test('maxlag e 503 esperam e tentam de novo; depois de 3 tentativas a busca para', async () => {
  let n = 0;
  const esperas = [];
  const fetchFn = async () => {
    n += 1;
    return n === 1 ? respostaFalsa({ error: { code: 'maxlag' } }, { cabecalhos: { 'retry-after': '7' } }) : n === 2 ? respostaFalsa({}, { status: 503 }) : apiOk();
  };
  const r = await buscarPagina('x', { fetchFn, esperar: async (ms) => { esperas.push(ms); }, agora: () => 'h' });
  assert.equal(r.ok, true);
  assert.equal(n, 3);
  assert.deepEqual(esperas, [7000, 5000]);
  const sempre = await buscarPagina('x', { fetchFn: async () => respostaFalsa({}, { status: 429 }), esperar: async () => {}, agora: () => 'h' });
  assert.deepEqual([sempre.ok, sempre.fatal], [false, true]);
});

test('buscarArtigos: um pedido por vez, 500 ms entre eles, só as páginas que faltam, e para no 403', async () => {
  const linhas = [{ numero: 2, pagina: 'Pagina qx1' }, { numero: 3, pagina: 'Pagina_qx2' }, { numero: 4, pagina: 'Pagina qx2' }, { numero: 5, pagina: 'Pagina qx3' }];
  let emVoo = 0;
  let maximo = 0;
  const pedidos = [];
  const esperas = [];
  const fetchFn = async (u) => {
    emVoo += 1;
    maximo = Math.max(maximo, emVoo);
    pedidos.push(new URL(u).searchParams.get('titles'));
    await Promise.resolve();
    emVoo -= 1;
    return apiOk(paginaApi({ title: `Zorbo ${pedidos.length}` }));
  };
  const jaTinha = { 'Pagina qx1': artigoDe(1) };
  const r = await buscarArtigos({ linhas, artigos: jaTinha, fetchFn, esperar: async (ms) => { esperas.push(ms); }, agora: () => 'h' });
  assert.equal(maximo, 1, 'nunca dois pedidos juntos');
  assert.deepEqual(pedidos, ['Pagina qx2', 'Pagina qx3'], 'a repetida e a que já tinha não são buscadas');
  assert.deepEqual(esperas, [INTERVALO_MS]);
  assert.equal(INTERVALO_MS, 500);
  assert.equal(r.novas, 2);
  assert.equal(r.jaTinham, 1);
  assert.deepEqual(Object.keys(r.artigos).sort(), ['Pagina qx1', 'Pagina qx2', 'Pagina qx3']);
  assert.equal(chaveDeBusca('Pagina_qx2 '), 'Pagina qx2');

  const parada = await buscarArtigos({
    linhas, artigos: {}, fetchFn: async () => respostaFalsa({}, { status: 403 }), esperar: async () => {}, agora: () => 'h',
  });
  assert.equal(parada.interrompida, true);
  assert.deepEqual(parada.problemas, ['linha 2, coluna pagina: recusada pela Wikipédia (HTTP 403)']);
  const refaz = await buscarArtigos({ linhas: [linhas[0]], artigos: jaTinha, refazer: () => true, fetchFn, esperar: async () => {}, agora: () => 'h' });
  assert.equal(refaz.novas, 1);
});

test('--buscar grava artigos.json e o terminal mostra só contagens', async () => {
  const gravados = new Map();
  const logs = [];
  const pedidos = [];
  const deps = {
    agora: AGORA, estreia: null,
    lerArquivo: async () => csvDe(dias(2)), lerArtigos: async () => ({}), lerModulo: async () => null,
    gravarArquivo: async (p, c) => { gravados.set(p, c); },
    fetchFn: async (u) => { pedidos.push(u); return apiOk(paginaApi({ title: `Zorbo Qx${pedidos.length}` })); },
    esperar: async () => {}, log: (m) => logs.push(m),
  };
  const codigo = await executar(['--buscar', '--csv=in.csv'], deps);
  assert.equal(codigo, 0);
  assert.equal(pedidos.length, 2);
  const artigos = JSON.parse(gravados.get('scripts/jogos/tarja-preta/dados/artigos.json'));
  assert.deepEqual(Object.keys(artigos), ['Pagina qx1', 'Pagina qx2']);
  assert.equal(artigos['Pagina qx1'].revid, 77);
  const terminal = logs.join('\n');
  assert.match(terminal, /2 página\(s\) buscada\(s\)/);
  for (const proibido of [MARCA, 'Zorbo', 'Pagina', 'alfa']) assert.ok(!terminal.includes(proibido), `o terminal citou "${proibido}"`);
  assert.equal(await executar(['--atualizar'], { ...deps, log: () => {} }), 1, '--atualizar só vale com --buscar');
});

test('--buscar com 403: para, sai com 1 e escreve a linha no relatório da busca (sem conteúdo)', async () => {
  const gravados = new Map();
  const logs = [];
  const deps = {
    agora: AGORA, estreia: null, lerArquivo: async () => csvDe(dias(3)), lerArtigos: async () => ({}), lerModulo: async () => null,
    gravarArquivo: async (p, c) => { gravados.set(p, c); }, fetchFn: async () => respostaFalsa({}, { status: 403 }), esperar: async () => {}, log: (m) => logs.push(m),
  };
  assert.equal(await executar(['--buscar', '--csv=in.csv'], deps), 1);
  assert.ok(!gravados.has('scripts/jogos/tarja-preta/dados/artigos.json'));
  assert.match(gravados.get('scripts/jogos/tarja-preta/dados/relatorio-busca.md'), /linha 2, coluna pagina: recusada pela Wikipédia \(HTTP 403\)/);
  assert.ok(!logs.join('\n').includes('Pagina'));
});

test('--buscar --atualizar refaz só os dias que ainda não foram ao ar', async () => {
  const pedidos = [];
  const base = {
    agora: AGORA, estreia: '2026-12-05', lerArquivo: async () => csvDe(dias(3)), lerArtigos: async () => artigosDe(3), lerModulo: async () => null,
    gravarArquivo: async () => {}, fetchFn: async (u) => { pedidos.push(new URL(u).searchParams.get('titles')); return apiOk(); }, esperar: async () => {}, log: () => {},
  };
  await executar(['--buscar', '--atualizar', '--csv=in.csv'], base);
  assert.deepEqual(pedidos, ['Pagina qx2', 'Pagina qx3'], 'o dia 1 já foi ao ar em 2026-12-05');
  pedidos.length = 0;
  await executar(['--buscar', '--csv=in.csv'], base);
  assert.deepEqual(pedidos, [], 'sem --atualizar nada se refaz');
});

// ---------- CSV ----------

test('CSV: confere as colunas e cita linha e coluna, nunca o conteúdo', () => {
  const ruim = csvDe([
    linhaDoDia(1), linhaDoDia(2, { id: 1 }), linhaDoDia(3, { dia: 'x' }), linhaDoDia(4, { tema: 'lua' }),
    linhaDoDia(5, { area: 'nada' }), linhaDoDia(6, { revisado: 'talvez' }), linhaDoDia(7, { pagina: 'A#B' }), linhaDoDia(8, { dia: 1 }),
  ]);
  const { linhas, erros } = lerLinhasFila(ruim);
  assert.equal(linhas.length, 1);
  assert.ok(erros.some((e) => /^linha 3, coluna id: /.test(e)));
  assert.ok(erros.some((e) => /^linha 4, coluna dia: /.test(e)));
  assert.ok(erros.some((e) => /^linha 5, coluna tema: /.test(e)));
  assert.ok(erros.some((e) => /^linha 6, coluna area: /.test(e)));
  assert.ok(erros.some((e) => /^linha 7, coluna revisado: /.test(e)));
  assert.ok(erros.some((e) => /^linha 8, coluna pagina: /.test(e)));
  assert.ok(erros.some((e) => /^linha 9, coluna dia: dia igual ao da linha 2/.test(e)));
  for (const e of erros) assert.ok(!e.includes('lua') && !e.includes('qx'), e);
  assert.deepEqual(lerLinhasFila('id,dia\n1,1').erros.slice(0, 1), ['linha 1, coluna pagina: coluna ausente no cabeçalho']);
});

test('validarLinhas: página sem dados, repetida, título fora do prefixo, revisão velha, visitas baixas, tema e área', () => {
  const { linhas } = lerLinhasFila(csvDe([
    ...dias(30, { 5: { pagina: 'Sem dados' }, 6: { titulo_jogo: 'Outro' }, 7: { pagina: 'Pagina qx1' } }),
  ]));
  const artigos = artigosDe(30, { 8: { visitas: 100 }, 9: { dataRevisao: '2020-01-01' } });
  const r = validarLinhas(linhas, { modo: 'final', hoje: '2026-12-05' }, artigos);
  assert.ok(r.erros.some((e) => /^linha 6, coluna pagina: sem dados da Wikipédia; rode --buscar$/.test(e)));
  assert.ok(r.erros.some((e) => /^linha 7, coluna titulo_jogo: /.test(e)));
  assert.ok(r.erros.some((e) => /^linha 8, coluna pagina: mesma página da linha 2$/.test(e)));
  assert.ok(r.avisos.some((a) => /^linha 9, coluna pagina: menos de 3000 visitas/.test(a)));
  assert.ok(r.avisos.some((a) => /^linha 10, coluna pagina: revisão com mais de 2 anos/.test(a)));
  const todos = [...r.erros, ...r.avisos].join('\n');
  assert.ok(!todos.includes('Zorbo') && !todos.includes('Sem dados'), 'sem conteúdo nas mensagens');

  const { linhas: so } = lerLinhasFila(csvDe(dias(30, Object.fromEntries(Array.from({ length: 30 }, (_, k) => [k + 1, { tema: 'mundo', area: 'cultura' }])))));
  const avisos = validarLinhas(so, { modo: 'final', hoje: '2026-12-05' }, artigosDe(30)).avisos.join('\n');
  assert.match(avisos, /menos de 50% dos dias com tema "brasil"/);
  assert.match(avisos, /mesma área em 3 dias seguidos/);
});

// ---------- montarDia ----------

test('montarDia: divide título e trecho, guarda página e revisão, e avisa quando a palavra do título não está no trecho', () => {
  const ctx = { erros: [], avisos: [] };
  const linha = lerLinhasFila(csvDe(dias(1))).linhas[0];
  const d = montarDia(linha, ctx, artigosDe(1));
  assert.deepEqual(ctx.erros, []);
  assert.deepEqual(ctx.avisos, []);
  assert.equal(d.dia, 1);
  assert.deepEqual(d.titulo, ['', 'Zorbo', ' ', 'Qx1', '']);
  assert.equal(d.pagina, 'Zorbo Qx1');
  assert.equal(d.revid, 5001);
  assert.equal(d.dataRevisao, '2026-06-01');
  assert.equal(d.partes.length % 2, 1);
  assert.equal(validarFila({ dias: [d] }, { modo: 'parcial' }).ok, true);

  const ctx2 = { erros: [], avisos: [] };
  montarDia(linha, ctx2, artigosDe(1, { 1: { titulo: 'Quimera Qx1' } }));
  assert.match(ctx2.avisos[0], /^linha 2, coluna titulo_jogo: palavra do título que não aparece no trecho$/);
});

test('montarDia: trecho curto, palavra fora do alfabeto, palavra longa e título só com palavra comum viram erro com a linha', () => {
  const linha = lerLinhasFila(csvDe(dias(1))).linhas[0];
  const erros = (mudar, tituloJogo) => {
    const ctx = { erros: [], avisos: [] };
    montarDia({ ...linha, tituloJogo: tituloJogo ?? '' }, ctx, artigosDe(1, { 1: mudar }));
    return ctx.erros;
  };
  assert.match(erros({ extrato: paragrafo(30) })[0], /^linha 2, coluna pagina: o trecho tem menos de 60 palavras; troque o artigo$/);
  assert.match(erros({ extrato: `${paragrafo(70)} Eşcola ß.` })[0], /^linha 2, coluna pagina: o trecho tem palavra fora do alfabeto latino/);
  assert.match(erros({ extrato: `${paragrafo(70)} ${'a'.repeat(25)}.` })[0], /^linha 2, coluna pagina: o trecho tem palavra fora do alfabeto latino ou longa demais/);
  assert.match(erros({ titulo: 'Zorbo Qx1 (x)' }, 'O de')[0], /só tem palavras comuns/);
  assert.match(erros({}, 'Um dois três quatro cinco seis sete')[0], /passa de 6 palavras/);
  assert.match(erros({ titulo: 'Жук' })[0], /^linha 2, coluna titulo_jogo: o título tem palavra fora do alfabeto/);
  for (const e of erros({ extrato: `${paragrafo(70)} Eşcola ß.` })) assert.ok(!e.includes('Eşcola'));
});

// ---------- Fila ----------

test('modo final: 30 dias cifrados, sem início, e nada de conteúdo no terminal', async () => {
  const r = await rodar(csvDe(dias(30)));
  assert.equal(r.codigo, 0, r.logs.join('\n') + r.relatorio.slice(0, 600));
  const terminal = r.logs.join('\n');
  for (const proibido of [MARCA, 'Zorbo', 'Pagina', 'alfa']) assert.ok(!terminal.includes(proibido), `o terminal citou "${proibido}"`);
  const texto = r.gravados.get(r.saida);
  assert.match(texto, /formato: 'cifrado'/);
  assert.match(texto, /inicio: null/);
  assert.match(texto, /totalDias: 30/);
  assert.ok(!texto.includes('Zorbo') && !texto.includes('alfa'), 'o módulo não traz conteúdo em claro');
  const fila = decifrarSaida(r);
  assert.equal(fila.dias.length, 30);
  assert.equal(fila.rascunho, false);
  assert.deepEqual(validarFila(fila, { modo: 'final' }), { ok: true, erros: [] });
  assert.deepEqual(Object.keys(fila.dias[0]).sort(), ['dataRevisao', 'dia', 'pagina', 'partes', 'revid', 'titulo']);
  assert.ok(palavrasDe(fila.dias[0].partes).length >= 60);
});

test('o relatório traz título, página, revisão, palavras e o trecho com o título destacado (só no arquivo)', async () => {
  const r = await rodar(csvDe(dias(30)));
  assert.match(r.relatorio, /### Dia 1 · sem data/);
  assert.match(r.relatorio, /Título do jogo: Zorbo Qx1/);
  assert.match(r.relatorio, /Página: Zorbo Qx1 \(revisão 5001, de 2026-06-01\)/);
  assert.match(r.relatorio, /Palavras do trecho: \d+/);
  assert.match(r.relatorio, /Trecho: \*\*zorbo\*\* \*\*qx1\*\*/);
});

test('modo final recusa menos de 30 dias, lacuna, dia sem revisão e página sem dados; --rascunho aceita incompleta', async () => {
  const curto = await rodar(csvDe(dias(5)));
  assert.equal(curto.codigo, 1);
  assert.ok(!curto.gravados.has(curto.saida));
  assert.match(curto.relatorio, /pelo menos 30 dias/);
  const rascunho = await rodar(csvDe(dias(5)), { argv: ['--rascunho'] });
  assert.equal(rascunho.codigo, 0);
  assert.equal(decifrarSaida(rascunho).rascunho, true);
  const lacuna = await rodar(csvDe(dias(30, { 10: { dia: 40 } })));
  assert.equal(lacuna.codigo, 1);
  assert.match(lacuna.relatorio, /dias de 1 a N sem lacuna/);
  const semRevisao = await rodar(csvDe(dias(30, { 4: { revisado: 'nao' } })));
  assert.equal(semRevisao.codigo, 1);
  assert.match(semRevisao.relatorio, /linha 5, coluna revisado: o modo final exige "sim"/);
  const semDados = await rodar(csvDe(dias(30)), { artigos: artigosDe(29) });
  assert.equal(semDados.codigo, 1);
  assert.match(semDados.relatorio, /linha 31, coluna pagina: sem dados da Wikipédia; rode --buscar/);
});

test('reservas (dia vazio) são conferidas e não entram na fila', async () => {
  const r = await rodar(csvDe([...dias(30), linhaDoDia(31, { dia: '' }), linhaDoDia(32, { dia: '', revisado: 'nao' })]));
  assert.equal(r.codigo, 0, r.relatorio.slice(0, 500));
  assert.equal(decifrarSaida(r).dias.length, 30);
  assert.match(r.relatorio, /2 reserva\(s\) conferida\(s\)/);
  const comTrechoCurto = await rodar(csvDe([...dias(30), linhaDoDia(31, { dia: '' })]), { artigos: { ...artigosDe(30), 'Pagina qx31': artigoDe(31, { extrato: paragrafo(10) }) } });
  assert.equal(comTrechoCurto.codigo, 0);
  assert.match(comTrechoCurto.relatorio, /reserva: .*menos de 60 palavras/);
});

test('o exemplo público é recusado quando repete uma página da fila real', async () => {
  const exemplo = structuredClone(EXEMPLO);
  exemplo.fila.dias[0].pagina = 'Zorbo Qx3';
  const r = await rodar(csvDe(dias(30)), { exemplo });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /dia 3: repete item da fila de exemplo pública/);
});

test('dia já publicado não muda sem --forcar (a base protege o texto congelado)', async () => {
  const primeiro = await rodar(csvDe(dias(30)));
  const modulo = {
    versao: 1, formato: 'cifrado', jogo: 'tarja-preta', inicio: '2026-12-01', geradoEm: '2026-12-05T00:00:00.000Z', totalDias: 30,
    cifra: (() => { const t = primeiro.gravados.get('saida.js'); const g = (n) => new RegExp(`${n}: '([^']+)'`).exec(t)[1]; return { iv: g('iv'), tag: g('tag'), dados: g('dados') }; })(),
  };
  const mudou = await rodar(csvDe(dias(30)), { chave: primeiro.chave, modulo, artigos: artigosDe(30, { 2: { extrato: extratoDe(2, 90) } }) });
  assert.equal(mudou.codigo, 1);
  assert.match(mudou.relatorio, /já publicado\(s\) mudaram: 2/);
});

test('--verificar confere a fila publicada sem mostrar conteúdo', async () => {
  const primeiro = await rodar(csvDe(dias(30)));
  const t = primeiro.gravados.get('saida.js');
  const g = (n) => new RegExp(`${n}: '([^']+)'`).exec(t)[1];
  const modulo = { versao: 1, formato: 'cifrado', jogo: 'tarja-preta', inicio: null, geradoEm: '2026-12-05T00:00:00.000Z', totalDias: 30, cifra: { iv: g('iv'), tag: g('tag'), dados: g('dados') } };
  const r = await rodar(csvDe(dias(30)), { argv: ['--verificar'], chave: primeiro.chave, modulo });
  assert.equal(r.codigo, 0);
  assert.ok(!r.logs.join('\n').includes('Zorbo'));
});

// ---------- Dicas (docs/jogos/tarja-preta/PLANO-dicas.md, seções 6 e 9.4) ----------
// As dicas do teste são inventadas e públicas ("Pista um do dia 7."); a marca de busca é "pista".

const dicasDe = (i) => ['um', 'dois', 'três', 'quatro', 'cinco'].map((n) => `Pista ${n} do dia ${i}.`);
const comDicas = (i, extra = {}) => ({
  dica1: dicasDe(i)[0], dica2: dicasDe(i)[1], dica3: dicasDe(i)[2], dica4: dicasDe(i)[3], dica5: dicasDe(i)[4], dicas_revisadas: 'sim', ...extra,
});
/** 30 dias, todos com dicas revisadas, salvo `mudar`. */
const diasComDicas = (mudar = {}) => dias(30, Object.fromEntries(Array.from({ length: 30 }, (_, k) => [k + 1, { ...comDicas(k + 1), ...(mudar[k + 1] ?? {}) }])));
/** Dia 1 = 2026-12-01 e hoje = 2026-12-05 (AGORA): os dias de 6 em diante ainda não foram ao ar. */
const INICIO = '2026-12-01';
const DESDE = '2026-12-06';
const moduloDe = (r, inicio = INICIO) => {
  const t = r.gravados.get(r.saida);
  const g = (n) => new RegExp(`${n}: '([^']+)'`).exec(t)[1];
  return { versao: 1, formato: 'cifrado', jogo: 'tarja-preta', inicio, geradoEm: '2026-12-05T00:00:00.000Z', totalDias: 30, cifra: { iv: g('iv'), tag: g('tag'), dados: g('dados') } };
};

test('dicas: DICAS_DESDE é null ou a data (AAAA-MM-DD) gravada pelo PR de release', () => {
  assert.ok(DICAS_DESDE === null || /^\d{4}-\d{2}-\d{2}$/.test(DICAS_DESDE));
  assert.deepEqual(COLUNAS_DICAS, ['dica1', 'dica2', 'dica3', 'dica4', 'dica5']);
});

test('dicas: o CSV sem as colunas novas continua lido, com dicas null', () => {
  const antigas = COLUNAS.filter((c) => !COLUNAS_DICAS.includes(c) && c !== 'dicas_revisadas');
  const csv = [antigas.join(','), ...dias(3).map((l) => antigas.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');
  const { linhas, erros } = lerLinhasFila(csv);
  assert.deepEqual(erros, []);
  assert.equal(linhas.length, 3);
  assert.ok(linhas.every((l) => l.dicas === null && l.dicasRevisadas === false));
});

test('dicas: cada erro de célula cita linha e coluna e nunca o valor', () => {
  const ruim = csvDe([
    linhaDoDia(1, comDicas(1)),
    linhaDoDia(2, comDicas(2, { dica3: 'Curta' })),
    linhaDoDia(3, comDicas(3, { dica1: `Pista ${'longa '.repeat(20)}fim.` })),
    linhaDoDia(4, comDicas(4, { dica2: 'Pista com <b>html</b> aqui' })),
    linhaDoDia(5, comDicas(5, { dica4: 'Pista com emoji 🌸 aqui' })),
    linhaDoDia(6, comDicas(6, { dica5: 'Pista com  espaço duplo' })),
    linhaDoDia(7, comDicas(7, { dica1: 'Pista em https://exemplo.invalid aqui' })),
    linhaDoDia(8, comDicas(8, { dica2: 'Pista com www.exemplo aqui' })),
    linhaDoDia(9, comDicas(9, { dica3: 'Pista visite exemplo.com agora' })),
    linhaDoDia(10, comDicas(10, { dica5: '' })),
    linhaDoDia(11, comDicas(11, { dica3: 'pista UM do dia 11!' })),
    linhaDoDia(12, comDicas(12, { dicas_revisadas: 'talvez' })),
    linhaDoDia(13, comDicas(13, { dica2: 'Pista com\nquebra de linha' })),
    linhaDoDia(14, comDicas(14, { dica1: 'Veja bit.ly/abc123 agora' })),
    linhaDoDia(15, comDicas(15, { dica2: 'Ganhe em golpe.xyz/premio hoje' })),
    linhaDoDia(16, comDicas(16, { dica3: 'Ganhe em exemplo.co/premio hoje' })),
  ]);
  const { linhas, erros } = lerLinhasFila(ruim);
  assert.equal(linhas.length, 1, 'só a linha boa');
  const esperados = [
    /^linha 3, coluna dica3: esperado de 10 a 100 caracteres numa linha só$/,
    /^linha 4, coluna dica1: esperado de 10 a 100 caracteres numa linha só$/,
    /^linha 5, coluna dica2: caractere fora do permitido \(sem emoji, HTML nem link\)$/,
    /^linha 6, coluna dica4: caractere fora do permitido/,
    /^linha 7, coluna dica5: esperado sem espaço duplo$/,
    /^linha 8, coluna dica1: parece um link; tire o endereço$/,
    /^linha 9, coluna dica2: parece um link; tire o endereço$/,
    /^linha 10, coluna dica3: parece um link; tire o endereço$/,
    /^linha 11, colunas dica1 a dica5: preencha as 5 dicas ou nenhuma$/,
    /^linha 12, coluna dica3: igual à dica1$/,
    /^linha 13, coluna dicas_revisadas: esperado vazio, "sim" ou "nao"$/,
    /^linha 14, coluna dica2: esperado de 10 a 100 caracteres numa linha só$/,
    /^linha 16, coluna dica1: parece um link; tire o endereço$/,
    /^linha 17, coluna dica2: parece um link; tire o endereço$/,
    /^linha 18, coluna dica3: parece um link; tire o endereço$/,
  ];
  for (const re of esperados) assert.ok(erros.some((e) => re.test(e)), `faltou ${re}\n${erros.join('\n')}`);
  assert.equal(erros.length, esperados.length, erros.join('\n'));
  for (const e of erros) assert.ok(!/pista|exemplo|longa|quebra|<b>/i.test(e), `a mensagem traz o valor: ${e}`);
});

test('dicas: abreviações e números comuns não são link; domínio fora da lista é', () => {
  const ok = ['Era o ano 300 a.C. no mundo', 'Viveu até o séc. 5 d.C., segundo a lenda', 'Tem cerca de 3.5 metros de altura', 'Cresceu 10.5% em um ano', 'Nasceu em S.Paulo e viveu lá', 'Visitou o Jr. da Silva em casa'];
  for (const dica of ok) assert.equal(pareceLink(dica), false, dica);
  for (const dica of ['Veja bit.ly/abc123 agora', 'Ganhe em golpe.xyz/premio hoje', 'Ganhe em exemplo.co/premio hoje']) assert.equal(pareceLink(dica), true, dica);
});

test('dicas: com DICAS_DESDE null nenhuma dica entra na fila, e o CSV com dicas só gera um aviso', async () => {
  const r = await rodar(csvDe(diasComDicas()), { deps: { estreia: INICIO } });
  assert.equal(r.codigo, 0, r.relatorio.slice(0, 500));
  const fila = decifrarSaida(r);
  assert.ok(fila.dias.every((d) => !('dicas' in d)));
  assert.deepEqual(Object.keys(fila.dias[0]).sort(), ['dataRevisao', 'dia', 'pagina', 'partes', 'revid', 'titulo']);
  assert.match(r.relatorio, /30 linha\(s\) com dicas, mas DICAS_DESDE não está definida; as dicas não entram na fila/);
  assert.ok(!r.logs.join('\n').toLowerCase().includes('pista'));
});

test('dicas: com DICAS_DESDE, os dias antes dela saem sem dicas (com aviso) e os a partir dela saem com as 5', async () => {
  const r = await rodar(csvDe(diasComDicas()), { deps: { estreia: INICIO, dicasDesde: DESDE } });
  assert.equal(r.codigo, 0, r.relatorio.slice(0, 800));
  const fila = decifrarSaida(r);
  assert.ok(fila.dias.slice(0, 5).every((d) => !('dicas' in d)), 'dias 1 a 5 (até hoje) sem dicas');
  assert.ok(fila.dias.slice(5).every((d, k) => Array.isArray(d.dicas) && d.dicas.length === 5 && d.dicas[0] === dicasDe(k + 6)[0]));
  assert.equal(Object.keys(fila.dias[5]).at(-1), 'dicas', 'dicas no fim do objeto');
  assert.deepEqual(validarFila(fila, { modo: 'final' }), { ok: true, erros: [] });
  assert.match(r.relatorio, /(^|\n)- linha 6: o dia vai ao ar antes de DICAS_DESDE; as dicas desta linha não entram na fila/);
  assert.match(r.relatorio, /Dica 1: Pista um do dia 6\./);
  assert.match(r.relatorio, /Dicas: entram na fila/);
  assert.match(r.relatorio, /Dicas: não entram: antes de DICAS_DESDE/);
  const terminal = r.logs.join('\n');
  for (const proibido of ['Pista', 'pista', MARCA, 'Zorbo']) assert.ok(!terminal.includes(proibido));
  assert.ok(!r.gravados.get(r.saida).toLowerCase().includes('pista'), 'o módulo não traz dica em claro');
});

test('dicas: o modo final exige as 5 dicas e dicas_revisadas=sim nos dias com dicas; --rascunho só avisa', async () => {
  const csv = csvDe(diasComDicas({ 7: { dica1: '', dica2: '', dica3: '', dica4: '', dica5: '' }, 8: { dicas_revisadas: 'nao' }, 9: { dicas_revisadas: '' } }));
  const final = await rodar(csv, { deps: { estreia: INICIO, dicasDesde: DESDE } });
  assert.equal(final.codigo, 1);
  assert.ok(!final.gravados.has(final.saida));
  assert.match(final.relatorio, /linha 8, colunas dica1 a dica5: o dia vai ao ar a partir de DICAS_DESDE e precisa das 5 dicas/);
  assert.match(final.relatorio, /linha 9, coluna dicas_revisadas: o modo final exige "sim" nos dias com dicas/);
  assert.match(final.relatorio, /linha 10, coluna dicas_revisadas: o modo final exige "sim" nos dias com dicas/);
  const rascunho = await rodar(csv, { argv: ['--rascunho'], deps: { estreia: INICIO, dicasDesde: DESDE } });
  assert.equal(rascunho.codigo, 0, rascunho.relatorio.slice(0, 600));
  assert.match(rascunho.relatorio, /linha 8, colunas dica1 a dica5: o dia vai ao ar a partir de DICAS_DESDE e precisa das 5 dicas/);
  assert.ok(!('dicas' in decifrarSaida(rascunho).dias[6]), 'o dia sem as 5 dicas sai sem dicas');
  // Sem data de início, a data de cada dia é desconhecida: DICAS_DESDE definida não se aplica.
  const semInicio = await rodar(csvDe(diasComDicas()), { deps: { dicasDesde: DESDE } });
  assert.equal(semInicio.codigo, 1);
  assert.match(semInicio.relatorio, /DICAS_DESDE está definida, mas a fila ainda não tem data de início/);
});

test('dicas: palavra do título é erro; palavra parecida e cópia de 4 palavras do trecho são aviso; reserva sem dicas é aviso', async () => {
  const csv = csvDe([
    ...diasComDicas({
      7: { dica2: 'Fala do ZORBO e de mais nada.' },
      8: { dica5: 'Lembra os zorbos antigos por aí.' },
      9: { dica3: `${paragrafo(30).split(' ').slice(0, 4).join(' ')} e mais.` },
    }),
    linhaDoDia(31, { dia: '' }),
    linhaDoDia(32, { dia: '', ...comDicas(32, { dicas_revisadas: 'nao' }) }),
  ]);
  const r = await rodar(csv, { argv: ['--rascunho'], deps: { estreia: INICIO, dicasDesde: DESDE }, artigos: artigosDe(40) });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /dia 7: linha 8, coluna dica2: tem palavra do título; reescreva sem ela/);
  assert.match(r.relatorio, /dia 8: linha 9, coluna dica5: palavra parecida com uma do título; confira/);
  assert.match(r.relatorio, /dia 9: linha 10, coluna dica3: copia 4 ou mais palavras seguidas do trecho/);
  assert.match(r.relatorio, /linha 32, colunas dica1 a dica5: reserva sem as 5 dicas/);
  assert.match(r.relatorio, /linha 33, coluna dicas_revisadas: reserva com dicas ainda não revisadas/);
  assert.ok(!/erro.*palavra parecida|erro.*copia/i.test(r.logs.join('\n')));
  // Só o aviso: a fila sai.
  const sem = csvDe(diasComDicas({ 8: { dica5: 'Lembra os zorbos antigos por aí.' } }));
  const ok = await rodar(sem, { deps: { estreia: INICIO, dicasDesde: DESDE } });
  assert.equal(ok.codigo, 0);
  assert.match(ok.relatorio, /palavra parecida com uma do título; confira/);
  // Dica com palavra do título num dia que não entra na fila também é conferida.
  const antes = await rodar(csvDe(diasComDicas({ 2: { dica1: 'Fala do zorbo outra vez.' } })), { deps: { estreia: INICIO, dicasDesde: DESDE } });
  assert.equal(antes.codigo, 1);
  assert.match(antes.relatorio, /dia 2: linha 3, coluna dica1: tem palavra do título/);
});

test('dicas: dia publicado não ganha dicas — DICAS_DESDE amanhã passa; hoje ou antes é recusada; dia sem dicas sai idêntico', async () => {
  const sem = await rodar(csvDe(diasComDicas()), { deps: { estreia: INICIO } });
  assert.equal(sem.codigo, 0);
  const antiga = decifrarSaida(sem);
  const modulo = moduloDe(sem);
  const amanha = await rodar(csvDe(diasComDicas()), { chave: sem.chave, modulo, deps: { estreia: INICIO, dicasDesde: DESDE } });
  assert.equal(amanha.codigo, 0, amanha.relatorio.slice(0, 600));
  const nova = decifrarSaida(amanha);
  for (let k = 0; k < 5; k++) assert.equal(JSON.stringify(nova.dias[k]), JSON.stringify(antiga.dias[k]), `dia ${k + 1} idêntico`);
  assert.ok(nova.dias.slice(5).every((d) => d.dicas.length === 5));
  for (const hojeOuAntes of ['2026-12-05', '2026-12-02']) {
    const r = await rodar(csvDe(diasComDicas()), { chave: sem.chave, modulo, deps: { estreia: INICIO, dicasDesde: hojeOuAntes } });
    assert.equal(r.codigo, 1, hojeOuAntes);
    assert.match(r.relatorio, /dia\(s\) já publicado\(s\) mudaram/);
    assert.ok(!r.gravados.has(r.saida));
  }
});

test('dicas: DICAS_DESDE fora do formato encerra com 1', async () => {
  for (const ruim of ['amanhã', '2026-13-01', '2026-12-6', '']) {
    const r = await rodar(csvDe(dias(30)), { deps: { dicasDesde: ruim } });
    assert.equal(r.codigo, 1, ruim);
    assert.ok(!r.gravados.has(r.saida));
    assert.match(r.logs.join('\n'), /DICAS_DESDE precisa ser null ou uma data/);
  }
});

test('--conferir: sem chave, grava o relatório (dias, reservas e dicas), não grava a fila e o terminal só traz contagens', async () => {
  const csv = csvDe([...diasComDicas(), linhaDoDia(31, { dia: '', ...comDicas(31) })]);
  const r = await rodar(csv, { argv: ['--conferir', `--dicas-desde=${DESDE}`], chave: null, deps: { estreia: INICIO } });
  assert.equal(r.codigo, 0, r.relatorio.slice(0, 600));
  assert.ok(!r.gravados.has(r.saida), 'não grava a fila');
  assert.match(r.relatorio, /Dica 5: Pista cinco do dia 6\./);
  assert.match(r.relatorio, /## Reservas/);
  assert.match(r.relatorio, /### Reserva · linha 32/);
  assert.match(r.relatorio, /Dica 3: Pista três do dia 31\./);
  const terminal = r.logs.join('\n');
  assert.match(terminal, /Conferência: 30 dia\(s\), 1 reserva\(s\), 25 dia\(s\) com dicas que entram na fila, 0 erro\(s\), \d+ aviso\(s\)\./);
  for (const proibido of ['Pista', 'pista', MARCA, 'Zorbo', 'Pagina', 'alfa']) assert.ok(!terminal.includes(proibido), `o terminal citou "${proibido}"`);
  // Sem --dicas-desde usa a DICAS_DESDE do módulo (null): nenhuma dica entra.
  const padrao = await rodar(csv, { argv: ['--conferir'], chave: null, deps: { estreia: INICIO } });
  assert.equal(padrao.codigo, 0);
  assert.match(padrao.logs.join('\n'), /0 dia\(s\) com dicas que entram na fila/);
});

test('--conferir: erro dá código 1 e o relatório cita linha e coluna; aceita --rascunho; recusa uso errado', async () => {
  const csv = csvDe(diasComDicas({ 8: { dica2: 'Fala do zorbo e nada mais.' } }));
  const r = await rodar(csv, { argv: ['--conferir', `--dicas-desde=${DESDE}`], chave: null, deps: { estreia: INICIO } });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /linha 9, coluna dica2: tem palavra do título/);
  assert.match(r.logs.join('\n'), /2 erro\(s\)/);
  const curto = await rodar(csvDe(dias(5)), { argv: ['--conferir', '--rascunho'], chave: null });
  assert.equal(curto.codigo, 0);
  const csvRuim = await rodar(csvDe(diasComDicas({ 3: { dica1: 'Curta' } })), { argv: ['--conferir'], chave: null, deps: { estreia: INICIO } });
  assert.equal(csvRuim.codigo, 1);
  assert.match(csvRuim.relatorio, /linha 4, coluna dica1: esperado de 10 a 100 caracteres numa linha só/);
  const fora = await rodar(csvDe(dias(30)), { argv: [`--dicas-desde=${DESDE}`] });
  assert.equal(fora.codigo, 1);
  assert.match(fora.logs.join('\n'), /--dicas-desde só vale junto com --conferir/);
  assert.equal((await rodar(csvDe(dias(30)), { argv: ['--conferir', '--dicas-desde=amanhã'], chave: null })).codigo, 1);
  assert.equal((await rodar(csvDe(dias(30)), { argv: ['--conferir', '--verificar'], chave: null })).codigo, 1);
  assert.equal((await rodar(csvDe(dias(30)), { argv: ['--conferir', '--buscar'], chave: null })).codigo, 1);
});

test('--conferir: --relatorio fora de scripts/jogos/tarja-preta/dados/ é recusado com 1 e nada é gravado', async () => {
  const csv = csvDe(diasComDicas());
  for (const fora of ['rel.md', '../rel.md', 'scripts/jogos/tarja-preta/rel.md', 'scripts/jogos/tarja-preta/dados/../rel.md', 'scripts/jogos/tarja-preta/dados', '/tmp/rel.md', 'C:/rel.md']) {
    const r = await rodar(csv, { argv: ['--conferir', `--relatorio=${fora}`], chave: null, deps: { estreia: INICIO } });
    assert.equal(r.codigo, 1, fora);
    assert.equal(r.gravados.size, 0, `gravou com ${fora}`);
    assert.match(r.logs.join('\n'), /--relatorio precisa apontar para dentro de scripts\/jogos\/tarja-preta\/dados\//);
    assert.equal(r.logs.length, 1, 'mensagem curta');
  }
  const dentro = await rodar(csv, { argv: ['--conferir', '--relatorio=scripts/jogos/tarja-preta/dados/outro.md'], chave: null, deps: { estreia: INICIO } });
  assert.equal(dentro.codigo, 0);
  assert.ok(dentro.gravados.has('scripts/jogos/tarja-preta/dados/outro.md'));
});

test('dicas: a reserva também gera aviso de palavra parecida e de cópia do trecho, com o prefixo "reserva:"', async () => {
  const reserva = linhaDoDia(31, { dia: '', ...comDicas(31, { dica1: 'Lembra os zorbos antigos por aí.', dica2: `${paragrafo(30).split(' ').slice(0, 4).join(' ')} e mais.` }) });
  const csv = csvDe([...diasComDicas(), reserva]);
  const gerar = await rodar(csv, { argv: ['--rascunho'], deps: { estreia: INICIO, dicasDesde: DESDE } });
  assert.match(gerar.relatorio, /reserva: linha 32, coluna dica1: palavra parecida com uma do título; confira/);
  assert.match(gerar.relatorio, /reserva: linha 32, coluna dica2: copia 4 ou mais palavras seguidas do trecho/);
  const conferir = await rodar(csv, { argv: ['--conferir', `--dicas-desde=${DESDE}`], chave: null, deps: { estreia: INICIO } });
  assert.equal(conferir.codigo, 0, conferir.relatorio.slice(0, 600));
  assert.match(conferir.relatorio, /reserva: linha 32, coluna dica1: palavra parecida com uma do título; confira/);
  assert.match(conferir.relatorio, /reserva: linha 32, coluna dica2: copia 4 ou mais palavras seguidas do trecho/);
  assert.equal((conferir.relatorio.match(/reserva: linha 32, coluna dica1: palavra parecida/g) ?? []).length, 1, 'sem aviso repetido');
});

test('dicas: a frase do relatório varia pelo motivo (sem DICAS_DESDE, antes dela, reserva, entram)', async () => {
  const csv = csvDe([...diasComDicas(), linhaDoDia(31, { dia: '', ...comDicas(31) })]);
  const sem = await rodar(csv, { argv: ['--conferir'], chave: null, deps: { estreia: INICIO } });
  assert.match(sem.relatorio, /Dicas: não entram: DICAS_DESDE ainda é null/);
  assert.doesNotMatch(sem.relatorio, /antes de DICAS_DESDE/);
  assert.match(sem.relatorio, /Dicas: não entram: reserva não vai à fila/);
  const com = await rodar(csv, { argv: ['--conferir', `--dicas-desde=${DESDE}`], chave: null, deps: { estreia: INICIO } });
  assert.match(com.relatorio, /Dicas: não entram: antes de DICAS_DESDE/);
  assert.match(com.relatorio, /Dicas: entram na fila/);
  assert.match(com.relatorio, /Dicas: não entram: reserva não vai à fila/);
});

test('--verificar registra os dias com dicas sem conteúdo e acusa dia futuro sem dica', async () => {
  const com = await rodar(csvDe(diasComDicas()), { deps: { estreia: INICIO, dicasDesde: DESDE } });
  const ok = await rodar(csvDe(diasComDicas()), { argv: ['--verificar'], chave: com.chave, modulo: moduloDe(com), deps: { dicasDesde: DESDE } });
  assert.equal(ok.codigo, 0, ok.logs.join('\n'));
  assert.match(ok.logs.join('\n'), /Dicas: do dia 6 \(06\/12\) ao dia 30/);
  assert.ok(!ok.logs.join('\n').includes('Pista'));

  const sem = await rodar(csvDe(diasComDicas()), { deps: { estreia: INICIO } });
  const falta = await rodar(csvDe(diasComDicas()), { argv: ['--verificar'], chave: sem.chave, modulo: moduloDe(sem), deps: { dicasDesde: DESDE } });
  assert.equal(falta.codigo, 1);
  const terminal = falta.logs.join('\n');
  assert.match(terminal, /Dicas: nenhum dia/);
  assert.match(terminal, /✖ dia 6: dia futuro sem dicas/);
  assert.match(terminal, /✖ dia 30: dia futuro sem dicas/);
  assert.ok(!/✖ dia 5: /.test(terminal), 'hoje não conta');
  // Com DICAS_DESDE null, a fila sem dicas está certa.
  const nula = await rodar(csvDe(diasComDicas()), { argv: ['--verificar'], chave: sem.chave, modulo: moduloDe(sem) });
  assert.equal(nula.codigo, 0);
  assert.match(nula.logs.join('\n'), /Dicas: nenhum dia/);
});
