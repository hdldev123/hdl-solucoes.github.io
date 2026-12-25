import test from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
import {
  LIMITES_DATAS, SUGESTOES, TEMAS, dataNoAno, descreverRegra, gerarId, hojeBrt, proximaOcorrencia, validarData,
} from '../../src/cms/datas.js';
import {
  CHAVE_DATAS, chaveDataPublicada, datasDoMomento, datasPendentes, excluirData, lerDatas, ligarData, salvarData,
} from '../_lib/caderno/datas.js';
import { CHAVE_CONFIG, PADRAO } from '../_lib/caderno/agenda.js';
import { medirTextos, renderizarStoryData } from '../_lib/instagram-datas.js';
import { criarHandlerCms } from '../_lib/cms/rotas.js';
import { criarUsuario } from '../_lib/cms/usuarios.js';
import { criarSessao } from '../_lib/cms/sessao.js';
import { executarAgendamento } from '../caderno/agendador.js';
import { processar, CACHE_CURTO } from '../caderno/ig/[arquivo].js';

const natal = SUGESTOES.find((s) => s.id === 'natal');
const NATAL_9H = new Date('2026-12-25T12:00:00Z');

function criarRedis(inicial = {}) {
  const kv = new Map(Object.entries(inicial));
  const listas = new Map();
  return {
    kv,
    async get(k) { return kv.get(k) ?? null; },
    async set(k, v, op = {}) { if (op.nx && kv.has(k)) return null; kv.set(k, v); return 'OK'; },
    async del(k) { return kv.delete(k) ? 1 : 0; },
    async incr(k) { const n = (kv.get(k) || 0) + 1; kv.set(k, n); return n; },
    async expire() { return 1; },
    async sadd(k, ...m) { const s = kv.get(k) || new Set(); m.forEach((x) => s.add(x)); kv.set(k, s); return m.length; },
    async srem() { return 0; },
    async smembers(k) { return [...(kv.get(k) || [])]; },
    async lpush(k, ...v) { const l = listas.get(k) || []; l.unshift(...v); listas.set(k, l); return l.length; },
    async ltrim() { return 'OK'; },
    async lrange(k) { return listas.get(k) || []; },
    async exists(k) { return kv.has(k) ? 1 : 0; },
    async hset(k, obj) { const h = kv.get(k) || new Map(); for (const [c, v] of Object.entries(obj)) h.set(c, v); kv.set(k, h); return 1; },
    async hget(k, c) { return kv.get(k)?.get(c) ?? null; },
    async hgetall(k) { const h = kv.get(k); return h?.size ? Object.fromEntries(h) : null; },
    async hdel() { return 1; },
    async hlen(k) { return kv.get(k)?.size || 0; },
    listas,
  };
}

/* ---------- Calendário ---------- */

test('calendário: Páscoa, dias da semana do mês e 29 de fevereiro', () => {
  const pascoa = (ano, deslocamento = 0) => dataNoAno({ tipo: 'pascoa', deslocamento }, ano);
  assert.equal(pascoa(2024), '2024-03-31');
  assert.equal(pascoa(2025), '2025-04-20');
  assert.equal(pascoa(2026), '2026-04-05');
  assert.equal(pascoa(2027), '2027-03-28');
  assert.equal(pascoa(2027, -47), '2027-02-09'); // Carnaval
  assert.equal(pascoa(2027, 60), '2027-05-27'); // Corpus Christi
  assert.equal(dataNoAno({ tipo: 'semana', semana: 2, diaSemana: 0, mes: 5 }, 2026), '2026-05-10'); // Mães
  assert.equal(dataNoAno({ tipo: 'semana', semana: 2, diaSemana: 0, mes: 8 }, 2027), '2027-08-08'); // Pais
  assert.equal(dataNoAno({ tipo: 'semana', semana: 5, diaSemana: 5, mes: 11 }, 2026), '2026-11-27'); // última sexta
  assert.equal(dataNoAno({ tipo: 'semana', semana: 5, diaSemana: 0, mes: 5 }, 2026), '2026-05-31'); // cai no último dia
  assert.equal(dataNoAno({ tipo: 'fixa', dia: 29, mes: 2 }, 2027), null);
  assert.equal(proximaOcorrencia({ tipo: 'fixa', dia: 29, mes: 2 }, '2027-01-01'), '2028-02-29');
  assert.equal(proximaOcorrencia(natal.regra, '2026-12-25'), '2026-12-25');
  assert.equal(proximaOcorrencia(natal.regra, '2026-12-26'), '2027-12-25');
  assert.equal(proximaOcorrencia({ tipo: 'unica', data: '2026-06-01' }, '2026-12-25'), null);
});

