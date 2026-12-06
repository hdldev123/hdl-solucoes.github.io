// Testes de municipios.mjs (docs/jogos/rumo-certo/PLANO.md, seção 11.2): junção e conferências com um Brasil inventado,
// sem rede e sem os arquivos do IBGE.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FONTES, PASTA_FONTES, ARQUIVO_TABELA, ARQUIVO_POLOS, atualizarMunicipios, juntar, lerLitoral, lerLocalidadesApi, lerSedes, lerSidra, montarTabela, tabelaComoModulo } from './municipios.mjs';
import { brasilInventado } from './apoio-testes.mjs';
import { montarIndice } from '../../../src/jogos/rumo-certo/tabela.js';

const AGORA = new Date('2026-12-05T15:00:00Z');

/** Roda o script com tudo em memória. `baixar` troca o conteúdo de uma fonte. */
async function rodar({ defeito = null, semBaixar = false, falhar = null, arquivosEmDisco = null, total } = {}) {
  const { arquivos, comApostrofo } = brasilInventado({ defeito, total });
  const gravados = new Map();
  const logs = [];
  const porUrl = new Map(FONTES.map((f) => [f.url, f.arquivo]));
  const fetchFn = async (url) => {
    if (falhar && url === FONTES.find((f) => f.id === falhar).url) return { ok: false, status: 503 };
    const nome = porUrl.get(url);
    const dados = arquivos[nome];
    return { ok: true, status: 200, arrayBuffer: async () => dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength) };
  };
  const codigo = await atualizarMunicipios({
    semBaixar, fetchFn, agora: AGORA, log: (m) => logs.push(m),
    ler: async (caminho) => (arquivosEmDisco ? arquivosEmDisco[caminho.replace(`${PASTA_FONTES}/`, '')] ?? null : null),
    gravar: async (caminho, dados) => { gravados.set(caminho, dados); },
  });
  return { codigo, logs, terminal: logs.join('\n'), gravados, arquivos, comApostrofo };
}

test('fluxo completo: baixa, junta, confere e grava a tabela e os polos, mostrando só contagens', async () => {
  const r = await rodar();
  assert.equal(r.codigo, 0, r.terminal);
  assert.match(r.logs[0], /^5\.571 municípios, 280 no litoral, 1 com população estimada, [\d.]+ polos\.$/);
  assert.ok(r.gravados.has(ARQUIVO_TABELA) && r.gravados.has(ARQUIVO_POLOS));
  for (const f of FONTES) assert.ok(r.gravados.has(`${PASTA_FONTES}/${f.arquivo}`), `guarda ${f.id} em fontes/`);
  assert.ok(!r.terminal.includes('Município 1'), 'o terminal não mostra nome de município');
  const polos = JSON.parse(r.gravados.get(ARQUIVO_POLOS));
  assert.ok(polos.codigos.length > 100 && polos.codigos.length < 5571);
});

