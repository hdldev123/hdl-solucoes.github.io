// Cifra e validação da fila do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seções 4.4.3 e 4.4.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { AAD_FILA, chaveValida, cifrar, decifrar, gerarChave } from '../_lib/jogos/primeiro-acorde/cifra.js';
import { validarFila, validarModuloFila } from '../_lib/jogos/primeiro-acorde/validar-fila.js';
import exemplo from '../_lib/jogos/primeiro-acorde/fila.exemplo.js';
import gerada from '../_lib/jogos/primeiro-acorde/fila.gerada.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

// ---- cifra ----
test('cifra: ida e volta, com acentos', () => {
  const chave = gerarChave();
  const texto = JSON.stringify({ titulo: 'Hawái — ação' });
  assert.equal(decifrar(cifrar(texto, chave), chave), texto);
});

test('cifra: chave errada, dados adulterados e AAD diferente lançam', () => {
  const chave = gerarChave();
  const c = cifrar('segredo', chave);
  assert.throws(() => decifrar(c, gerarChave()));
  const dados = Buffer.from(c.dados, 'base64');
  dados[0] ^= 1;
  assert.throws(() => decifrar({ ...c, dados: dados.toString('base64') }, chave));
  const tag = Buffer.from(c.tag, 'base64');
  tag[0] ^= 1;
  assert.throws(() => decifrar({ ...c, tag: tag.toString('base64') }, chave));
  assert.throws(() => decifrar(c, chave, 'outro:aad'));
  assert.equal(decifrar(cifrar('x', chave, 'outro:aad'), chave, 'outro:aad'), 'x');
  assert.equal(AAD_FILA, 'primeiro-acorde:fila:v1');
});

test('cifra: duas cifras do mesmo texto têm IV diferente', () => {
  const chave = gerarChave();
  const a = cifrar('igual', chave);
  const b = cifrar('igual', chave);
  assert.notEqual(a.iv, b.iv);
  assert.equal(Buffer.from(a.iv, 'base64').length, 12);
  assert.equal(Buffer.from(a.tag, 'base64').length, 16);
});

test('cifra: cifrar com chave inválida lança', () => {
  assert.throws(() => cifrar('x', 'curta'));
});

test('chaveValida: só base64 de exatamente 32 bytes', () => {
  assert.equal(chaveValida(gerarChave()), true);
  assert.equal(chaveValida(Buffer.alloc(32, 1).toString('base64')), true);
  assert.equal(chaveValida(Buffer.alloc(16, 1).toString('base64')), false);
  assert.equal(chaveValida(Buffer.alloc(33, 1).toString('base64')), false);
  assert.equal(chaveValida('não é base64!'), false);
  assert.equal(chaveValida(''), false);
  assert.equal(chaveValida(undefined), false);
  assert.equal(chaveValida(123), false);
});

