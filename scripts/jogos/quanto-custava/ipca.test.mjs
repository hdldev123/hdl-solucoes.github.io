// Testes da correção pelo IPCA do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, QC-13 a QC-15). Sem rede: série inventada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atualizarIpca, corrigirPreco, indiceDoPeriodo, serieComoTexto, serieDaSidra, validarSerie, URL_SERIE_IPCA } from './ipca.mjs';
import { serieInventada } from './apoio-testes.mjs';

/** Série pequena e redonda, só para as contas à mão (não passa em validarSerie, que pede meses seguidos). */
const pequena = {
  ultimoMes: '2011-06',
  indices: {
    '2010-01': 100, '2010-02': 120, '2010-03': 100, '2010-04': 120, '2010-05': 100, '2010-06': 120,
    '2010-07': 100, '2010-08': 120, '2010-09': 100, '2010-10': 120, '2010-11': 100, '2010-12': 120,
    '2011-01': 150, '2011-06': 200,
  },
};

test('índice do mês e média anual dos 12 meses', () => {
  assert.equal(indiceDoPeriodo(pequena.indices, '2010-02'), 120);
  assert.equal(indiceDoPeriodo(pequena.indices, '2010'), 110);
});

test('período sem índice: mês ausente, ano incompleto, formato ruim', () => {
  for (const p of ['2010-13', '2011', '2011-03', '1999', '2010-1', '', 'abc', 'média anual']) assert.equal(indiceDoPeriodo(pequena.indices, p), null, p);
});

test('corrigido = preço × índice de referência ÷ índice do período, em centavos arredondados', () => {
  assert.deepEqual(corrigirPreco(1000, pequena, '2010-01'), { corrigidoCentavos: 2000, refCorrecao: '2011-06' });
  assert.deepEqual(corrigirPreco(1000, pequena, '2010'), { corrigidoCentavos: 1818, refCorrecao: '2011-06' });
  assert.deepEqual(corrigirPreco(20, pequena, '2010-02'), { corrigidoCentavos: 33, refCorrecao: '2011-06' });
  assert.equal(corrigirPreco(1000, pequena, '2011-03'), null);
});

test('a série inventada passa na conferência e o mês de referência é o último', () => {
  const s = serieInventada();
  assert.deepEqual(validarSerie(s), []);
  const r = corrigirPreco(10000, s, '2015-06');
  assert.equal(r.refCorrecao, '2020-12');
  assert.equal(r.corrigidoCentavos, Math.round((10000 * s.indices['2020-12']) / s.indices['2015-06']));
});

test('validarSerie recusa mês faltando, último mês errado e poucos meses', () => {
  const s = serieInventada();
  const furada = structuredClone(s);
  delete furada.indices['2015-03'];
  assert.match(validarSerie(furada).join(), /faltando/);
  assert.match(validarSerie({ ...s, ultimoMes: '2020-11' }).join(), /ultimoMes/);
  assert.match(validarSerie({ ...s, indices: { '2020-01': 1 } }).join(), /poucos meses/);
  assert.ok(validarSerie(null).length);
});

const sidra = (serie) => [
  { V: 'Valor', D3C: 'Mês (Código)' },
  ...Object.entries(serie.indices).map(([k, v]) => ({ V: String(v), D3C: k.replace('-', '') })),
];

test('serieDaSidra lê a resposta da SIDRA, com fonte, URL, data e último mês', () => {
  const s = serieDaSidra(sidra(serieInventada()), { hoje: '2026-12-05' });
  assert.equal(s.ultimoMes, '2020-12');
  assert.equal(s.coletadoEm, '2026-12-05');
  assert.equal(s.url, URL_SERIE_IPCA);
  assert.ok(s.fonte.includes('IBGE'));
  assert.deepEqual(JSON.parse(serieComoTexto(s)), s);
  assert.throws(() => serieDaSidra([], { hoje: '2026-12-05' }));
  assert.throws(() => serieDaSidra([{}, { V: '-', D3C: 'x' }], { hoje: '2026-12-05' }));
});

test('atualizarIpca grava a série e só imprime contagem e último mês', async () => {
  const gravados = [];
  const logs = [];
  const codigo = await atualizarIpca({
    fetchFn: async (url) => { assert.equal(url, URL_SERIE_IPCA); return { ok: true, json: async () => sidra(serieInventada()) }; },
    gravar: async (c, t) => gravados.push([c, t]),
    lerAtual: async () => null,
    hoje: '2026-12-05',
    log: (m) => logs.push(m),
  });
  assert.equal(codigo, 0);
  assert.equal(gravados.length, 1);
  assert.match(logs.join('\n'), /132 meses, último 2020-12/);
});

test('atualizarIpca não grava com erro de rede, resposta ruim ou série mais curta que a atual', async () => {
  const base = { gravar: async () => assert.fail('não devia gravar'), hoje: '2026-12-05', lerAtual: async () => null };
  const logs = [];
  const log = (m) => logs.push(m);
  assert.equal(await atualizarIpca({ ...base, log, fetchFn: async () => { throw new Error('rede caiu'); } }), 1);
  assert.equal(await atualizarIpca({ ...base, log, fetchFn: async () => ({ ok: false, status: 503 }) }), 1);
  assert.equal(await atualizarIpca({ ...base, log, fetchFn: async () => ({ ok: true, json: async () => [{}] }) }), 1);
  assert.equal(await atualizarIpca({ ...base, log, lerAtual: async () => ({ ultimoMes: '2021-01' }), fetchFn: async () => ({ ok: true, json: async () => sidra(serieInventada()) }) }), 1);
});

test('o ipca.json versionado passa na conferência e traz fonte, URL, data da coleta e último mês', () => {
  const serie = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'ipca.json'), 'utf8'));
  assert.deepEqual(validarSerie(serie), []);
  assert.match(serie.coletadoEm, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(serie.url, URL_SERIE_IPCA);
  assert.ok(serie.indices[serie.ultimoMes] > 0);
});
