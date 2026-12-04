import test from 'node:test';
import assert from 'node:assert/strict';
import { lerCsv, campoCsv } from './csv.mjs';
import { albumSuspeito, criarClienteDeezer, faixaSuspeita, pontuar, tituloBase } from './deezer.mjs';
import { COLUNAS, executar, idsDoCatalogo, lerArgs, montarCatalogo, validarLinhas } from './catalogo.mjs';
import { validarCatalogo } from '../../../src/jogos/disco-de-ouro/contrato.js';

const CAPA = (n) => `https://cdn-images.dzcdn.net/images/cover/${String(n).padStart(32, '0')}/250x250-000000-80-0-0.jpg`;
const PREVIA = 'https://cdnt-preview.dzcdn.net/api/1/1/a.mp3?hdnea=exp=1';

// ---- Deezer falso: faixas por id, álbuns por id, busca por título ----
function deezerFalso({ faixas, albuns }) {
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
      corpo = { data: faixas.filter((f) => q.includes(f.title.toLowerCase().replace(/ \(.*\)$/, ''))) };
    } else corpo = { error: { code: 800 } };
    return { ok: true, json: async () => corpo };
  };
  return { fetchFn, chamadas };
}
const faixa = (id, title, artista, albumId, albumTitle, extra = {}) => ({
  id, title, readable: true, preview: PREVIA, artist: { name: artista }, album: { id: albumId, title: albumTitle, cover_medium: CAPA(albumId) }, ...extra,
});
const semEspera = { intervaloMs: 0, esperarFn: async () => {} };

test('lerCsv entende aspas, vírgulas, "" e CRLF', () => {
  const csv = lerCsv('﻿a,b,c\r\n1,"x, y","diz ""oi"""\r\n2,"linha\nquebrada",z\n\n');
  assert.deepEqual(csv.cabecalho, ['a', 'b', 'c']);
  assert.equal(csv.linhas.length, 2);
  assert.deepEqual(csv.linhas[0].valores, { a: '1', b: 'x, y', c: 'diz "oi"' });
  assert.equal(csv.linhas[1].valores.b, 'linha\nquebrada');
  assert.equal(csv.linhas[1].numero, 3);
  assert.throws(() => lerCsv('a,b\n1,2,3\n'), /linha 2 tem 3 colunas/);
  assert.throws(() => lerCsv('a\n"aberta\n'), /aspas sem fechar/);
  assert.equal(campoCsv('a,b'), '"a,b"');
  assert.equal(campoCsv('ok'), 'ok');
});

test('tituloBase ignora sufixos de versão; albumSuspeito pega coletâneas', () => {
  assert.equal(tituloBase('Azul da Cor do Mar (Remasterizado)'), 'azul-da-cor-do-mar');
  assert.equal(tituloBase('Sina - Ao Vivo'), 'sina');
  assert.equal(tituloBase('(Nothing But) Flowers'), 'nothing-but-flowers');
  assert.ok(albumSuspeito('Perfil'));
  assert.ok(albumSuspeito('Tim Maia - Ao Vivo'));
  assert.ok(albumSuspeito('Novo Millennium'));
  assert.ok(!albumSuspeito('Tim Maia 1970'));
  assert.ok(!albumSuspeito('Clube da Esquina'));
  assert.ok(faixaSuspeita('Fio Maravilha (Nond Club Mix)'));
  assert.ok(faixaSuspeita('Velha Infância (Bruno Martini Remix)'));
  assert.ok(faixaSuspeita('Lua de São Jorge (Remixed Original Version)'));
  assert.ok(!faixaSuspeita('Muito Estranho (Cuida Bem de Mim)'));
});

test('pontuar exige título e artista e penaliza álbum suspeito', () => {
  const linha = { titulo: 'Azul da Cor do Mar', artista: 'Tim Maia' };
  const original = pontuar(linha, faixa(1, 'Azul Da Cor Do Mar', 'Tim Maia', 10, 'Tim Maia 1970'));
  const coletanea = pontuar(linha, faixa(2, 'Azul da Cor do Mar', 'Tim Maia', 11, 'Perfil'));
  const outra = pontuar(linha, faixa(3, 'Outra', 'Tim Maia', 12, 'X'));
  assert.equal(original.titulo, 100);
  assert.ok(original.total > coletanea.total);
  assert.equal(outra.titulo, 0);
  assert.equal(pontuar({ titulo: 'BR-3', artista: 'Tony Tornado' }, faixa(4, 'BR3', 'Tony Tornado', 1, 'X')).titulo, 100);
});

