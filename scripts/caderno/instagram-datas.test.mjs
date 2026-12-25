import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { executarDatas } from './instagram-datas.mjs';
import { ErroInstagram } from './instagram-api.mjs';
import { CHAVE_CONFIG, PADRAO } from '../../api/_lib/caderno/agenda.js';
import { CHAVE_DATAS, chaveDataPublicada } from '../../api/_lib/caderno/datas.js';
import { SUGESTOES } from '../../src/cms/datas.js';

const AGORA = new Date('2026-12-25T12:00:00Z'); // 9h em Brasília
const MARCA = chaveDataPublicada('natal', 2026);
const TRAVA = `${MARCA}:trava`;
const ENV = { INSTAGRAM_ATIVO: 'true', INSTAGRAM_ACCESS_TOKEN: 'segredo', SITE_URL: 'https://site.test/' };

function redisFalso(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    m,
    async get(k) { return m.get(k) ?? null; },
    async set(k, v, op = {}) { if (op.nx && m.has(k)) return null; m.set(k, v); return 'OK'; },
    async del(k) { m.delete(k); return 1; },
  };
}

function igFalso({ criar, publicar } = {}) {
  const chamadas = [];
  return {
    chamadas,
    async criarStory(url) { chamadas.push(['criarStory', url]); if (criar) throw criar; return 'c1'; },
    async aguardarContainer(id) { chamadas.push(['aguardar', id]); },
    async publicar(id) { chamadas.push(['publicar', id]); if (publicar) throw publicar; return 'm1'; },
  };
}

const arteOk = async () => new Response('x', { status: 200, headers: { 'content-type': 'image/jpeg' } });
const rodar = (redis, instagram, extra = {}) => executarDatas({
  redis, instagram, env: ENV, agora: AGORA, fetchFn: arteOk, esperar: async () => {}, ...extra,
});

test('publica o story da data, grava a marca e não repete', async () => {
  const redis = redisFalso();
  const ig = igFalso();
  assert.equal(await rodar(redis, ig), 0);
  assert.deepEqual(ig.chamadas.map(([n]) => n), ['criarStory', 'aguardar', 'publicar']);
  assert.equal(ig.chamadas[0][1], `https://site.test/api/caderno/ig/natal.data.jpg?v=${AGORA.getTime()}`);
  assert.equal(JSON.parse(redis.m.get(MARCA)).mediaId, 'm1');
  assert.equal(await rodar(redis, ig), 0);
  assert.equal(ig.chamadas.length, 3);
});

test('falha antes de publicar libera a trava para a próxima hora', async () => {
  const casos = [
    [igFalso({ criar: new ErroInstagram({ status: 400, mensagem: 'x' }) }), {}],
    [igFalso({ publicar: new ErroInstagram({ status: 400, mensagem: 'x' }) }), {}],
    [igFalso(), { fetchFn: async () => new Response('', { status: 404 }) }],
  ];
  for (const [ig, extra] of casos) {
    const redis = redisFalso();
    assert.equal(await rodar(redis, ig, extra), 1);
    assert.deepEqual([...redis.m.keys()], []);
  }
});

test('sem confirmação da Meta não repete sozinho: a trava fica', async () => {
  for (const status of [0, 500]) {
    const redis = redisFalso();
    const ig = igFalso({ publicar: new ErroInstagram({ status, mensagem: 'sem resposta' }) });
    assert.equal(await rodar(redis, ig), 1);
    assert.equal(redis.m.has(MARCA), false);
    assert.equal(redis.m.get(TRAVA), 'publicando');
    assert.equal(await rodar(redis, ig), 0);
    assert.equal(ig.chamadas.filter(([n]) => n === 'publicar').length, 1);
  }
});

test('story no ar sem marca gravada não repete: a trava fica', async () => {
  const redis = redisFalso();
  const { set } = redis;
  redis.set = async (k, v, op) => { if (k === MARCA) throw new Error('fora do ar'); return set(k, v, op); };
  const ig = igFalso();
  assert.equal(await rodar(redis, ig), 1);
  assert.equal(await rodar(redis, ig), 0);
  assert.equal(ig.chamadas.filter(([n]) => n === 'publicar').length, 1);
});

test('duas datas na mesma hora: a falha de uma não segura a outra', async () => {
  const natal = SUGESTOES.find((s) => s.id === 'natal');
  const itens = [{ ...natal, id: 'primeira' }, natal];
  const redis = redisFalso({ [CHAVE_DATAS]: JSON.stringify({ itens }) });
  const fetchFn = async (url) => (url.includes('primeira') ? new Response('', { status: 500 }) : arteOk());
  assert.equal(await rodar(redis, igFalso(), { fetchFn }), 1);
  assert.equal(redis.m.has(MARCA), true);
  assert.equal(redis.m.has(chaveDataPublicada('primeira', 2026)), false);
});

test('dry-run gera a arte e não publica', async (t) => {
  const antes = process.cwd();
  const pasta = await mkdtemp(path.join(tmpdir(), 'datas-'));
  t.after(async () => { process.chdir(antes); await rm(pasta, { recursive: true, force: true }); });
  process.chdir(pasta);
  const redis = redisFalso();
  const ig = igFalso();
  assert.equal(await rodar(redis, ig, { dryRun: true }), 0);
  assert.deepEqual(await readdir('instagram-preview'), ['natal.jpg']);
  assert.equal(ig.chamadas.length, 0);
  assert.equal(redis.m.size, 0);
});

test('chaves de desligar: GitHub, stories e CMS seguram a publicação', async () => {
  const desligado = { [CHAVE_CONFIG]: JSON.stringify({ instagram: { ...PADRAO.instagram, ativo: false } }) };
  for (const [inicial, env] of [
    [{}, { ...ENV, INSTAGRAM_ATIVO: 'false' }],
    [{}, { ...ENV, INSTAGRAM_STORIES: 'false' }],
    [desligado, ENV],
  ]) {
    const ig = igFalso();
    assert.equal(await rodar(redisFalso(inicial), ig, { env }), 0);
    assert.equal(ig.chamadas.length, 0);
  }
});

test('sem data para agora sai 0; sem Redis ou sem token sai 1', async () => {
  const ig = igFalso();
  assert.equal(await rodar(redisFalso(), ig, { agora: new Date('2026-12-24T12:00:00Z') }), 0);
  assert.equal(await rodar(null, ig), 1);
  assert.equal(await rodar(redisFalso(), ig, { env: { ...ENV, INSTAGRAM_ACCESS_TOKEN: '' } }), 1);
  assert.equal(ig.chamadas.length, 0);
});
