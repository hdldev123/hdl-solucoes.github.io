// Gancho da fila da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.2). CSV temporário, em memória, com artigos
// inventados e marcas fáceis de procurar ("zorbo"): nada disso aparece no terminal. Sem rede (fetch falso) e sem a chave real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { campoCsv } from '../disco-de-ouro/csv.mjs';
import { decifrar, gerarChave } from '../../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import { validarFila } from '../../../api/_lib/jogos/tarja-preta/validar-fila.js';
import EXEMPLO from '../../../api/_lib/jogos/tarja-preta/fila.exemplo.js';
import { palavrasDe } from '../../../src/jogos/tarja-preta/texto.js';
import { INTERVALO_MS, USER_AGENT, buscarArtigos, buscarPagina, chaveDeBusca, lerResposta, urlDaBusca, visitasPorMes } from './buscar.mjs';
import { COLUNAS, lerLinhasFila, validarLinhas } from './csv.mjs';
import { cortarNaFrase, montarTrecho, paragrafosDoExtrato, tirarParentesesDeFora, tituloSemParenteses } from './trecho.mjs';
import { executar, montarDia } from './fila.mjs';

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

function rodar(csv, { argv = [], chave = gerarChave(), artigos = artigosDe(40), exemplo = EXEMPLO, modulo = null } = {}) {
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
  };
  const saida = 'saida.js';
  return executar(['--csv=in.csv', `--saida=${saida}`, '--relatorio=rel.md', ...argv], deps).then((codigo) => ({ codigo, gravados, logs, chave, saida, relatorio: gravados.get('rel.md') ?? '' }));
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
