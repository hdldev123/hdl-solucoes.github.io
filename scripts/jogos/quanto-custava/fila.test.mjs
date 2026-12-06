// Testes do gancho da fila do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 10.2). CSV inventado, sem rede,
// chave temporária gerada no próprio teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { campoCsv } from '../disco-de-ouro/csv.mjs';
import { gerarChave, decifrar } from '../../../api/_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import EXEMPLO from '../../../api/_lib/jogos/quanto-custava/fila.exemplo.js';
import { COLUNAS_OBRIGATORIAS, conferirLinks, criarJogo, enunciadoTrazOPreco, executar, precoEmCentavos } from './fila.mjs';
import { serieInventada } from './apoio-testes.mjs';

const MARCA = 'MARCASECRETA';
const HOJE = new Date('2026-12-05T15:00:00Z');
const COLUNAS = [...COLUNAS_OBRIGATORIAS, 'nota'];

/** Linha válida; `k` torna item e enunciado únicos. */
const linhaBase = (k, extra = {}) => ({
  id: k, dia: k, item: `Coisa ${MARCA} ${k}`, unidade: 'unidade', local: 'Brasil', periodo: '2012 (média anual)', periodo_ipca: '2012', ano: 2012,
  preco: '12.34', fonte: 'Fonte inventada', url: 'https://exemplo.gov.br/pagina', como: 'Inventado para o teste', confianca: 'alta',
  conferido_em: '2026-12-01', enunciado: `Quanto custava a coisa ${MARCA} ${k} em 2012?`, explicacao_fim: 'Explicação inventada.', revisado: 'sim', nota: '',
  ...extra,
});
const csv = (linhas) => [COLUNAS.join(','), ...linhas.map((l) => COLUNAS.map((c) => campoCsv(l[c] ?? '')).join(','))].join('\n');
const trinta = (alterar = {}) => Array.from({ length: 30 }, (_, i) => linhaBase(i + 1, alterar[i + 1] ?? {}));

/** Roda o gancho com tudo em memória. */
async function rodar(linhas, { argv = [], serie = serieInventada(), exemplo = null, chave = gerarChave(), modulo = null } = {}) {
  const saidas = {};
  const logs = [];
  const codigo = await executar(argv, {
    env: { JOGOS_CHAVE_FILAS: chave },
    lerIpca: async () => serie,
    lerArquivo: async () => (typeof linhas === 'string' ? linhas : csv(linhas)),
    lerModulo: async () => modulo,
    gravarArquivo: async (c, t) => { saidas[c] = t; },
    carregarExemplo: async () => exemplo,
    agora: HOJE,
    estreia: null,
    log: (m) => logs.push(m),
  });
  const relatorio = saidas['scripts/jogos/quanto-custava/dados/relatorio.md'] ?? '';
  return { codigo, logs, terminal: logs.join('\n'), saidas, relatorio, chave };
}

test('precoEmCentavos converte por texto, sem float', () => {
  assert.equal(precoEmCentavos('0.29'), 29);
  assert.equal(precoEmCentavos('1.10'), 110);
  assert.equal(precoEmCentavos('9000000.00'), 900000000);
  for (const ruim of ['0.2', '12', '12,34', '-1.00', '1.234', '12345678.00', '', ' 1.00']) assert.equal(precoEmCentavos(ruim), null, ruim);
});

test('enunciadoTrazOPreco acha o preço escrito de vários jeitos, mas não confunde com outros números', () => {
  assert.ok(enunciadoTrazOPreco('Custava 12,34 reais', 1234));
  assert.ok(enunciadoTrazOPreco('Custava 12.34', 1234));
  assert.ok(enunciadoTrazOPreco('Foram 1.234,50 na época', 123450));
  assert.ok(enunciadoTrazOPreco('Foram 1,5 na época', 150));
  assert.ok(!enunciadoTrazOPreco('Em 2012, o item de 112,345 gramas', 1234));
  assert.ok(!enunciadoTrazOPreco('Em 2012, na cidade', 1234));
});