test('o módulo gerado é um JS válido, com apóstrofo e barra escapados, e dá a tabela de volta', async () => {
  const r = await rodar();
  const texto = r.gravados.get(ARQUIVO_TABELA);
  assert.match(texto, /^\/\/ Gerado por npm run jogos:fila -- rumo-certo --atualizar-municipios/);
  assert.match(texto, /export default JSON\.parse\('/);
  assert.ok(texto.includes("D\\'Água"), 'apóstrofo escapado');
  const tabela = (await import(`data:text/javascript;base64,${Buffer.from(texto).toString('base64')}`)).default;
  assert.equal(tabela.versao, 1);
  assert.equal(tabela.geradoEm, '2026-12-05');
  assert.equal(tabela.fontes.length, 5);
  const indice = montarIndice(tabela);
  assert.equal(indice.porCodigo.size, 5571);
  assert.equal(indice.porCodigo.get(r.comApostrofo).nome, "Cidade D'Água");
  assert.deepEqual(tabela.codigo.slice(1).every((d) => d > 0), true);
  assert.equal(tabela.estimada.length, 1);
  assert.equal(tabela.litoral.length, 280);
});

test('tabelaComoModulo escapa barra invertida e apóstrofo', async () => {
  const t = montarTabela([{ codigo: 1100015, nome: "A\\B'C", lat: -1, lon: -2, pop: 3 }], { litoral: [], estimados: [], geradoEm: '2026-01-01', fontes: [] });
  const dado = (await import(`data:text/javascript;base64,${Buffer.from(tabelaComoModulo(t)).toString('base64')}`)).default;
  assert.equal(dado.nome[0], "A\\B'C");
});

test('conferências: cada defeito sai com 1, sem gravar a tabela, e sem repetir nome de município', async () => {
  const casos = [
    ['sem-sede', /sem sede/],
    ['sem-populacao', /sem população/],
    ['fora-do-brasil', /fora do Brasil/],
    ['litoral-demais', /no litoral \(esperado/],
    ['sem-capital', /falta uma capital/],
  ];
  for (const [defeito, esperado] of casos) {
    const r = await rodar({ defeito });
    assert.equal(r.codigo, 1, defeito);
    assert.match(r.terminal, esperado, defeito);
    assert.match(r.terminal, /Tabela NÃO gerada/);
    assert.ok(!r.gravados.has(ARQUIVO_TABELA) && !r.gravados.has(ARQUIVO_POLOS), `${defeito}: nada gravado`);
    assert.ok(!r.terminal.includes('Município '), defeito);
  }
});

test('poucos municípios na API é erro', async () => {
  const r = await rodar({ total: 4000 });
  assert.equal(r.codigo, 1);
  assert.match(r.terminal, /a API trouxe 4000 municípios/);
});

test('falha de rede em uma fonte sai com 1 e não grava a tabela', async () => {
  const r = await rodar({ falhar: 'censo' });
  assert.equal(r.codigo, 1);
  assert.match(r.terminal, /não consegui baixar a fonte censo \(resposta 503\)/);
  assert.ok(!r.gravados.has(ARQUIVO_TABELA));
});

test('--sem-baixar usa fontes/ e acusa a que falta; não baixa nada', async () => {
  const { arquivos } = brasilInventado();
  const ok = await rodar({ semBaixar: true, arquivosEmDisco: arquivos });
  assert.equal(ok.codigo, 0, ok.terminal);
  assert.ok(![...ok.gravados.keys()].some((c) => c.startsWith(PASTA_FONTES)), 'não regrava as fontes');
  const { 'censo-2022.json': _omitido, ...semCenso } = arquivos;
  const falta = await rodar({ semBaixar: true, arquivosEmDisco: semCenso });
  assert.equal(falta.codigo, 1);
  assert.match(falta.terminal, /fonte ausente/);
});

test('leitores das fontes: API, SIDRA (valores sem número ficam de fora), sedes e litoral', async () => {
  const { arquivos, comApostrofo } = brasilInventado();
  const api = lerLocalidadesApi(JSON.parse(arquivos['municipios.json'].toString()));
  assert.equal(api.length, 5571);
  assert.equal(api.find((m) => m.codigo === comApostrofo).nome, "Cidade D'Água");
  assert.throws(() => lerLocalidadesApi({}), /formato inesperado/);
  const sidra = lerSidra([{ V: 'Valor' }, { V: '12', D1C: '1100015' }, { V: '...', D1C: '1100023' }, { V: '-', D1C: '1100031' }, { V: '0', D1C: '1100049' }]);
  assert.deepEqual([...sidra], [[1100015, 12]]);
  assert.throws(() => lerSidra([]), /formato inesperado/);
  const sedes = lerSedes(arquivos['Localidades_Brasil_shp.zip']);
  assert.equal(sedes.size, 5571, 'sede municipal, capital federal e o distrito de Noronha; a aldeia fica de fora');
  assert.equal(lerLitoral(arquivos['Sedes_Municipios_Defrontantes_com_o_Mar_2024_shp.zip']).size, 280);
});

test('juntar: população estimada só para quem não tem Censo', () => {
  const api = [{ codigo: 1100015, nome: 'A', uf: 'RO', imediata: 'A', intermediaria: 'Z' }, { codigo: 1100023, nome: 'B', uf: 'RO', imediata: 'Y', intermediaria: 'Z' }];
  const sedes = new Map([[1100015, { lat: -10, lon: -60 }], [1100023, { lat: -11, lon: -61 }]]);
  const r = juntar({ api, sedes, censo: new Map([[1100015, 100]]), estimativa: new Map([[1100015, 999], [1100023, 50]]), litoral: new Set() });
  assert.deepEqual(r.municipios.map((m) => [m.codigo, m.pop]), [[1100015, 100], [1100023, 50]]);
  assert.deepEqual(r.estimados, [1100023]);
  assert.deepEqual(r.polos, [1100015], 'polo é quem dá nome à região imediata ou intermediária');
});
