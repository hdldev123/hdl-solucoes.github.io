// Testes da tabela gerada (docs/jogos/rumo-certo/PLANO.md, seção 11.4): contagem, ordem, capitais, coordenadas e litoral.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import tabela from './municipios.gerado.js';
import { montarIndice } from './tabela.js';
import { CAPITAIS, codigoPlausivel, ufDoCodigo } from './geo.js';

// Nome de cada capital, para provar que o código de CAPITAIS é o da cidade certa.
const NOMES_DAS_CAPITAIS = [
  'Porto Velho', 'Rio Branco', 'Manaus', 'Boa Vista', 'Belém', 'Macapá', 'Palmas', 'São Luís', 'Teresina', 'Fortaleza', 'Natal', 'João Pessoa',
  'Recife', 'Maceió', 'Aracaju', 'Salvador', 'Belo Horizonte', 'Vitória', 'Rio de Janeiro', 'São Paulo', 'Curitiba', 'Florianópolis',
  'Porto Alegre', 'Campo Grande', 'Cuiabá', 'Goiânia', 'Brasília',
];

test('formato e fontes do módulo gerado', () => {
  assert.equal(tabela.versao, 1);
  assert.match(tabela.geradoEm, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(tabela.fontes.length, 5);
  for (const f of tabela.fontes) {
    assert.match(f.nome, /^IBGE/);
    assert.match(f.url, /^https:\/\/(servicodados|apisidra|geoftp)\.ibge\.gov\.br\//);
    assert.match(f.coletadoEm, /^\d{4}-\d{2}-\d{2}$/);
  }
  const n = tabela.codigo.length;
  for (const coluna of ['nome', 'lat', 'lon', 'pop']) assert.equal(tabela[coluna].length, n, coluna);
});

test('contagem, ordem crescente, sem código repetido e todos plausíveis', () => {
  const n = tabela.codigo.length;
  assert.ok(n >= 5560 && n <= 5600, String(n));
  assert.ok(tabela.codigo.slice(1).every((d) => d > 0), 'diferenças positivas: ordem crescente e sem repetição');
  const indice = montarIndice(tabela);
  assert.equal(indice.porCodigo.size, n);
  for (const m of indice.lista) {
    assert.equal(codigoPlausivel(m.codigo), true);
    assert.equal(m.uf, ufDoCodigo(m.codigo));
    assert.ok(m.nome.trim() !== '' && m.nome === m.nome.trim());
    assert.ok(Number.isInteger(m.pop) && m.pop > 0);
  }
});

test('as 27 capitais estão na tabela, com o nome certo', () => {
  const indice = montarIndice(tabela);
  assert.equal(CAPITAIS.length, NOMES_DAS_CAPITAIS.length);
  CAPITAIS.forEach((c, i) => assert.equal(indice.porCodigo.get(c)?.nome, NOMES_DAS_CAPITAIS[i], String(c)));
});

test('coordenadas dentro do Brasil, em graus × 1.000 inteiros', () => {
  for (const [i, lat] of tabela.lat.entries()) {
    const lon = tabela.lon[i];
    assert.ok(Number.isInteger(lat) && Number.isInteger(lon));
    assert.ok(lat >= -34000 && lat <= 6000, `lat ${i}`);
    assert.ok(lon >= -74000 && lon <= -28000, `lon ${i}`);
  }
});

test('litoral contido na tabela, e a população estimada é rara', () => {
  const indice = montarIndice(tabela);
  assert.ok(tabela.litoral.length >= 270 && tabela.litoral.length <= 290);
  assert.equal(new Set(tabela.litoral).size, tabela.litoral.length);
  for (const c of tabela.litoral) assert.ok(indice.porCodigo.get(c)?.litoral, String(c));
  assert.equal(indice.lista.filter((m) => m.litoral).length, tabela.litoral.length);
  assert.ok(tabela.estimada.length <= 3);
  for (const c of tabela.estimada) assert.ok(indice.porCodigo.get(c)?.estimada);
  const grandes = indice.lista.filter((m) => m.pop >= 100000).length;
  assert.ok(grandes >= 300 && grandes <= 340, `${grandes} com 100 mil ou mais`);
});

test('a tabela gerada cabe em 90 KB comprimida com gzip', () => {
  const texto = readFileSync(new URL('./municipios.gerado.js', import.meta.url));
  assert.ok(gzipSync(texto).length < 90 * 1024);
});