function linhaCsv(o) {
  return COLUNAS.map((c) => campoCsv(o[c] ?? '')).join(',');
}
function csvDe(linhas) {
  return [COLUNAS.join(','), ...linhas.map(linhaCsv)].join('\n');
}
const base = (ano, i, extra = {}) => ({
  ano, titulo: `Musica ${ano} ${i}`, artista: `Artista ${i}`, genero: 'mpb', fonte: 'https://pt.wikipedia.org/wiki/X', revisado: 'sim', ...extra,
});

test('validarLinhas aponta cada erro com o número da linha', () => {
  const csv = lerCsv(csvDe([
    base(1969, 0),
    base(1970, 1, { genero: 'kpop' }),
    base(1970, 2, { deezer_id: 'abc', inicio: '27' }),
    base(1970, 3, { fonte: 'wikipedia' }),
    base(1970, 4, { revisado: 'talvez' }),
    base(1970, 5, { revisado: 'nao' }),
    base(1970, 6, { titulo: 'Musica 1970 5', artista: 'ARTISTA 5' }),
  ]));
  const { erros } = validarLinhas(csv, { parcial: true, rascunho: false });
  const texto = erros.join('\n');
  assert.match(texto, /linha 2: ano "1969"/);
  assert.match(texto, /linha 3: gênero "kpop"/);
  assert.match(texto, /linha 4: deezer_id "abc"/);
  assert.match(texto, /linha 4: inicio "27"/);
  assert.match(texto, /linha 5: fonte deve ser um link/);
  assert.match(texto, /linha 6: revisado deve ser/);
  assert.match(texto, /linha 7: linha não revisada/);
  assert.match(texto, /linha 8: mesma música da linha 7/);
  assert.match(texto, /1970: tem 6 músicas/);
});

test('validarLinhas: cabeçalho incompleto e anos faltando no modo final', () => {
  assert.match(validarLinhas(lerCsv('ano,titulo\n1970,x\n'), { parcial: true, rascunho: false }).erros[0], /colunas faltando/);
  const csv = lerCsv(csvDe(Array.from({ length: 10 }, (_, i) => base(1970, i))));
  assert.match(validarLinhas(csv, { parcial: false, rascunho: false }).erros.join('\n'), /faltam anos: 1971/);
  assert.deepEqual(validarLinhas(csv, { parcial: true, rascunho: false }).erros, []);
});

test('resolver prefere a versão com álbum do ano certo e avisa coletânea', async () => {
  const faixas = [
    faixa(2, 'Azul da Cor do Mar', 'Tim Maia', 20, 'Perfil'),
    faixa(1, 'Azul Da Cor Do Mar', 'Tim Maia', 10, 'Tim Maia 1970'),
  ];
  const albuns = {
    10: { id: 10, title: 'Tim Maia 1970', release_date: '1970-01-01', cover_medium: CAPA(10) },
    20: { id: 20, title: 'Perfil', release_date: '2004-01-01', cover_medium: CAPA(20) },
  };
  const { fetchFn } = deezerFalso({ faixas, albuns });
  const cliente = criarClienteDeezer({ fetchFn, ...semEspera });
  const r = await cliente.resolver({ ano: 1970, titulo: 'Azul da Cor do Mar', artista: 'Tim Maia', deezerId: null });
  assert.equal(r.situacao, 'ok');
  assert.equal(r.deezerId, 1);
  assert.equal(r.capa, CAPA(10));
  assert.equal(r.anoAlbum, 1970);
  assert.deepEqual(r.avisos, ['1 outra(s) versão(ões) no Deezer']);

  const fixada = await cliente.resolver({ ano: 1970, titulo: 'Azul da Cor do Mar', artista: 'Tim Maia', deezerId: 2 });
  assert.equal(fixada.deezerId, 2);
  assert.match(fixada.avisos.join(';'), /parece coletânea/);
  assert.match(fixada.avisos.join(';'), /álbum de 2004, depois de 1970/);
});