test('fila final: 30 dias, cifrada, com a correção pelo IPCA dentro do dia e nada de conteúdo no terminal', async () => {
  const r = await rodar(trinta());
  assert.equal(r.codigo, 0, r.relatorio);
  assert.ok(!r.terminal.includes(MARCA), 'o terminal não mostra conteúdo');
  const modulo = r.saidas['api/_lib/jogos/quanto-custava/fila.gerada.js'];
  assert.ok(modulo && !modulo.includes(MARCA) && !modulo.includes('1234'), 'o módulo vai cifrado');
  assert.ok(r.relatorio.includes(MARCA), 'o relatório (fora do git) traz o conteúdo');
  const cifra = JSON.parse(`{${/cifra: \{([^}]*)\}/.exec(modulo)[1].replace(/(\w+):/g, '"$1":').replace(/'/g, '"')}}`);
  const fila = JSON.parse(decifrar(cifra, r.chave, aadDaFila('quanto-custava')));
  assert.equal(fila.dias.length, 30);
  const d = fila.dias[0];
  assert.equal(d.preco, 1234);
  const s = serieInventada();
  const media2012 = Object.entries(s.indices).filter(([k]) => k.startsWith('2012-')).reduce((a, [, v]) => a + v, 0) / 12;
  assert.equal(d.corrigidoCentavos, Math.round((1234 * s.indices['2020-12']) / media2012));
  assert.equal(d.refCorrecao, '2020-12');
  assert.deepEqual(Object.keys(d).sort(), ['corrigidoCentavos', 'dia', 'enunciado', 'explicacao', 'fonte', 'preco', 'refCorrecao', 'url']);
});

test('o preço 0.29 vira 29 centavos (e o mínimo de 0.20 passa, 0.19 não)', async () => {
  const bom = await rodar(trinta({ 1: { preco: '0.29' }, 2: { preco: '0.20' } }));
  assert.equal(bom.codigo, 0);
  const ruim = await rodar(trinta({ 1: { preco: '0.19' } }));
  assert.equal(ruim.codigo, 1);
  assert.match(ruim.relatorio, /linha 2, coluna preco/);
});

test('reservas (dia vazio) são conferidas, mas não entram na fila', async () => {
  const linhas = [...trinta(), linhaBase(31, { dia: '' }), linhaBase(32, { dia: '', preco: '1.5' })];
  const r = await rodar(linhas);
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /linha 33, coluna preco/);
  const ok = await rodar([...trinta(), linhaBase(31, { dia: '' })]);
  assert.equal(ok.codigo, 0);
  assert.match(ok.saidas['api/_lib/jogos/quanto-custava/fila.gerada.js'], /totalDias: 30,/);
});

const recusa = async (alterar, esperado, opcoes) => {
  const r = await rodar(trinta({ 3: alterar }), opcoes);
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, esperado);
  assert.ok(!r.terminal.includes(MARCA));
  assert.equal(r.saidas['api/_lib/jogos/quanto-custava/fila.gerada.js'], undefined, 'nada é gravado');
  return r;
};

test('recusa enunciado com R$ ou com o preço', async () => {
  await recusa({ enunciado: `Quanto custava a coisa ${MARCA} por R$ 5 em 2012?` }, /linha 4, coluna enunciado: o enunciado não pode trazer "R\$"/);
  await recusa({ enunciado: `Quanto custava a coisa ${MARCA} a 12,34 em 2012?` }, /linha 4, coluna enunciado: o enunciado não pode trazer o preço/);
  await recusa({ enunciado: `Quanto custava a coisa ${MARCA} a 12.34 em 2012?` }, /linha 4, coluna enunciado: o enunciado não pode trazer o preço/);
});

test('recusa url http://, com usuário e senha, ou sem endereço', async () => {
  await recusa({ url: 'http://exemplo.gov.br/x' }, /linha 4, coluna url/);
  await recusa({ url: 'https://usuario:senha@exemplo.gov.br/x' }, /linha 4, coluna url/);
  await recusa({ url: 'javascript:alert(1)' }, /linha 4, coluna url/);
});

test('recusa confiança baixa no modo final, mas o rascunho aceita', async () => {
  await recusa({ confianca: 'baixa' }, /linha 4, coluna confianca/);
  const r = await rodar(trinta({ 3: { confianca: 'baixa', revisado: 'nao' } }), { argv: ['--rascunho'] });
  assert.equal(r.codigo, 0);
});

test('recusa conferido_em no futuro e data inválida', async () => {
  await recusa({ conferido_em: '2026-12-06' }, /linha 4, coluna conferido_em: não pode ser no futuro/);
  await recusa({ conferido_em: '04/12/2026' }, /linha 4, coluna conferido_em/);
});

test('recusa ano fora de 1994 até o ano atual e linha não revisada', async () => {
  await recusa({ ano: '1993' }, /linha 4, coluna ano/);
  await recusa({ ano: '2027' }, /linha 4, coluna ano/);
  await recusa({ revisado: 'nao' }, /linha 4, coluna revisado/);
});