test('calendário: o dia vira à meia-noite de Brasília e a data só vale depois do horário', () => {
  assert.equal(hojeBrt(new Date('2026-12-25T02:59:00Z')), '2026-12-24');
  assert.equal(hojeBrt(new Date('2026-12-25T03:00:00Z')), '2026-12-25');
  const ids = (iso) => datasDoMomento(SUGESTOES, new Date(iso)).map((i) => i.id);
  assert.deepEqual(ids('2026-12-25T11:59:00Z'), []); // 8h59
  assert.deepEqual(ids('2026-12-25T12:00:00Z'), ['natal']); // 9h
  assert.deepEqual(ids('2026-12-26T02:59:00Z'), ['natal']); // 23h59
  assert.deepEqual(ids('2026-12-26T03:00:00Z'), []);
  assert.deepEqual(ids('2027-01-01T15:00:00Z'), []); // Ano-Novo nasce desligado
});

test('regras em texto', () => {
  assert.equal(descreverRegra(natal.regra), '25 de dezembro');
  assert.equal(descreverRegra({ tipo: 'semana', semana: 2, diaSemana: 0, mes: 5 }), '2º domingo de maio');
  assert.equal(descreverRegra({ tipo: 'semana', semana: 1, diaSemana: 1, mes: 3 }), '1ª segunda-feira de março');
  assert.equal(descreverRegra({ tipo: 'semana', semana: 5, diaSemana: 5, mes: 11 }), 'Última sexta-feira de novembro');
  assert.equal(descreverRegra({ tipo: 'semana', semana: 5, diaSemana: 6, mes: 11 }), 'Último sábado de novembro');
  assert.equal(descreverRegra({ tipo: 'pascoa', deslocamento: 0 }), 'Domingo de Páscoa');
  assert.equal(descreverRegra({ tipo: 'pascoa', deslocamento: -2 }), '2 dias antes da Páscoa');
  assert.equal(descreverRegra({ tipo: 'pascoa', deslocamento: 1 }), '1 dia depois da Páscoa');
  assert.equal(descreverRegra({ tipo: 'unica', data: '2027-03-09' }), 'Só em 09/03/2027');
});

/* ---------- Validação e gravação ---------- */

test('sugestões são válidas, sem id repetido, e só o Natal nasce ligado', () => {
  for (const s of SUGESTOES) assert.deepEqual(validarData(s).erros, [], s.id);
  assert.equal(new Set(SUGESTOES.map((s) => s.id)).size, SUGESTOES.length);
  assert.deepEqual(SUGESTOES.filter((s) => s.ativo).map((s) => s.id), ['natal']);
});

test('validação recusa cada campo inválido', () => {
  const campos = (extra) => validarData({ ...natal, ...extra }).erros.map((e) => e.campo);
  assert.deepEqual(campos({ nome: ' ' }), ['nome']);
  assert.deepEqual(campos({ titulo: '**' }), ['titulo']);
  assert.deepEqual(campos({ texto: 'a'.repeat(LIMITES_DATAS.texto + 1) }), ['texto']);
  assert.deepEqual(campos({ texto: '' }), []);
  assert.deepEqual(campos({ tema: 'constructor' }), ['tema']);
  assert.deepEqual(campos({ hora: 24 }), ['hora']);
  assert.deepEqual(campos({ ativo: 'sim' }), ['ativo']);
  assert.deepEqual(campos({ id: '../x' }), ['id']);
  for (const regra of [null, { tipo: 'fixa', dia: 31, mes: 4 }, { tipo: 'semana', semana: 6, diaSemana: 0, mes: 5 },
    { tipo: 'pascoa', deslocamento: null }, { tipo: 'unica', data: '2027-02-30' }, { tipo: 'outra' }]) {
    assert.deepEqual(campos({ regra }), ['regra'], JSON.stringify(regra));
  }
  assert.deepEqual(campos({ regra: { tipo: 'fixa', dia: 29, mes: 2 } }), []);
  assert.equal(validarData(null).ok, false);
});