test('resolver: sem prévia e não encontrada', async () => {
  const faixas = [faixa(5, 'Sem Previa', 'Fulano', 50, 'Disco', { preview: '' })];
  const albuns = { 50: { id: 50, title: 'Disco', release_date: '1980-01-01', cover_medium: CAPA(50) } };
  const cliente = criarClienteDeezer({ fetchFn: deezerFalso({ faixas, albuns }).fetchFn, ...semEspera });
  const r = await cliente.resolver({ ano: 1980, titulo: 'Sem Previa', artista: 'Fulano', deezerId: null });
  assert.equal(r.situacao, 'sem_previa');
  const n = await cliente.resolver({ ano: 1980, titulo: 'Inexistente', artista: 'Ninguém', deezerId: null });
  assert.equal(n.situacao, 'nao_encontrada');
});

test('resolver: letra explícita perde para a versão limpa; sem versão limpa, a faixa não toca', async () => {
  const faixas = [
    faixa(7, 'Baile', 'MC Fulano', 70, 'Baile', { explicit_lyrics: true, explicit_content_lyrics: 1 }),
    faixa(8, 'Baile (Versão Limpa)', 'MC Fulano', 80, 'Baile', { explicit_lyrics: false, explicit_content_lyrics: 3 }),
    faixa(9, 'Outro Baile', 'MC Ciclano', 90, 'Outro', { explicit_lyrics: true, explicit_content_lyrics: 1 }),
  ];
  const albuns = Object.fromEntries([70, 80, 90].map((id) => [String(id), { id, title: 'Baile', release_date: '2016-01-01', cover_medium: CAPA(id) }]));
  const cliente = criarClienteDeezer({ fetchFn: deezerFalso({ faixas, albuns }).fetchFn, ...semEspera });
  const limpa = await cliente.resolver({ ano: 2016, titulo: 'Baile', artista: 'MC Fulano', deezerId: null });
  assert.equal(limpa.situacao, 'ok');
  assert.equal(limpa.deezerId, 8);
  const so = await cliente.resolver({ ano: 2016, titulo: 'Outro Baile', artista: 'MC Ciclano', deezerId: null });
  assert.equal(so.situacao, 'explicita');
  assert.equal(so.previa, false);
  assert.match(so.avisos.join(';'), /troque a música/);
  const fixada = await cliente.resolver({ ano: 2016, titulo: 'Baile', artista: 'MC Fulano', deezerId: 7 });
  assert.equal(fixada.situacao, 'explicita');
  assert.match(fixada.avisos.join(';'), /use a versão limpa/);
});

test('resolver: remix perde para a gravação ao vivo', async () => {
  const faixas = [
    faixa(11, 'Deixa Eu (Remix)', 'Murilo Huff', 110, 'Deixa Eu (Remix)'),
    faixa(12, 'Deixa Eu (Ao Vivo)', 'Murilo Huff', 120, 'Ao Vivo em Goiânia'),
  ];
  const albuns = {
    110: { id: 110, title: 'Deixa Eu (Remix)', release_date: '2026-03-01', cover_medium: CAPA(110) },
    120: { id: 120, title: 'Ao Vivo em Goiânia', release_date: '2025-11-01', cover_medium: CAPA(120) },
  };
  const cliente = criarClienteDeezer({ fetchFn: deezerFalso({ faixas, albuns }).fetchFn, ...semEspera });
  const r = await cliente.resolver({ ano: 2026, titulo: 'Deixa Eu', artista: 'Murilo Huff', deezerId: null });
  assert.equal(r.deezerId, 12);
});

function arquivos(inicial) {
  const fs = new Map(Object.entries(inicial));
  return {
    fs,
    lerArquivo: async (p) => {
      if (!fs.has(p)) throw new Error(`sem arquivo ${p}`);
      return fs.get(p);
    },
    gravarArquivo: async (p, c) => { fs.set(p, c); },
  };
}
function deezerDoAno(ano, { semPrevia = [] } = {}) {
  const faixas = Array.from({ length: 10 }, (_, i) => faixa(100 + i, `Musica ${ano} ${i}`, `Artista ${i}`, 900 + i, `Album ${i}`,
    semPrevia.includes(i) ? { preview: '' } : {}));
  const albuns = Object.fromEntries(faixas.map((f) => [String(f.album.id), { ...f.album, release_date: `${ano}-01-01` }]));
  return deezerFalso({ faixas, albuns });
}