test('recusa período sem índice do IPCA, de outro ano ou posterior à série', async () => {
  await recusa({ periodo_ipca: '2012-13' }, /linha 4, coluna periodo_ipca: deve ser/);
  await recusa({ ano: '2009', periodo_ipca: '2009', enunciado: `Quanto custava a coisa ${MARCA} 3 em 2009?` }, /linha 4, coluna periodo_ipca: o período não tem índice/);
  await recusa({ periodo_ipca: '2013' }, /linha 4, coluna periodo_ipca: o ano não é o da coluna ano/);
  await recusa({ ano: '2020', periodo_ipca: '2020-12', enunciado: `Quanto custava a coisa ${MARCA} 3 em 2020?` }, /linha 4, coluna periodo_ipca: o período não é anterior/);
});

test('recusa período do IPCA antes do Real (1994 inteiro e 1994-01 a 1994-06), mas aceita 1994-07 em diante', async () => {
  const serie = serieInventada();
  // A série inventada começa em 2010; acrescenta 1994 só para o teste, com meses seguidos até 2010.
  let k = 0;
  for (let ano = 1994; ano < 2010; ano++) for (let mes = 1; mes <= 12; mes++) serie.indices[`${ano}-${String(mes).padStart(2, '0')}`] = 10 + (k++) / 100;
  const ruim = { ano: '1994', enunciado: `Quanto custava a coisa ${MARCA} 3 em 1994?` };
  for (const p of ['1994', '1994-01', '1994-03', '1994-06']) await recusa({ ...ruim, periodo_ipca: p }, /linha 4, coluna periodo_ipca: antes de julho de 1994/, { serie });
  for (const p of ['1994-07', '1994-12']) {
    const r = await rodar(trinta({ 3: { ...ruim, periodo_ipca: p } }), { serie });
    assert.equal(r.codigo, 0, p);
  }
});

test('o período anual precisa terminar antes do último mês da série', async () => {
  const serie = serieInventada();
  for (let ano = 2000; ano < 2010; ano++) for (let mes = 1; mes <= 12; mes++) serie.indices[`${ano}-${String(mes).padStart(2, '0')}`] = 50;
  serie.indices = Object.fromEntries(Object.entries(serie.indices).sort(([x], [y]) => (x < y ? -1 : 1)));
  serie.ultimoMes = '2012-06';
  for (const k of Object.keys(serie.indices)) if (k > '2012-06') delete serie.indices[k];
  await recusa({ periodo_ipca: '2012-06' }, /periodo_ipca/, { serie });
  const r = await rodar(trinta(), { serie });
  assert.equal(r.codigo, 1, 'a média de 2012 pede dezembro de 2012, que a série não tem');
});

test('recusa enunciado repetido e o mesmo item, local e ano', async () => {
  const r = await rodar(trinta({ 5: { enunciado: linhaBase(4).enunciado } }));
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /linha 6, coluna enunciado: repete o enunciado da linha 5/);
  const s = await rodar(trinta({ 5: { item: linhaBase(4).item } }));
  assert.match(s.relatorio, /linha 6, colunas item, local e ano: repetem os da linha 5/);
});

test('recusa item igual ao da fila de exemplo pública', async () => {
  const doExemplo = EXEMPLO.fila.dias[0].enunciado;
  const r = await rodar(trinta({ 3: { enunciado: doExemplo } }), { exemplo: EXEMPLO });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /linha 4, coluna enunciado: repete item da fila de exemplo pública/);
});

test('modo final pede 30 dias sem lacuna; o rascunho aceita menos dias mas não lacuna', async () => {
  const curta = trinta().slice(0, 10);
  assert.equal((await rodar(curta)).codigo, 1);
  assert.equal((await rodar(curta, { argv: ['--rascunho'] })).codigo, 0);
  const lacuna = trinta({ 4: { dia: '' } });
  const r = await rodar(lacuna, { argv: ['--rascunho'] });
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /faltam os dias: 4/);
});

test('cabeçalho com coluna a menos ou a mais é recusado sem mostrar conteúdo', async () => {
  const r = await rodar(csv(trinta()).replace('periodo_ipca', 'xpto'));
  assert.equal(r.codigo, 1);
  assert.match(r.relatorio, /sem coluna obrigatória: periodo_ipca/);
  assert.ok(!r.terminal.includes(MARCA));
});