test('gravação: cria com id próprio, edita, exclui e não ressuscita o que foi excluído', async () => {
  const redis = criarRedis();
  const { id, ...semId } = natal;
  const nova = await salvarData(redis, { ...semId, nome: 'Aniversário da HDL' });
  assert.equal(nova.id, 'aniversario-da-hdl');
  assert.equal((await salvarData(redis, { ...semId, nome: 'Natal' })).id, 'natal-2');
  assert.equal((await lerDatas(redis)).length, SUGESTOES.length + 2);
  await salvarData(redis, { ...nova, hora: 15 });
  assert.equal((await lerDatas(redis)).find((d) => d.id === nova.id).hora, 15);
  assert.equal((await excluirData(redis, nova.id)).id, nova.id);
  assert.equal(await excluirData(redis, nova.id), null);
  await assert.rejects(salvarData(redis, nova), (e) => /não existe mais/.test(e.erros[0].mensagem));
  assert.equal(id, 'natal');
  assert.equal(gerarId('!!!'), 'data');
  assert.ok(gerarId('x'.repeat(200)).length <= LIMITES_DATAS.id);
});

test('gravação: ligar muda só a chave e item que deixou de ser válido não some', async () => {
  const antigo = { ...natal, id: 'antigo', tema: 'tema-removido' };
  const redis = criarRedis({ [CHAVE_DATAS]: JSON.stringify({ itens: [antigo, { ...natal, texto: 'Texto novo.' }] }) });
  const item = await ligarData(redis, 'natal', false);
  assert.deepEqual([item.ativo, item.texto], [false, 'Texto novo.']);
  assert.deepEqual(JSON.parse(redis.kv.get(CHAVE_DATAS)).itens[0], antigo);
  assert.deepEqual((await lerDatas(redis)).map((d) => d.id), ['natal']);
  await assert.rejects(ligarData(redis, 'nao-existe', true), (e) => /não existe mais/.test(e.erros[0].mensagem));
  await assert.rejects(ligarData(redis, 'natal', 'sim'), (e) => e.erros[0].campo === 'ativo');
});

test('gravação: lista vazia continua vazia; erro de leitura nunca vira a lista de sugestões', async () => {
  assert.deepEqual(await lerDatas(criarRedis({ [CHAVE_DATAS]: JSON.stringify({ itens: [] }) })), []);
  const quebrado = criarRedis({ [CHAVE_DATAS]: '{"outra":1}' });
  await assert.rejects(salvarData(quebrado, natal), /inválido/);
  assert.equal(quebrado.kv.get(CHAVE_DATAS), '{"outra":1}');
  const fora = { async get() { throw new Error('fora do ar'); } };
  await assert.rejects(datasPendentes(fora, NATAL_9H), /fora do ar/);
});

/* ---------- Agendador ---------- */

const agendar = async (redis, agora = NATAL_9H) => {
  const chamadas = [];
  const fetchFn = async (url, op) => { chamadas.push(JSON.parse(op.body)); return new Response(null, { status: 204 }); };
  const r = await executarAgendamento({ name: 'instagram-datas', executionId: 'e', scheduledAt: agora }, {
    env: { GITHUB_DISPATCH_TOKEN: 't' }, fetchFn, agora, redis,
  });
  return { r, chamadas };
};

test('agendador: dispara no dia e na hora, e para quando o story já saiu', async () => {
  const { r, chamadas } = await agendar(criarRedis());
  assert.equal(r.disparado, true);
  assert.deepEqual(chamadas, [{ ref: 'main', inputs: { formato: 'data', agendado: 'true' } }]);
  const publicado = criarRedis({ [chaveDataPublicada('natal', 2026)]: '{"mediaId":"1"}' });
  assert.deepEqual((await agendar(publicado)).r, { disparado: false, motivo: 'nenhuma data comemorativa para agora' });
  assert.equal((await agendar(publicado, new Date('2027-12-25T12:00:00Z'))).r.disparado, true); // outro ano
  assert.equal((await agendar(criarRedis(), new Date('2026-12-24T12:00:00Z'))).r.disparado, false);
  assert.equal((await agendar(null)).r.disparado, false);
});