test('executar --parcial gera catálogo válido e relatório', async () => {
  const csv = csvDe(Array.from({ length: 10 }, (_, i) => base(1970, i)));
  const a = arquivos({ 'in.csv': csv });
  const logs = [];
  const codigo = await executar(['--parcial', '--entrada=in.csv', '--saida=out.json', '--relatorio=rel.md'], {
    ...a, ...semEspera, fetchFn: deezerDoAno(1970).fetchFn, log: (m) => logs.push(m), agora: new Date('2026-12-03T12:00:00Z'),
  });
  assert.equal(codigo, 0, logs.join('\n'));
  const cat = JSON.parse(a.fs.get('out.json'));
  assert.deepEqual(validarCatalogo(cat, { modo: 'parcial' }), { ok: true, erros: [] });
  assert.equal(cat.anos['1970'][0].id, 'song-1970-musica-1970-0');
  assert.deepEqual(cat.anos['1970'][0].audio, { fonte: 'deezer', deezerId: 100, inicio: 0, duracao: 20 });
  assert.equal(cat.rascunho, undefined);
  assert.match(a.fs.get('rel.md'), /Sem aviso \| 10/);
});

test('executar recusa faixa sem prévia, exceto no --rascunho', async () => {
  const csv = csvDe(Array.from({ length: 10 }, (_, i) => base(1970, i, i === 3 ? { revisado: 'nao' } : {})));
  const falso = () => deezerDoAno(1970, { semPrevia: [2] }).fetchFn;
  const a = arquivos({ 'in.csv': csv });
  const comum = { ...semEspera, log: () => {}, agora: new Date('2026-12-03T12:00:00Z') };
  const recusa = await executar(['--parcial', '--entrada=in.csv', '--saida=out.json', '--relatorio=rel.md'], { ...a, ...comum, fetchFn: falso() });
  assert.equal(recusa, 1);
  assert.equal(a.fs.has('out.json'), false);
  assert.match(a.fs.get('rel.md'), /linha 5: linha não revisada/);

  const ok = await executar(['--rascunho', '--entrada=in.csv', '--saida=out.json', '--relatorio=rel.md'], { ...a, ...comum, fetchFn: falso() });
  assert.equal(ok, 0);
  const cat = JSON.parse(a.fs.get('out.json'));
  assert.equal(cat.rascunho, true);
  assert.equal(cat.anos['1970'][2].audio, null);
  assert.match(a.fs.get('rel.md'), /sem_previa/);
});

test('--verificar aponta faixa que perdeu a prévia', async () => {
  const cat = {
    versao: 1, jogo: 'disco-de-ouro', edicao: 'todos-os-generos', geradoEm: '2026-12-03T12:00:00Z',
    anos: { 1970: [{ id: 'song-1970-a', titulo: 'A', artista: 'B', genero: 'mpb', audio: { fonte: 'deezer', deezerId: 7, inicio: 0, duracao: 20 }, capa: null }] },
  };
  const a = arquivos({ 'out.json': JSON.stringify(cat) });
  const { fetchFn } = deezerFalso({ faixas: [faixa(7, 'A', 'B', 1, 'X', { readable: false })], albuns: {} });
  const codigo = await executar(['--verificar', '--saida=out.json', '--relatorio=ver.md'], { ...a, ...semEspera, fetchFn, log: () => {} });
  assert.equal(codigo, 1);
  assert.match(a.fs.get('ver.md'), /faixa 7 sem prévia/);

  // Faixa que passou a ter letra explícita também aparece (D28).
  const b = arquivos({ 'out.json': JSON.stringify(cat) });
  const explicita = deezerFalso({ faixas: [faixa(7, 'A', 'B', 1, 'X', { explicit_lyrics: true, explicit_content_lyrics: 1 })], albuns: {} });
  assert.equal(await executar(['--verificar', '--saida=out.json', '--relatorio=ver.md'], { ...b, ...semEspera, fetchFn: explicita.fetchFn, log: () => {} }), 1);
  assert.match(b.fs.get('ver.md'), /faixa 7 passou a ter letra explícita/);
});

