import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { campoCsv } from '../disco-de-ouro/csv.mjs';
import { chaveTituloArtista } from '../../../src/jogos/disco-de-ouro/contrato.js';
import { decifrar, gerarChave } from '../../../api/_lib/jogos/primeiro-acorde/cifra.js';
import { validarFila, validarModuloFila } from '../../../api/_lib/jogos/primeiro-acorde/validar-fila.js';
import {
  COLUNAS_OBRIGATORIAS, COLUNAS_OPCIONAIS, ESTILOS, lerLinhasFila, validarLinhas,
} from './csv-fila.mjs';
import { diasPublicadosAlterados, executar, lerArgs, moduloComoTexto } from './fila.mjs';
import { ordenarOpcoes } from './ordem.mjs';

const COLUNAS = [...COLUNAS_OBRIGATORIAS.slice(0, 8), 'inicio', 'anotacao', ...COLUNAS_OBRIGATORIAS.slice(8), 'nota'];
const AGORA = new Date('2026-12-04T12:00:00Z');
const HOJE = '2026-12-04';
const PREVIA = 'https://cdnt-preview.dzcdn.net/api/1/1/a.mp3?hdnea=exp=1';
const CAPA = (n) => `https://cdn-images.dzcdn.net/images/cover/${String(n).padStart(32, '0')}/250x250-000000-80-0-0.jpg`;
const semEspera = { intervaloMs: 0, esperarFn: async () => {} };
const pad = (i) => String(i).padStart(3, '0');