test('agendador: Instagram desligado no CMS segura as datas', async () => {
  const redis = criarRedis({ [CHAVE_CONFIG]: JSON.stringify({ instagram: { ...PADRAO.instagram, ativo: false } }) });
  assert.match((await agendar(redis)).r.motivo, /desativada no CMS/);
});

/* ---------- Arte ---------- */

test('arte: a fonte diminui para palavra longa e mensagem em maiúsculas caberem', () => {
  assert.deepEqual(medirTextos(natal.titulo, natal.texto), { titulo: 160, texto: 44 });
  assert.ok(medirTextos('Dia da *Sustentabilidade*', natal.texto).titulo < 124);
  assert.ok(medirTextos('Boa *Confraternização!*', natal.texto).titulo < 124);
  assert.ok(medirTextos(natal.titulo, 'BOAS FESTAS A TODOS '.repeat(7).trim()).texto < 44);
});

test('arte: todos os temas geram JPEG 1080x1920, inclusive com o texto no limite', async () => {
  const longa = {
    nome: 'M'.repeat(LIMITES_DATAS.nome), titulo: 'Comemoramos *juntos* mais uma data m', texto: `${'palavra '.repeat(17)}fim`,
  };
  const artes = await Promise.all(Object.keys(TEMAS).map((tema) => renderizarStoryData({ ...natal, tema })));
  for (const arte of [...artes, await renderizarStoryData({ ...natal, ...longa })]) {
    const { width, height } = jpeg.decode(arte);
    assert.deepEqual([width, height], [1080, 1920]);
  }
  assert.equal(new Set(artes.map((a) => a.toString('base64'))).size, artes.length);
});

test('rota da arte: só é pública no dia, a partir do horário e com a data ligada; cache curto', async () => {
  const redis = criarRedis();
  const pedir = (arquivo, agora = NATAL_9H, banco = redis) => processar({ arquivo, redis: banco, agora });
  const ok = await pedir('natal.data.jpg');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers['Cache-Control'], CACHE_CURTO);
  assert.equal((await pedir('natal.data.jpg', new Date(NATAL_9H.getTime() - 60000))).status, 404);
  assert.equal((await pedir('natal.data.jpg', new Date(NATAL_9H.getTime() - 86400000))).status, 404);
  assert.equal((await pedir('ano-novo.data.jpg', new Date('2027-01-01T15:00:00Z'))).status, 404); // desligada
  assert.equal((await pedir('nao-existe.data.jpg')).status, 404);
  assert.equal((await pedir('natal.data.jpg', NATAL_9H, null)).status, 404);
  assert.equal((await pedir('natal.data.jpg', NATAL_9H, { async get() { throw new Error('x'); } })).status, 500);
});

/* ---------- API do CMS ---------- */

