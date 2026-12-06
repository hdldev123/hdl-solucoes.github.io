// Testes de geo.js (docs/jogos/rumo-certo/PLANO.md, seção 11.1): código plausível, exceções do dígito verificador,
// distância e direção com coordenadas sintéticas. Nada de município de fila.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPITAIS, EXCECOES_DV, REGIOES, UFS, codigoPlausivel, digitoVerificador, distanciaKm, regiaoDoCodigo, rumo, setorDoRumo, ufDoCodigo } from './geo.js';
import tabela from './municipios.gerado.js';
import { montarIndice } from './tabela.js';

const codigos = montarIndice(tabela).lista.map((m) => m.codigo);

test('codigoPlausivel aceita todos os códigos da tabela gerada', () => {
  assert.ok(codigos.length > 5500);
  for (const c of codigos) assert.equal(codigoPlausivel(c), true, String(c));
});

test('as 9 exceções do dígito verificador são exatamente as da tabela atual', () => {
  const fogem = codigos.filter((c) => digitoVerificador(Math.floor(c / 10)) !== c % 10).sort((a, b) => a - b);
  assert.equal(EXCECOES_DV.length, 9);
  assert.deepEqual([...EXCECOES_DV].sort((a, b) => a - b), fogem);
});

test('codigoPlausivel recusa dígito errado, UF inexistente, tamanho errado, texto e decimal', () => {
  const bom = codigos[100];
  const dv = bom % 10;
  assert.equal(codigoPlausivel(bom), true);
  assert.equal(codigoPlausivel(bom - dv + ((dv + 1) % 10)), false, 'DV errado');
  const menor = Math.min(...codigos);
  const maior = Math.max(...codigos);
  for (const c of [menor - 1, maior + 1, 0, -1, Math.floor(bom / 10), bom * 10, 1000008, 3400004, 6000000, bom + 0.5, Number.NaN, Infinity]) {
    assert.equal(codigoPlausivel(c), false, String(c));
  }
  for (const c of [String(bom), null, undefined, {}, [], true, BigInt(bom)]) assert.equal(codigoPlausivel(c), false, String(c));
  // UF que não existe, mesmo com o DV certo.
  const uf34 = 3400000 + 100;
  assert.equal(codigoPlausivel(uf34 * 10 + digitoVerificador(uf34)), false);
});

test('UFs, regiões e capitais', () => {
  assert.equal(Object.keys(UFS).length, 27);
  assert.deepEqual(Object.values(REGIOES), ['Norte', 'Nordeste', 'Sudeste', 'Sul', 'Centro-Oeste']);
  assert.equal(CAPITAIS.length, 27);
  assert.equal(new Set(CAPITAIS.map(ufDoCodigo)).size, 27, 'uma capital por UF');
  assert.ok(CAPITAIS.every(codigoPlausivel));
  for (const [numero, sigla] of Object.entries(UFS)) assert.equal(ufDoCodigo(Number(numero) * 100000), sigla);
  const nomes = Object.values(REGIOES);
  for (const c of CAPITAIS) assert.equal(regiaoDoCodigo(c), nomes[Math.floor(c / 1000000) - 1]);
  const df = CAPITAIS.find((c) => ufDoCodigo(c) === 'DF');
  assert.equal(regiaoDoCodigo(df), 'Centro-Oeste');
  assert.equal(ufDoCodigo(9900000), null);
});

test('distanciaKm: meridiano, paralelo, zero e simetria', () => {
  assert.equal(distanciaKm(0, 0, 0, 0), 0);
  assert.equal(distanciaKm(0, 0, 1, 0), 111); // 6.371 × π / 180 = 111,19
  assert.equal(distanciaKm(0, 0, 0, 1), 111);
  assert.equal(distanciaKm(-10, -50, 0, -50), 1112);
  assert.equal(distanciaKm(0, 0, 0, 90), 10008); // um quarto da circunferência: 10.007,5
  assert.equal(distanciaKm(-23.55, -46.63, -22.9, -43.17), distanciaKm(-22.9, -43.17, -23.55, -46.63));
  // Ao longo de um paralelo a distância encolhe com o cosseno da latitude.
  assert.ok(distanciaKm(60, 0, 60, 1) < 60);
  assert.ok(distanciaKm(60, 0, 60, 1) > 54);
});

test('rumo: os pontos cardeais e os 8 setores', () => {
  const dentro = (valor, alvo) => assert.ok(Math.abs(valor - alvo) < 0.01, `${valor} ≠ ${alvo}`);
  dentro(rumo(0, 0, 1, 0), 0);
  dentro(rumo(0, 0, 0, 1), 90);
  dentro(rumo(0, 0, -1, 0), 180);
  dentro(rumo(0, 0, 0, -1), 270);
  assert.ok(Math.abs(rumo(0, 0, 0.001, 0.001) - 45) < 0.1);
  const esperado = [[1, 0, 0], [1, 1, 1], [0, 1, 2], [-1, 1, 3], [-1, 0, 4], [-1, -1, 5], [0, -1, 6], [1, -1, 7]];
  for (const [dLat, dLon, setor] of esperado) {
    assert.equal(setorDoRumo(rumo(0, 0, dLat * 0.01, dLon * 0.01)), setor, `${dLat},${dLon}`);
  }
});

test('setorDoRumo: as bordas de 22,5° pertencem ao setor seguinte no sentido horário', () => {
  const casos = [[0, 0], [22.4999, 0], [22.5, 1], [67.4999, 1], [67.5, 2], [112.5, 3], [157.5, 4], [202.5, 5], [247.5, 6], [292.5, 7], [337.4999, 7], [337.5, 0], [359.99, 0], [360, 0], [-10, 0]];
  for (const [graus, setor] of casos) assert.equal(setorDoRumo(graus), setor, String(graus));
});