test('lerArgs recusa argumento desconhecido', () => {
  assert.throws(() => lerArgs(['--qualquer']), /argumento desconhecido/);
  assert.equal(lerArgs(['--rascunho']).parcial, true);
});

test('faixa ao vivo ou remaster é suspeita pelo título', () => {
  assert.ok(faixaSuspeita('Detalhes (Ao Vivo)'));
  assert.ok(faixaSuspeita('Sina - Remastered 2004'));
  assert.ok(!faixaSuspeita('Azul da Cor do Mar'));
  const linha = { titulo: 'Detalhes', artista: 'Roberto Carlos' };
  assert.ok(pontuar(linha, faixa(1, 'Detalhes', 'Roberto Carlos', 1, 'Roberto Carlos 1971')).total
    > pontuar(linha, faixa(2, 'Detalhes (Ao Vivo)', 'Roberto Carlos', 2, 'Roberto Carlos 1985')).total);
});

test('ids publicados não mudam, mesmo quando sai a música que colidia', () => {
  const linha = (numero, titulo, artista) => ({ linha: { numero, ano: 1999, titulo, artista, genero: 'mpb', inicio: 0 }, r: { previa: false } });
  const agora = new Date('2026-12-03T12:00:00Z');
  const v1 = montarCatalogo([linha(2, 'Sozinho', 'Artista A'), linha(3, 'Sozinho', 'Artista B')], { rascunho: true, agora });
  assert.deepEqual(v1.anos['1999'].map((m) => m.id), ['song-1999-sozinho', 'song-1999-sozinho-artista-b']);
  const v2 = montarCatalogo([linha(2, 'Sozinho', 'Artista B'), linha(3, 'Outra', 'C')], { rascunho: true, agora, idsPublicados: idsDoCatalogo(v1) });
  assert.deepEqual(v2.anos['1999'].map((m) => m.id), ['song-1999-sozinho-artista-b', 'song-1999-outra']);
  const v3 = montarCatalogo([linha(2, 'Sozinho', 'Artista D')], { rascunho: true, agora, idsPublicados: idsDoCatalogo(v1) });
  assert.equal(v3.anos['1999'][0].id, 'song-1999-sozinho-artista-d');
});

test('CSV com erro para antes de chamar o Deezer', async () => {
  const csv = csvDe([base(1970, 0, { genero: 'kpop' })]);
  const a = arquivos({ 'in.csv': csv });
  const { fetchFn, chamadas } = deezerDoAno(1970);
  const codigo = await executar(['--parcial', '--entrada=in.csv', '--saida=out.json', '--relatorio=rel.md'], { ...a, ...semEspera, fetchFn, log: () => {} });
  assert.equal(codigo, 1);
  assert.equal(chamadas.length, 0);
  assert.match(a.fs.get('rel.md'), /gênero "kpop"/);
});

test('coletânea perde para o álbum de estúdio mesmo com o ano mais próximo', async () => {
  const faixas = [
    faixa(31, 'Let Me Sing, Let Me Sing', 'Raul Seixas', 310, 'Raul Seixas'),
    faixa(32, 'Let Me Sing, Let Me Sing', 'Raul Seixas', 320, 'Grandes Momentos'),
  ];
  const albuns = {
    310: { id: 310, title: 'Raul Seixas', release_date: '2009-01-01', record_type: 'album', cover_medium: CAPA(310) },
    320: { id: 320, title: 'Grandes Momentos', release_date: '1975-01-01', record_type: 'compile', cover_medium: CAPA(320) },
  };
  const cliente = criarClienteDeezer({ fetchFn: deezerFalso({ faixas, albuns }).fetchFn, ...semEspera });
  const r = await cliente.resolver({ ano: 1972, titulo: 'Let Me Sing, Let Me Sing', artista: 'Raul Seixas', deezerId: null });
  assert.equal(r.deezerId, 31);
});