async function api(redis, rota, { papel = 'editor', body, agora = NATAL_9H.getTime() } = {}) {
  let cookie;
  if (papel) {
    const email = `${papel}@hdl.test`;
    if (!redis.kv.has(`teste:${papel}`)) {
      await criarUsuario(redis, { email, nome: papel, papel, senha: 'senha-bem-grande-1' }, agora);
      redis.kv.set(`teste:${papel}`, 1);
    }
    cookie = `hdl_cms=${await criarSessao(redis, email, agora)}`;
  }
  const res = { headers: {}, setHeader() {}, end(s) { this.corpo = s ? JSON.parse(s) : null; } };
  await criarHandlerCms({ redis, agora, env: { CMS_EMAILS_PERMITIDOS: '@hdl.test' } })({
    method: body ? 'POST' : 'GET',
    url: `/api/cms/${rota}`,
    query: {},
    body,
    headers: { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
  }, res);
  return { status: res.statusCode, corpo: res.corpo };
}

test('API: lista com próxima ocorrência e último story do ano', async () => {
  const redis = criarRedis();
  let { corpo } = await api(redis, 'datas');
  assert.equal(corpo.hoje, '2026-12-25');
  assert.equal(corpo.instagramAtivo, true);
  assert.equal(corpo.datas.find((d) => d.id === 'natal').proxima, '2026-12-25');
  redis.kv.set(chaveDataPublicada('natal', 2026), JSON.stringify({ mediaId: '1', publicadoEm: NATAL_9H.toISOString() }));
  ({ corpo } = await api(redis, 'datas'));
  const item = corpo.datas.find((d) => d.id === 'natal');
  assert.equal(item.proxima, '2027-12-25');
  assert.equal(item.publicadoEm, NATAL_9H.toISOString());
  // Depois da última rodada do dia (23h), hoje já não conta.
  const tarde = await api(criarRedis(), 'datas', { agora: Date.parse('2026-12-26T02:20:00Z') });
  assert.equal(tarde.corpo.datas.find((d) => d.id === 'natal').proxima, '2027-12-25');
  // Mudar o dia não promete outro story no mesmo ano: a marca anual impede.
  const movida = await api(redis, 'datas', { body: { acao: 'salvar', item: { ...natal, regra: { tipo: 'unica', data: '2026-12-30' } } } });
  assert.equal(movida.corpo.item.proxima, null);
});

test('API: cria, edita e exclui com registro; erros de campo voltam como 422', async () => {
  const redis = criarRedis();
  const { id: _, ...semId } = natal;
  const criada = await api(redis, 'datas', { body: { acao: 'salvar', item: { ...semId, nome: 'Dia da Equipe' } } });
  assert.equal(criada.status, 200);
  assert.equal(criada.corpo.item.id, 'dia-da-equipe');
  assert.equal((await api(redis, 'datas', { body: { acao: 'ligar', id: 'dia-da-equipe', ativo: false } })).status, 200);
  assert.equal((await api(redis, 'datas', { body: { acao: 'ligar', id: 'nao-existe', ativo: true } })).status, 422);
  assert.equal((await api(redis, 'datas', { body: { acao: 'excluir', id: 'dia-da-equipe' } })).status, 200);
  assert.equal((await api(redis, 'datas', { body: { acao: 'excluir', id: 'dia-da-equipe' } })).status, 404);
  assert.equal((await api(redis, 'datas', { body: { acao: 'outra' } })).status, 400);
  const invalida = await api(redis, 'datas', { body: { acao: 'salvar', item: { ...natal, titulo: '' } } });
  assert.equal(invalida.status, 422);
  assert.equal(invalida.corpo.erros[0].campo, 'titulo');
  assert.equal((await api(redis, 'datas', { body: { acao: 'salvar' } })).status, 422);
  const acoes = redis.listas.get('cms:registro').map((l) => JSON.parse(l)).map((l) => `${l.acao}: ${l.detalhe}`);
  assert.deepEqual(acoes, ['data-excluir: Dia da Equipe (desligada)', 'data-salvar: Dia da Equipe (desligada)', 'data-criar: Dia da Equipe (ligada)'].map((l) => `${l}: ${natal.titulo}`));
});

test('API: redator vê, mas não altera nem gera prévia; sem sessão nada responde', async () => {
  const redis = criarRedis();
  assert.equal((await api(redis, 'datas', { papel: 'redator' })).status, 200);
  assert.equal((await api(redis, 'datas', { papel: 'redator', body: { acao: 'excluir', id: 'natal' } })).status, 403);
  assert.equal((await api(redis, 'datas', { papel: null })).status, 401);
  assert.equal((await api(redis, 'datas-previa', { papel: null, body: { item: natal } })).status, 401);
  assert.equal((await api(redis, 'datas-previa', { papel: 'redator', body: { item: natal } })).status, 403);
  const previa = await api(redis, 'datas-previa', { body: { item: { ...natal, id: undefined } } });
  assert.match(previa.corpo.imagem, /^data:image\/jpeg;base64,\/9j\//);
  assert.equal((await api(redis, 'datas-previa', { body: {} })).status, 422);
});