test('avisos: ano fora do enunciado, domínio não oficial e mesmo item em 7 dias', async () => {
  const r = await rodar(trinta({ 1: { enunciado: `Quanto custava a coisa ${MARCA} 1 naquele ano?`, url: 'https://exemplo.com/x' }, 2: { item: linhaBase(1).item, local: 'Outro lugar' } }));
  assert.equal(r.codigo, 0);
  assert.match(r.relatorio, /linha 2, coluna enunciado: não traz o ano/);
  assert.match(r.relatorio, /linha 2, coluna url: o endereço não é de domínio oficial/);
  assert.match(r.relatorio, /linha 3, coluna item: o mesmo item do dia 1/);
});

test('o valor corrigido não conta como mudança de dia já publicado', () => {
  const jogo = criarJogo({ serie: serieInventada() });
  const d = { dia: 1, enunciado: 'x', preco: 100, explicacao: 'y', fonte: 'f', url: 'https://a.b', corrigidoCentavos: 200, refCorrecao: '2020-12' };
  assert.deepEqual(jogo.formaDoDia(d), jogo.formaDoDia({ ...d, corrigidoCentavos: 999, refCorrecao: '2021-01' }));
  assert.notDeepEqual(jogo.formaDoDia(d), jogo.formaDoDia({ ...d, preco: 101 }));
});

test('sem ipca.json legível o gancho para com uma mensagem sem conteúdo', async () => {
  const logs = [];
  const codigo = await executar([], { lerIpca: async () => null, log: (m) => logs.push(m), env: { JOGOS_CHAVE_FILAS: gerarChave() } });
  assert.equal(codigo, 1);
  assert.match(logs.join(), /série do IPCA/);
});

test('--atualizar-ipca só busca a série e não lê o CSV', async () => {
  const logs = [];
  const gravados = {};
  const s = serieInventada();
  const codigo = await executar(['--atualizar-ipca'], {
    fetchFn: async () => ({ ok: true, json: async () => [{}, ...Object.entries(s.indices).map(([k, v]) => ({ V: String(v), D3C: k.replace('-', '') }))] }),
    gravarArquivo: async (c, t) => { gravados[c] = t; },
    lerIpca: async () => null,
    lerArquivo: async () => assert.fail('não devia ler o CSV'),
    agora: HOJE,
    log: (m) => logs.push(m),
  });
  assert.equal(codigo, 0);
  assert.deepEqual(Object.keys(gravados), ['scripts/jogos/quanto-custava/ipca.json']);
  assert.match(logs.join(), /IPCA atualizado: 132 meses/);
});

test('conferirLinks: HEAD que lança exceção tenta GET, e o corpo do GET é cancelado', async () => {
  const chamadas = [];
  let cancelado = 0;
  const fetchFn = async (url, { method }) => {
    chamadas.push(method);
    if (method === 'HEAD') throw new Error('derrubou');
    return { ok: true, status: 200, body: { cancel: async () => { cancelado += 1; } } };
  };
  const p = await conferirLinks({ dias: [{ dia: 1, url: 'https://a.test/x' }] }, { hoje: '2026-12-01', inicio: '2026-12-01', log() {} }, fetchFn);
  assert.deepEqual(p, []);
  assert.deepEqual(chamadas, ['HEAD', 'GET']);
  assert.equal(cancelado, 1);
});

test('conferirLinks: só os dias de hoje em diante; a mensagem traz o dia e o código, nunca o endereço', async () => {
  const chamadas = [];
  const fetchFn = async (url, { method }) => {
    chamadas.push(`${method} ${url}`);
    if (url.includes('quebrado')) return { ok: false, status: 404 };
    if (url.includes('caiu')) throw new Error('rede');
    if (url.includes('sohead') && method === 'HEAD') return { ok: false, status: 405 };
    return { ok: true, status: 200 };
  };
  const fila = { dias: [
    { dia: 1, url: 'https://velho.test/quebrado' },
    { dia: 2, url: 'https://ok.test/a' },
    { dia: 3, url: 'https://quebrado.test/segredo' },
    { dia: 4, url: 'https://caiu.test/segredo' },
    { dia: 5, url: 'https://sohead.test/a' },
  ] };
  const p = await conferirLinks(fila, { hoje: '2026-12-02', inicio: '2026-12-01', log() {} }, fetchFn);
  assert.deepEqual(p, ['dia 3: o link da fonte respondeu 404', 'dia 4: o link da fonte não respondeu']);
  assert.ok(!p.join().includes('segredo') && !p.join().includes('.test'));
  assert.ok(!chamadas.some((c) => c.includes('velho')), 'dia que já passou não é conferido');
  assert.ok(chamadas.includes('GET https://sohead.test/a'), 'se o HEAD é recusado, tenta GET');
});
