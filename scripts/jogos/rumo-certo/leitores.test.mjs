// Testes dos leitores de ZIP e DBF (docs/jogos/rumo-certo/PLANO.md, seção 11.2): arquivos falsos pequenos, entrada hostil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extrairDoZip, extrairEntrada, listarZip, lerDbf, codificacaoDoCpg, LIMITE_EXTRACAO } from './leitores.mjs';
import { montarDbf, montarZip } from './apoio-testes.mjs';

const TEXTO = 'ação '.repeat(500);

test('ZIP: entradas deflate e stored, com pasta no nome e maiúsculas diferentes', () => {
  const zip = montarZip([
    { nome: 'pasta/Um.TXT', dados: TEXTO, metodo: 'deflate' },
    { nome: 'dois.txt', dados: 'curto', metodo: 'stored' },
    { nome: 'vazio.txt', dados: '', metodo: 'stored' },
  ]);
  assert.deepEqual(listarZip(zip).map((e) => e.nome), ['pasta/Um.TXT', 'dois.txt', 'vazio.txt']);
  const achados = extrairDoZip(zip, ['um.txt', 'DOIS.txt', 'vazio.txt']);
  assert.equal(achados.get('um.txt').toString('utf8'), TEXTO);
  assert.equal(achados.get('dois.txt').toString('utf8'), 'curto');
  assert.equal(achados.get('vazio.txt').length, 0);
  assert.throws(() => extrairDoZip(zip, ['nao-existe.txt']), /sem o arquivo esperado/);
});

test('ZIP: arquivo corrompido ou hostil é recusado sem travar e sem repetir o conteúdo', () => {
  const zip = montarZip([{ nome: 'a.txt', dados: TEXTO }]);
  assert.throws(() => listarZip(Buffer.alloc(0)), /ZIP inválido/);
  assert.throws(() => listarZip(Buffer.from('isto não é um zip, só texto qualquer com mais de vinte e dois bytes')), /sem diretório central/);
  assert.throws(() => listarZip(zip.subarray(0, zip.length - 10)), /ZIP inválido/);
  // Dados comprimidos estragados.
  const estragado = Buffer.from(zip);
  for (let i = 40; i < 60; i++) estragado[i] = 0xff;
  assert.throws(() => extrairDoZip(estragado, ['a.txt']), /ZIP inválido/);
  // Tamanho declarado diferente do real.
  const entradas = listarZip(zip);
  assert.throws(() => extrairEntrada(zip, { ...entradas[0], tamanho: entradas[0].tamanho - 1 }), /ZIP inválido/);
  assert.throws(() => extrairEntrada(zip, { ...entradas[0], tamanho: entradas[0].tamanho + 5 }), /ZIP inválido/);
  // Deslocamento fora do arquivo, entrada gigante e método desconhecido.
  assert.throws(() => extrairEntrada(zip, { ...entradas[0], deslocamento: zip.length + 100 }), /ZIP inválido/);
  assert.throws(() => extrairEntrada(zip, { ...entradas[0], tamanho: LIMITE_EXTRACAO + 1 }), /grande demais/);
  assert.throws(() => extrairEntrada(zip, { ...entradas[0], metodo: 99 }), /método/);
  // Diretório central apontando para fora.
  const fora = Buffer.from(zip);
  fora.writeUInt32LE(zip.length + 1000, zip.length - 22 + 16);
  assert.throws(() => listarZip(fora), /ZIP inválido/);
  // Bomba de descompressão: declara 10 bytes, mas o conteúdo real é bem maior.
  const bomba = montarZip([{ nome: 'b.txt', dados: 'x'.repeat(100000) }]);
  const e = listarZip(bomba)[0];
  assert.throws(() => extrairEntrada(bomba, { ...e, tamanho: 10 }), /ZIP inválido/);
});

const CAMPOS = [{ nome: 'CD_MUN', tamanho: 7 }, { nome: 'NM_MUN', tamanho: 30 }, { nome: 'OUTRO', tamanho: 5 }];

test('DBF: campos em UTF-8, registro apagado ignorado e só os campos pedidos', () => {
  const dbf = montarDbf(CAMPOS, [
    { CD_MUN: '1000001', NM_MUN: "Vila d'Água Inventada", OUTRO: 'a' },
    { CD_MUN: '9999999', NM_MUN: 'Apagado', OUTRO: 'b' },
    { CD_MUN: '1000002', NM_MUN: 'Cidade Fictícia do Ão', OUTRO: 'c' },
  ], { apagados: [1] });
  const tudo = lerDbf(dbf);
  assert.deepEqual(tudo.campos.map((c) => c.nome), ['CD_MUN', 'NM_MUN', 'OUTRO']);
  assert.deepEqual(tudo.registros.map((r) => r.CD_MUN), ['1000001', '1000002']);
  assert.equal(tudo.registros[1].NM_MUN, 'Cidade Fictícia do Ão');
  const so = lerDbf(dbf, { campos: ['NM_MUN'] });
  assert.deepEqual(Object.keys(so.registros[0]), ['NM_MUN']);
});

test('DBF: codificação Latin-1 pelo .cpg', () => {
  const dbf = montarDbf(CAMPOS, [{ CD_MUN: '1', NM_MUN: 'Maranhão', OUTRO: '' }], { codificacao: 'latin1' });
  assert.equal(lerDbf(dbf, { codificacao: codificacaoDoCpg('ISO-8859-1') }).registros[0].NM_MUN, 'Maranhão');
  assert.equal(codificacaoDoCpg('UTF-8'), 'utf-8');
  assert.equal(codificacaoDoCpg(null), 'utf-8');
  assert.equal(codificacaoDoCpg('1252'), 'windows-1252');
  assert.throws(() => codificacaoDoCpg('SHIFT_JIS'), /codificação/);
});

test('DBF: cabeçalho corrompido ou com registros a menos é recusado', () => {
  const dbf = montarDbf(CAMPOS, [{ CD_MUN: '1', NM_MUN: 'a', OUTRO: '' }]);
  assert.throws(() => lerDbf(Buffer.alloc(10)), /DBF inválido/);
  assert.throws(() => lerDbf(dbf.subarray(0, 100)), /DBF inválido/);
  const muitos = Buffer.from(dbf);
  muitos.writeUInt32LE(4000000000, 4);
  assert.throws(() => lerDbf(muitos), /DBF inválido/);
  const semCampos = Buffer.from(dbf);
  semCampos.writeUInt16LE(5, 8);
  assert.throws(() => lerDbf(semCampos), /DBF inválido/);
  const registroCurto = Buffer.from(dbf);
  registroCurto.writeUInt16LE(3, 10);
  assert.throws(() => lerDbf(registroCurto), /DBF inválido/);
});