// ---- fila ----
test('exemplo: passa em parcial e falha em final', () => {
  assert.deepEqual(validarModuloFila(exemplo), { ok: true, erros: [] });
  assert.deepEqual(validarFila(exemplo.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  const final = validarFila(exemplo.fila, { modo: 'final' });
  assert.equal(final.ok, false);
  assert.ok(final.erros.some((e) => e.includes('rascunho')));
  assert.ok(final.erros.some((e) => e.includes('30 dias')));
});

test('fila.gerada.js é vazia ou cifrada (o repositório é público: nunca em texto puro)', () => {
  if (gerada === null) return;
  const v = validarModuloFila(gerada);
  assert.ok(v.ok, v.erros.join('; '));
  assert.equal(gerada.formato, 'cifrado');
  assert.equal(gerada.fila, undefined);
});

/** Cada caso estraga a fila de exemplo de um jeito; a mensagem esperada identifica a regra. */
const casosInvalidos = [
  ['versao errada', (f) => { f.versao = 2; }, 'versao'],
  ['jogo errado', (f) => { f.jogo = 'outro'; }, 'jogo'],
  ['geradoEm não ISO', (f) => { f.geradoEm = 'ontem'; }, 'geradoEm'],
  ['rascunho não booleano', (f) => { f.rascunho = 'sim'; }, 'rascunho'],
  ['dias vazio', (f) => { f.dias = []; }, 'dias'],
  ['lacuna na numeração', (f) => { f.dias[1].dia = 5; }, 'dia 2: dia deve ser 2'],
  ['3 opções', (f) => { f.dias[0].opcoes.pop(); }, 'dia 1: opcoes'],
  ['título com espaço na ponta', (f) => { f.dias[0].opcoes[0].titulo = ' Tusa'; }, 'dia 1: opcao 0'],
  ['título com mais de 120 caracteres', (f) => { f.dias[0].opcoes[1].titulo = 'a'.repeat(121); }, 'dia 1: opcao 1'],
  ['opção repetida no dia', (f) => { f.dias[0].opcoes[1] = { ...f.dias[0].opcoes[0] }; }, 'repete'],
  ['correta fora de 0 a 3', (f) => { f.dias[0].correta = 4; }, 'dia 1: correta'],
  ['resposta diferente de opcoes[correta]', (f) => { f.dias[0].correta = 0; }, 'mesmo titulo e artista'],
  ['ano abaixo do mínimo', (f) => { f.dias[0].resposta.ano = 2009; }, 'ano'],
  ['deezerId zero', (f) => { f.dias[0].resposta.deezerId = 0; }, 'deezerId'],
  ['capa fora do Deezer', (f) => { f.dias[0].resposta.capa = 'https://exemplo.com/capa.jpg'; }, 'capa'],
  ['inicio acima do máximo', (f) => { f.dias[0].resposta.inicio = 22.5; }, 'inicio'],
  ['inicio com 2 casas decimais', (f) => { f.dias[0].resposta.inicio = 1.25; }, 'inicio'],
  ['deezerId repetido entre dias', (f) => { f.dias[1].resposta.deezerId = f.dias[0].resposta.deezerId; }, 'deezerId repetido'],
  ['resposta repetida entre dias', (f) => {
    f.dias[1].opcoes[0] = { ...f.dias[0].opcoes[2] };
    f.dias[1].resposta.titulo = f.dias[0].resposta.titulo;
    f.dias[1].resposta.artista = f.dias[0].resposta.artista;
  }, 'resposta repetida'],
];

for (const [nome, estragar, trecho] of casosInvalidos) {
  test(`validarFila recusa: ${nome}`, () => {
    const f = clone(exemplo.fila);
    estragar(f);
    const r = validarFila(f, { modo: 'parcial' });
    assert.equal(r.ok, false);
    assert.ok(r.erros.some((e) => e.includes(trecho)), `esperava "${trecho}" em ${JSON.stringify(r.erros)}`);
  });
}

test('validarFila recusa o que não é objeto e mais de 400 dias', () => {
  assert.equal(validarFila(null, { modo: 'parcial' }).ok, false);
  const f = clone(exemplo.fila);
  f.dias = Array.from({ length: 401 }, (_, i) => ({ ...clone(f.dias[0]), dia: i + 1 }));
  assert.equal(validarFila(f, { modo: 'parcial' }).ok, false);
});

test('validarFila em final aceita 30 dias válidos', () => {
  const f = clone(exemplo.fila);
  f.rascunho = false;
  f.dias = Array.from({ length: 30 }, (_, i) => {
    const d = clone(exemplo.fila.dias[0]);
    d.dia = i + 1;
    d.opcoes = d.opcoes.map((o, j) => ({ titulo: `${o.titulo} ${i}`, artista: `${o.artista} ${j}` }));
    d.resposta.titulo = d.opcoes[d.correta].titulo;
    d.resposta.artista = d.opcoes[d.correta].artista;
    d.resposta.deezerId = 1000 + i;
    return d;
  });
  assert.deepEqual(validarFila(f, { modo: 'final' }), { ok: true, erros: [] });
});

test('validarModuloFila: cifrado válido e casos inválidos', () => {
  const chave = gerarChave();
  const cifra = cifrar('{}', chave);
  const bom = { versao: 1, formato: 'cifrado', inicio: '2026-12-15', geradoEm: '2026-12-10T12:00:00.000Z', totalDias: 30, cifra };
  assert.deepEqual(validarModuloFila(bom), { ok: true, erros: [] });
  assert.equal(validarModuloFila({ ...bom, inicio: null }).ok, true);
  const ruins = [
    null,
    { ...bom, versao: 2 },
    { ...bom, formato: 'xml' },
    { ...bom, inicio: '2026-02-30' },
    { ...bom, geradoEm: 'x' },
    { ...bom, totalDias: 0 },
    { ...bom, cifra: { ...cifra, iv: Buffer.alloc(8).toString('base64') } },
    { ...bom, cifra: { ...cifra, tag: Buffer.alloc(8).toString('base64') } },
    { ...bom, cifra: { ...cifra, dados: '' } },
    { versao: 1, formato: 'aberto', inicio: null, fila: 'x' },
  ];
  for (const m of ruins) assert.equal(validarModuloFila(m).ok, false, JSON.stringify(m)?.slice(0, 80));
});