// ---- Fábrica de CSV ----
function linhaDoDia(i, extra = {}) {
  return {
    dia: i, origem: i % 2 ? 'br' : 'int', titulo: `Resposta ${pad(i)}`, artista: `Artista ${pad(i)}`, ano: 2020, idioma: 'pt', estilo: 'pop',
    deezer_id: 1000 + i, inicio: '5', anotacao: 'refrão',
    d1_titulo: `Distrator ${pad(i)}a`, d1_artista: `Cantor ${pad(i)}a`, d1_ano: 2019,
    d2_titulo: `Distrator ${pad(i)}b`, d2_artista: `Cantor ${pad(i)}b`, d2_ano: 2021,
    d3_titulo: `Distrator ${pad(i)}c`, d3_artista: `Cantor ${pad(i)}c`, d3_ano: 2020,
    fonte: 'https://exemplo.com/ranking', revisado: 'sim', nota: '', ...extra,
  };
}
const csvDe = (linhas) => [COLUNAS.join(','), ...linhas.map((l) => COLUNAS.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');
const dias = (n, mudar = {}) => Array.from({ length: n }, (_, k) => linhaDoDia(k + 1, mudar[k + 1] || {}));

// ---- Deezer falso ----
const faixa = (id, title, artista, albumId, extra = {}) => ({
  id, title, readable: true, preview: PREVIA, rank: 500000, available_countries: ['BR', 'US'], artist: { name: artista },
  album: { id: albumId, title: `Album ${albumId}`, cover_medium: CAPA(albumId) }, ...extra,
});
function deezerDe(n, ajustes = {}, { semDistratores = [] } = {}) {
  const faixas = [];
  for (let i = 1; i <= n; i++) {
    faixas.push(faixa(1000 + i, `Resposta ${pad(i)}`, `Artista ${pad(i)}`, 900 + i, ajustes[i] || {}));
    for (const [k, letra] of ['a', 'b', 'c'].entries()) {
      if (semDistratores.includes(`${i}${letra}`)) continue;
      faixas.push(faixa(5000 + i * 3 + k, `Distrator ${pad(i)}${letra}`, `Cantor ${pad(i)}${letra}`, 7000 + i * 3 + k));
    }
  }
  const albuns = Object.fromEntries(faixas.map((f) => [String(f.album.id), { ...f.album, release_date: '2020-01-01' }]));
  const chamadas = [];
  const fetchFn = async (url) => {
    chamadas.push(url);
    const u = new URL(url);
    let corpo;
    let m;
    if ((m = /^\/track\/(\d+)$/.exec(u.pathname))) corpo = faixas.find((f) => f.id === Number(m[1])) || { error: { code: 800 } };
    else if ((m = /^\/album\/(\d+)$/.exec(u.pathname))) corpo = albuns[m[1]] || { error: { code: 800 } };
    else if (u.pathname === '/search') {
      const q = u.searchParams.get('q').toLowerCase();
      corpo = { data: faixas.filter((f) => q.includes(f.title.toLowerCase())) };
    } else corpo = { error: { code: 800 } };
    return { ok: true, json: async () => corpo };
  };
  return { fetchFn, chamadas };
}

// ---- Arquivos e módulo falsos ----
function ambiente({ csv, modulo = null, chave = gerarChave(), n = 30, ajustes, semDistratores } = {}) {
  const fs = new Map();
  if (csv !== undefined) fs.set('in.csv', csv);
  const estado = { modulo, logs: [] };
  return {
    fs, estado, chave,
    deps: {
      ...semEspera,
      fetchFn: deezerDe(n, ajustes, { semDistratores }).fetchFn,
      env: chave ? { PRIMEIRO_ACORDE_CHAVE: chave } : {},
      agora: AGORA,
      log: (m) => estado.logs.push(m),
      lerOpcional: async (p) => fs.get(p) ?? null,
      lerArquivo: async (p) => {
        if (!fs.has(p)) throw new Error(`sem arquivo ${p}`);
        return fs.get(p);
      },
      gravarArquivo: async (p, c) => { fs.set(p, c); },
      lerModulo: async () => estado.modulo,
    },
    saida: () => moduloDeTexto(fs.get('out.js')),
    log: () => estado.logs.join('\n'),
  };
}
const ARGS = ['--csv=in.csv', '--saida=out.js', '--relatorio=rel.md'];
function moduloDeTexto(texto) {
  const corpo = texto.slice(texto.indexOf('export default') + 'export default'.length).replace(/;\s*$/, '');
  return new Function(`return ${corpo}`)();
}
const filaDe = (modulo, chave) => JSON.parse(decifrar(modulo.cifra, chave));

// ================= Leitura e regras do CSV =================

test('lerLinhasFila: cabeçalho sem coluna obrigatória ou com coluna desconhecida', () => {
  const semColuna = COLUNAS.filter((c) => c !== 'estilo' && c !== 'd2_ano').join(',');
  assert.match(lerLinhasFila(`${semColuna}\n`).erros[0], /sem coluna obrigatória: estilo, d2_ano/);
  assert.match(lerLinhasFila(`${COLUNAS.join(',')},extra\n`).erros[0], /coluna desconhecida: extra/);
  assert.match(lerLinhasFila('a,b\n1,2,3\n').erros[0], /linha 2 tem 3 colunas/);
  // As colunas opcionais podem faltar.
  const semOpcionais = COLUNAS.filter((c) => !COLUNAS_OPCIONAIS.includes(c));
  assert.deepEqual(lerLinhasFila(`${semOpcionais.join(',')}\n`).erros, []);
  assert.ok(ESTILOS.includes('axe') && ESTILOS.includes('gospel'));
});

test('validarLinhas aponta cada erro com a linha do CSV', () => {
  const linhas = [
    ...dias(16, {
      2: { origem: 'xx' },
      3: { titulo: ' Com espaço ' },
      4: { ano: '2009' },
      5: { ano: '2027' },
      6: { idioma: 'fr' },
      7: { estilo: 'kpop' },
      8: { deezer_id: 'abc' },
      9: { inicio: '23' },
      10: { inicio: '1,5' },
      11: { d1_ano: 2025 },
      12: { fonte: '' },
      13: { revisado: 'talvez' },
      14: { d2_titulo: 'Resposta 014', d2_artista: 'ARTISTA 014' },
      15: { titulo: 'Resposta 001', artista: 'Artista 001' },
      16: { deezer_id: 1001 },
    }),
    linhaDoDia(1, { titulo: 'Outra 1', artista: 'Outro 1', deezer_id: 2001, d1_titulo: 'Zzz1', d2_titulo: 'Zzz2', d3_titulo: 'Zzz3' }),
    linhaDoDia(18),
  ];
  const { linhas: l, erros: cab } = lerLinhasFila(csvDe(linhas));
  assert.deepEqual(cab, []);
  const { erros } = validarLinhas(l, { modo: 'rascunho', anoAtual: 2026 });
  const texto = erros.join('\n');
  for (const re of [
    /linha 3: origem "xx"/, /linha 4: titulo deve ter/, /linha 5: ano "2009"/, /linha 6: ano "2027"/, /linha 7: idioma "fr"/,
    /linha 8: estilo "kpop"/, /linha 9: deezer_id "abc"/, /linha 10: inicio "23"/, /linha 11: inicio "1,5"/,
    /linha 12: d1_ano 2025 está a mais de 3 anos/, /linha 13: fonte vazia/, /linha 14: revisado deve ser/,
    /linha 15: opção repetida no dia/, /linha 16: resposta repetida do dia 1/, /linha 17: deezer_id repetido do dia 1/,
    /linha 18: dia 1 repetido/, /faltam os dias: 17/,
  ]) assert.match(texto, re);
});

test('validarLinhas: regras do modo final (revisado, deezer_id, 30 dias, br x int)', () => {
  const linhas = dias(3, { 1: { revisado: 'nao' }, 2: { deezer_id: '' } }).map((l) => ({ ...l, origem: 'br' }));
  const { linhas: l } = lerLinhasFila(csvDe(linhas));
  const final = validarLinhas(l, { modo: 'final', anoAtual: 2026 }).erros.join('\n');
  assert.match(final, /linha 2: linha não revisada/);
  assert.match(final, /linha 3: deezer_id vazio/);
  assert.match(final, /tem 3 dias e precisa de pelo menos 30/);
  assert.match(final, /3 brasileiras e 0 internacionais/);
  assert.deepEqual(validarLinhas(l, { modo: 'rascunho', anoAtual: 2026 }).erros, []);
});

test('validarLinhas: cada aviso', () => {
  const linhas = dias(12, {
    1: { origem: 'br' }, 2: { origem: 'br' }, 3: { origem: 'br' },
    5: { artista: 'Artista 004' },
    6: { d1_titulo: 'Resposta 002', d1_artista: 'Artista 002' },
    7: { d1_titulo: 'Comum', d1_artista: 'Dupla' },
    8: { d1_titulo: 'Comum', d1_artista: 'Dupla' },
    9: { d1_titulo: 'Comum', d1_artista: 'Dupla' },
    10: { inicio: '0', anotacao: '' },
    11: { titulo: 'Envolver', artista: 'Anitta' },
  });
  const { linhas: l } = lerLinhasFila(csvDe(linhas));
  const { erros, avisos } = validarLinhas(l, {
    modo: 'rascunho', anoAtual: 2026, inicio: '2026-11-30', hoje: HOJE, chavesExemplo: [chaveTituloArtista('Envolver', 'Anitta')],
  });
  assert.deepEqual(erros, []);
  const texto = avisos.join('\n');
  for (const re of [
    /dias 1 a 3: 3 dias seguidos com origem br/, /dias 4 e 5: o mesmo artista em dias seguidos/,
    /distrator d1 "Resposta 002" é a resposta do dia 2/, /distrator "Comum" — "Dupla" aparece em 3 dias/,
    /linha 11: inicio 0 e sem anotação/, /linha 12: a resposta é igual a uma da fila de exemplo/, /a fila acaba em 2026-12-11 \(7 dia/,
  ]) assert.match(texto, re);
  assert.doesNotMatch(texto, /linha 2: inicio 0/);
});

// ================= Ordem das opções =================

test('ordenarOpcoes: determinística, depende da chave e do dia', () => {
  const chaveA = gerarChave();
  const chaveB = gerarChave();
  const op = [0, 1, 2, 3].map((i) => ({ titulo: `T${i}`, artista: `A${i}` }));
  const um = ordenarOpcoes(chaveA, 7, op);
  assert.deepEqual(ordenarOpcoes(chaveA, 7, op), um);
  assert.deepEqual(ordenarOpcoes(Buffer.from(chaveA), 7, op), um);
  assert.equal(um.opcoes[um.correta].titulo, 'T0');
  assert.deepEqual([...um.opcoes.map((o) => o.titulo)].sort(), ['T0', 'T1', 'T2', 'T3']);
  // Outra chave ou outro dia muda a ordem em algum caso (24 ordens possíveis: compara 40 dias).
  const ordem = (chave, d) => ordenarOpcoes(chave, d, op).opcoes.map((o) => o.titulo).join();
  const difChave = Array.from({ length: 40 }, (_, d) => ordem(chaveA, d) !== ordem(chaveB, d)).filter(Boolean).length;
  assert.ok(difChave > 20, `só ${difChave} de 40 dias mudaram com outra chave`);
  assert.ok(new Set(Array.from({ length: 40 }, (_, d) => ordem(chaveA, d))).size > 5);
});

test('ordenarOpcoes: a posição da certa é uniforme (4.000 dias, 22% a 28% cada)', () => {
  const chave = gerarChave();
  const contagem = [0, 0, 0, 0];
  for (let dia = 1; dia <= 4000; dia++) {
    const opcoes = [0, 1, 2, 3].map((i) => ({ titulo: `Titulo ${dia} ${i}`, artista: `Artista ${dia} ${i}` }));
    contagem[ordenarOpcoes(chave, dia, opcoes).correta]++;
  }
  contagem.forEach((n, pos) => assert.ok(n >= 880 && n <= 1120, `posição ${pos}: ${n} de 4000`));
});

// ================= Geração =================

test('executar gera fila cifrada que decifra, passa em validarFila e tem relatório', async () => {
  const csv = csvDe(dias(30));
  const amb = ambiente({ csv });
  const codigo = await executar([...ARGS, '--inicio=2026-12-15'], amb.deps);
  assert.equal(codigo, 0, amb.log());
  const modulo = amb.saida();
  assert.deepEqual(validarModuloFila(modulo), { ok: true, erros: [] });
  assert.equal(modulo.formato, 'cifrado');
  assert.equal(modulo.inicio, '2026-12-15');
  assert.equal(modulo.totalDias, 30);
  const fila = filaDe(modulo, amb.chave);
  assert.deepEqual(validarFila(fila, { modo: 'final' }), { ok: true, erros: [] });
  assert.equal(fila.rascunho, false);
  assert.deepEqual(fila.dias[0].resposta, {
    titulo: 'Resposta 001', artista: 'Artista 001', ano: 2020, deezerId: 1001, capa: CAPA(901), inicio: 5,
  });
  fila.dias.forEach((d) => assert.equal(d.opcoes[d.correta].titulo, d.resposta.titulo));
  assert.throws(() => decifrar(modulo.cifra, gerarChave()));
  // O texto gravado não traz as músicas em claro.
  assert.doesNotMatch(amb.fs.get('out.js'), /Resposta 001|Artista 001/);
  assert.match(amb.fs.get('rel.md'), /### Dia 1 · 2026-12-15/);
  assert.match(amb.fs.get('rel.md'), /#t=5,13/);
  assert.match(amb.fs.get('rel.md'), /## Resumo/);
  // A mesma chave e o mesmo CSV dão a mesma ordem (PA-D21).
  const outro = ambiente({ csv, chave: amb.chave });
  await executar([...ARGS, '--inicio=2026-12-15'], outro.deps);
  assert.deepEqual(filaDe(outro.saida(), amb.chave).dias.map((d) => d.opcoes), fila.dias.map((d) => d.opcoes));
});

test('executar recusa sem chave válida e não grava nada', async () => {
  for (const chave of ['', 'curta']) {
    const amb = ambiente({ csv: csvDe(dias(30)), chave });
    const codigo = await executar(ARGS, amb.deps);
    assert.equal(codigo, 1);
    assert.equal(amb.fs.has('out.js'), false);
    assert.match(amb.log(), /PRIMEIRO_ACORDE_CHAVE ausente ou inválida.*--gerar-chave/);
  }
  assert.throws(() => lerArgs(['--aberto']), /argumento desconhecido/);
});

test('executar: erros do CSV vão para o relatório e nada é gravado', async () => {
  const amb = ambiente({ csv: csvDe(dias(30, { 4: { ano: '1999' } })) });
  assert.equal(await executar(ARGS, amb.deps), 1);
  assert.equal(amb.fs.has('out.js'), false);
  assert.match(amb.fs.get('rel.md'), /Erros que impedem a fila[\s\S]*linha 5: ano "1999"/);
});

test('executar: modo final recusa menos de 30 dias; rascunho aceita e marca rascunho', async () => {
  const csv = csvDe(dias(3, { 2: { deezer_id: '' } }));
  const amb = ambiente({ csv, n: 3 });
  assert.equal(await executar(ARGS, amb.deps), 1);
  assert.match(amb.fs.get('rel.md'), /precisa de pelo menos 30/);
  assert.equal(await executar([...ARGS, '--rascunho'], amb.deps), 0, amb.log());
  const fila = filaDe(amb.saida(), amb.chave);
  assert.equal(fila.rascunho, true);
  assert.deepEqual(validarFila(fila, { modo: 'parcial' }), { ok: true, erros: [] });
  // deezer_id vazio: o script usa o que a busca achou e sugere no relatório.
  assert.equal(fila.dias[1].resposta.deezerId, 1002);
  assert.match(amb.fs.get('rel.md'), /sugerido pela busca/);
  assert.equal(amb.saida().inicio, null);
});

test('executar: erros do Deezer na resposta', async () => {
  const amb = ambiente({
    csv: csvDe(dias(6, { 6: { deezer_id: 9999 } })),
    n: 6,
    ajustes: {
      1: { preview: '' },
      2: { readable: false },
      3: { explicit_lyrics: true },
      4: { available_countries: ['BR'] },
      5: { available_countries: ['US'] },
    },
  });
  assert.equal(await executar([...ARGS, '--rascunho'], amb.deps), 1);
  const texto = amb.log();
  assert.match(texto, /dia 1 .*sem prévia ou não disponível/);
  assert.match(texto, /dia 2 .*sem prévia ou não disponível/);
  assert.match(texto, /dia 3 .*letra explícita/);
  assert.match(texto, /dia 4 .*indisponível em US/);
  assert.match(texto, /dia 5 .*indisponível em BR/);
  assert.match(texto, /dia 6 .*não encontrada no Deezer/);
  assert.equal(amb.fs.has('out.js'), false);
});

test('executar: avisos do Deezer vão para o relatório sem impedir a geração', async () => {
  const amb = ambiente({
    csv: csvDe(dias(3, { 1: { ano: 2018 } })),
    n: 3,
    ajustes: { 2: { title: 'Outro nome' }, 3: { album: { id: 903, title: 'Album 903', cover_medium: null } } },
    semDistratores: ['1b'],
  });
  assert.equal(await executar([...ARGS, '--rascunho'], amb.deps), 0, amb.log());
  const rel = amb.fs.get('rel.md');
  assert.match(rel, /dia 1: distrator d2 "Distrator 001b" não encontrado/);
  assert.match(rel, /dia 1: álbum de 2020, depois de 2018/);
  assert.match(rel, /dia 2: título no Deezer: "Outro nome"/);
  assert.match(rel, /dia 3: capa ausente/);
  assert.equal(filaDe(amb.saida(), amb.chave).dias[2].resposta.capa, null);
  // --sem-distratores não faz buscas.
  const sem = ambiente({ csv: csvDe(dias(3)), n: 3 });
  const { fetchFn, chamadas } = deezerDe(3);
  assert.equal(await executar([...ARGS, '--rascunho', '--sem-distratores'], { ...sem.deps, fetchFn }), 0);
  assert.equal(chamadas.filter((u) => u.includes('/search')).length, 0);
});

// ================= inicio e dias publicados =================

test('executar mantém o inicio do módulo atual e --inicio troca antes do lançamento', async () => {
  const csv = csvDe(dias(30));
  const amb = ambiente({ csv, modulo: { versao: 1, formato: 'aberto', inicio: '2026-12-20', fila: {} } });
  assert.equal(await executar(ARGS, amb.deps), 0, amb.log());
  assert.equal(amb.saida().inicio, '2026-12-20');
  assert.equal(await executar([...ARGS, '--inicio=2026-12-22'], amb.deps), 0);
  assert.equal(amb.saida().inicio, '2026-12-22');
  assert.equal(await executar([...ARGS, '--inicio=2026-02-30'], amb.deps), 1);
});

async function publicar(csv, inicio) {
  const amb = ambiente({ csv });
  assert.equal(await executar([...ARGS, `--inicio=${inicio}`], amb.deps), 0, amb.log());
  return amb;
}

test('dia publicado que mudou é recusado sem --forcar; dias futuros e novos podem mudar', async () => {
  const amb = await publicar(csvDe(dias(30)), '2026-11-20'); // dia 15 é hoje (2026-12-04)
  amb.estado.modulo = amb.saida();
  const regenerar = async (csv, extra = []) => {
    amb.fs.set('in.csv', csv);
    amb.fs.delete('out.js');
    return executar([...ARGS, ...extra], amb.deps);
  };

  assert.equal(await regenerar(csvDe(dias(30))), 0, amb.log()); // sem mudança
  assert.equal(await regenerar(csvDe(dias(30, { 3: { ano: 2021 } }))), 1);
  assert.match(amb.log(), /já publicado\(s\) mudaram: 3/);
  assert.equal(amb.fs.has('out.js'), false);
  assert.equal(await regenerar(csvDe(dias(30, { 15: { inicio: '9' } }))), 1); // o de hoje também
  assert.equal(await regenerar(csvDe(dias(30, { 3: { ano: 2021 } })), ['--forcar']), 0);
  assert.equal(filaDe(amb.saida(), amb.chave).dias[2].resposta.ano, 2021);

  assert.equal(await regenerar(csvDe(dias(30, { 16: { ano: 2021 }, 30: { fonte: 'https://novo' } }))), 0); // futuros
  // Estender a fila: dias 31 e 32 no fim, sem --forcar.
  assert.equal(await regenerar(csvDe(dias(32)), []), 1); // falta o Deezer falso de 32 dias: o dia 31 não existe lá
  amb.deps.fetchFn = deezerDe(32).fetchFn;
  assert.equal(await regenerar(csvDe(dias(32))), 0, amb.log());
  assert.equal(amb.saida().totalDias, 32);
  // Tirar dia publicado também é mudança.
  assert.equal(await regenerar(csvDe(dias(10).concat(dias(32).slice(15)).map((l, k) => ({ ...l, dia: k + 1 })))), 1);
  // O inicio não muda depois de passar, a menos que se force.
  assert.equal(await regenerar(csvDe(dias(32)), ['--inicio=2026-11-21']), 1);
  assert.match(amb.log(), /inicio já passou/);
  assert.equal(await regenerar(csvDe(dias(32)), ['--inicio=2026-11-21', '--forcar']), 0);
});

test('diasPublicadosAlterados só olha dias com data até hoje e ignora a capa', () => {
  const dia = (n, extra = {}) => ({ dia: n, opcoes: [{ titulo: `t${n}`, artista: 'a' }], correta: 0, resposta: { titulo: `t${n}`, deezerId: n, capa: 'x', inicio: 0, ...extra } });
  const antiga = { dias: [dia(1), dia(2), dia(3)] };
  const nova = { dias: [dia(1, { capa: 'y' }), dia(2, { inicio: 1 }), dia(3, { inicio: 1 })] };
  assert.deepEqual(diasPublicadosAlterados(antiga, nova, '2026-12-03', '2026-12-04'), [2]);
  assert.deepEqual(diasPublicadosAlterados(antiga, nova, '2026-12-05', '2026-12-04'), []);
  assert.deepEqual(diasPublicadosAlterados(antiga, { dias: [dia(1)] }, '2026-12-02', '2026-12-04'), [2, 3]);
});

// ================= Chave, ouvir, verificar =================

test('--gerar-chave grava no .env.local sem imprimir o valor e recusa se já existe', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'pa-chave-'));
  try {
    const arquivoEnv = join(pasta, '.env.local');
    const logs = [];
    const deps = { arquivoEnv, log: (m) => logs.push(m) };

    assert.equal(await executar(['--gerar-chave'], deps), 0);
    const texto = await readFile(arquivoEnv, 'utf8');
    const m = /^PRIMEIRO_ACORDE_CHAVE=(.+)\n$/.exec(texto);
    assert.ok(m, 'linha gravada');
    assert.equal(Buffer.from(m[1], 'base64').length, 32);
    assert.deepEqual(logs, ['Chave gravada em .env.local. Copie o valor para a Vercel (Production e Preview; a Preview serve para testar na staging).']);
    assert.ok(!logs.join('').includes(m[1]));

    // Já existe: recusa e não mexe no arquivo.
    logs.length = 0;
    assert.equal(await executar(['--gerar-chave'], deps), 1);
    assert.equal(await readFile(arquivoEnv, 'utf8'), texto);
    assert.deepEqual(logs, ['Já existe PRIMEIRO_ACORDE_CHAVE no .env.local; apague a linha se quiser outra chave (a fila publicada precisará ser regenerada).']);
    assert.ok(!logs.join('').includes(m[1]));

    // Arquivo existente sem a variável (e sem quebra de linha final): acrescenta no fim.
    const outro = join(pasta, 'outro.env.local');
    await writeFile(outro, 'OUTRA=1', 'utf8');
    assert.equal(await executar(['--gerar-chave'], { ...deps, arquivoEnv: outro }), 0);
    assert.match(await readFile(outro, 'utf8'), /^OUTRA=1\nPRIMEIRO_ACORDE_CHAVE=.+\n$/);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test('--ouvir=N imprime a prévia com #t= e a anotação', async () => {
  const amb = ambiente({ csv: csvDe(dias(3, { 2: { inicio: '12.5', anotacao: 'refrão no meio' } })), n: 3 });
  assert.equal(await executar([...ARGS, '--ouvir=2'], { ...amb.deps, env: {} }), 0, amb.log());
  assert.match(amb.log(), /#t=12\.5,20\.5/);
  assert.match(amb.log(), /refrão no meio/);
  assert.equal(await executar([...ARGS, '--ouvir=9'], amb.deps), 1);
});

test('--verificar confere os dias de hoje em diante e sai com 1 se houver problema', async () => {
  const amb = await publicar(csvDe(dias(30)), '2026-11-20');
  amb.estado.modulo = amb.saida();
  amb.estado.logs.length = 0;
  assert.equal(await executar(['--saida=out.js', '--verificar'], { ...amb.deps, fetchFn: deezerDe(30).fetchFn }), 0, amb.log());
  assert.match(amb.log(), /de 2026-11-20 até 2026-12-19/);
  assert.match(amb.log(), /16 dia\(s\) conferido\(s\) · 0 problema/); // dias 15 a 30

  amb.estado.logs.length = 0;
  const ruim = deezerDe(30, { 20: { readable: false }, 21: { explicit_lyrics: true }, 22: { available_countries: ['BR'] }, 10: { preview: '' } });
  assert.equal(await executar(['--saida=out.js', '--verificar'], { ...amb.deps, fetchFn: ruim.fetchFn }), 1);
  assert.match(amb.log(), /dia 20 .*readable: false/);
  assert.match(amb.log(), /dia 21 .*letra explícita/);
  assert.match(amb.log(), /dia 22 .*indisponível em US/);
  assert.doesNotMatch(amb.log(), /dia 10 /); // já foi ao ar há dias
  assert.equal(await executar(['--saida=out.js', '--verificar'], { ...amb.deps, env: {} }), 1);
});

test('--verificar avisa que a fila está acabando (até 7 dias) ou já acabou, e sai com 1', async () => {
  const casos = [
    ['2026-11-10', /a fila acaba em 5 dia\(s\)/], // último dia 2026-12-09
    ['2026-11-05', /a fila acaba em 0 dia\(s\)/], // último dia 2026-12-04 (hoje)
    ['2026-11-01', /a fila acabou há 4 dia\(s\)/], // último dia 2026-11-30
  ];
  for (const [inicio, esperado] of casos) {
    const amb = await publicar(csvDe(dias(30)), inicio);
    amb.estado.modulo = amb.saida();
    amb.estado.logs.length = 0;
    assert.equal(await executar(['--saida=out.js', '--verificar'], { ...amb.deps, fetchFn: deezerDe(30).fetchFn }), 1, inicio);
    assert.match(amb.log(), esperado, inicio);
  }
});

test('moduloComoTexto gera um módulo JS que o T0 valida', () => {
  const texto = moduloComoTexto({
    versao: 1, formato: 'cifrado', inicio: null, geradoEm: '2026-12-04T12:00:00.000Z', totalDias: 30,
    cifra: { iv: 'AAAAAAAAAAAAAAAA', tag: 'AAAAAAAAAAAAAAAAAAAAAA==', dados: 'AAAA' },
  });
  assert.match(texto, /^\/\/ Gerado por scripts\/jogos\/primeiro-acorde\/fila\.mjs/);
  assert.deepEqual(validarModuloFila(moduloDeTexto(texto)), { ok: true, erros: [] });
});
