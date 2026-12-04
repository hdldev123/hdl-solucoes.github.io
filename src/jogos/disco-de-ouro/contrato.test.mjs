import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANOS, anoDoId, anosDoCatalogo, idDaMusica, indexarCatalogo, linkDeezer, percentual, slugificar,
  validarCatalogo,
} from './contrato.js';

const CAPA = 'https://cdn-images.dzcdn.net/images/cover/6fff1800943f08605efa4580b9006da3/250x250-000000-80-0-0.jpg';

function musica(ano, i, extra = {}) {
  return {
    id: `song-${ano}-musica-${i}`,
    titulo: `Música ${ano} ${i}`,
    artista: `Artista ${ano} ${i}`,
    genero: 'mpb',
    audio: { fonte: 'deezer', deezerId: 1000 + i, inicio: 0, duracao: 20 },
    capa: CAPA,
    ...extra,
  };
}
function catalogo(anos = [1970], mexer) {
  const c = {
    versao: 1,
    jogo: 'disco-de-ouro',
    edicao: 'todos-os-generos',
    geradoEm: '2026-12-03T12:00:00Z',
    anos: Object.fromEntries(anos.map((a) => [String(a), Array.from({ length: 10 }, (_, i) => musica(a, i))])),
  };
  if (mexer) mexer(c);
  return c;
}

test('os anos vão de 1970 a 2026 (57 anos)', () => {
  assert.equal(ANOS.length, 57);
  assert.equal(ANOS[0], 1970);
  assert.equal(ANOS.at(-1), 2026);
});

test('slug e id seguem song-<ano>-<slug>', () => {
  assert.equal(slugificar('Águas de Março!'), 'aguas-de-marco');
  assert.equal(slugificar('  Pais & Filhos '), 'pais-e-filhos');
  assert.equal(idDaMusica(1974, 'Ovelha Negra'), 'song-1974-ovelha-negra');
  assert.equal(idDaMusica(1974, 'Ovelha Negra', 'Rita Lee'), 'song-1974-ovelha-negra-rita-lee');
  assert.equal(idDaMusica(1980, '???'), 'song-1980-sem-titulo');
  assert.ok(slugificar('a'.repeat(200)).length <= 60);
});

test('anoDoId só aceita ids válidos de 1970 a 2026', () => {
  assert.equal(anoDoId('song-1970-x'), 1970);
  assert.equal(anoDoId('song-2025-a-b'), 2025);
  assert.equal(anoDoId('song-1969-x'), null);
  assert.equal(anoDoId('song-2026-x'), 2026);
  assert.equal(anoDoId('song-2027-x'), null);
  assert.equal(anoDoId('song-1970-X'), null);
  assert.equal(anoDoId('song-1970-'), null);
  assert.equal(anoDoId(1970), null);
});

test('catálogo parcial válido passa; o final exige os 57 anos', () => {
  assert.deepEqual(validarCatalogo(catalogo([1970, 1990]), { modo: 'parcial' }), { ok: true, erros: [] });
  const final = validarCatalogo(catalogo([1970]));
  assert.equal(final.ok, false);
  assert.match(final.erros.join('\n'), /faltam anos: 1971/);
  assert.equal(validarCatalogo(catalogo(ANOS)).ok, true);
});

test('catálogo final não aceita rascunho; o parcial aceita', () => {
  const c = catalogo(ANOS, (x) => { x.rascunho = true; });
  assert.match(validarCatalogo(c).erros.join('\n'), /não pode ser rascunho/);
  assert.equal(validarCatalogo(catalogo([1970], (x) => { x.rascunho = true; }), { modo: 'parcial' }).ok, true);
});

const casosInvalidos = [
  ['ano do id diferente da chave', (c) => { c.anos['1970'][0].id = 'song-1971-x'; }, /não é 1970/],
  ['id repetido', (c) => { c.anos['1970'][1].id = c.anos['1970'][0].id; }, /id repetido/],
  ['9 músicas no ano', (c) => { c.anos['1970'].pop(); }, /tem 9 músicas/],
  ['gênero fora da lista', (c) => { c.anos['1970'][0].genero = 'kpop'; }, /genero inválido/],
  ['trecho passa dos 30 s da prévia', (c) => { c.anos['1970'][0].audio.inicio = 15; }, /inicio \+ duracao/],
  ['deezerId não numérico', (c) => { c.anos['1970'][0].audio.deezerId = '123'; }, /deezerId/],
  ['capa de outro servidor', (c) => { c.anos['1970'][0].capa = 'https://exemplo.com/capa.jpg'; }, /capa deve ser/],
  ['mesma música duas vezes', (c) => { const [a, b] = c.anos['1970']; Object.assign(b, { titulo: a.titulo, artista: a.artista.toUpperCase() }); }, /mesma música/],
  ['título com espaço na ponta', (c) => { c.anos['1970'][0].titulo = ' Música'; }, /titulo deve ter/],
  ['ano fora do intervalo', (c) => { c.anos['1969'] = c.anos['1970']; }, /fora de 1970/],
  ['versão errada', (c) => { c.versao = 2; }, /versao deve ser 1/],
];
for (const [nome, mexer, esperado] of casosInvalidos) {
  test(`recusa: ${nome}`, () => {
    const r = validarCatalogo(catalogo([1970], mexer), { modo: 'parcial' });
    assert.equal(r.ok, false);
    assert.match(r.erros.join('\n'), esperado);
  });
}

test('audio e capa podem ser null (faixa sem prévia ou sem capa)', () => {
  const c = catalogo([1970], (x) => { x.anos['1970'][0].audio = null; x.anos['1970'][0].capa = null; });
  assert.equal(validarCatalogo(c, { modo: 'parcial' }).ok, true);
});

test('índice, anos e percentual', () => {
  const c = catalogo([1990, 1970]);
  assert.deepEqual(anosDoCatalogo(c), [1970, 1990]);
  const indice = indexarCatalogo(c);
  assert.equal(indice.size, 20);
  assert.equal(indice.get('song-1990-musica-3').ano, 1990);
  assert.equal(percentual(1, 3), 33.3);
  assert.equal(percentual(0, 0), 0);
  assert.equal(linkDeezer(543138072), 'https://www.deezer.com/track/543138072');
});
