import test from 'node:test';
import assert from 'node:assert/strict';
import { traduzirAssunto, validarTraducao, chaveTraducao, lerTraducao, salvarTraducao } from '../_lib/caderno/traducao.js';

const assunto = {
  chave: 'roblox-ftc',
  titulo: "FTC sues Roblox and its CEO for 'empty promises' over child safety claims",
  veiculos: [{ nome: 'The Verge', titulo: 'FTC sues Roblox over child safety', idioma: 'en' }],
};
const valida = { titulo: 'FTC processa a Roblox e seu CEO por promessas vazias sobre segurança infantil', resumo: 'A agência americana abriu um processo contra a Roblox, segundo o The Verge.' };

const respostaGemini = (dados) => async () => ({
  status: 200,
  json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(dados) }] } }] }),
});

test('validarTraducao: aceita texto válido e rejeita vazio, longo e sem acentos', () => {
  assert.deepEqual(validarTraducao(valida), valida);
  assert.throws(() => validarTraducao({ titulo: '', resumo: 'x' }), /título vazio/);
  assert.throws(() => validarTraducao({ titulo: 'a'.repeat(141), resumo: 'x' }), /título passa de 140/);
  assert.throws(() => validarTraducao({ titulo: 'ação', resumo: 'b'.repeat(281) }), /resumo passa de 280/);
  assert.throws(() => validarTraducao({ titulo: 'FTC processa a Roblox por seguranca infantil', resumo: 'A agencia abriu um processo contra a empresa' }), /sem acentuação/);
});

test('traduzirAssunto: devolve titulo e resumo validados e envia só as manchetes', async () => {
  let corpo;
  const fetchFn = async (url, op) => { corpo = JSON.parse(op.body); return respostaGemini(valida)(); };
  const t = await traduzirAssunto(assunto, { env: { GEMINI_API_KEY: 'k' }, fetchFn });
  assert.deepEqual(t, valida);
  assert.match(corpo.contents[0].parts[0].text, /The Verge: FTC sues Roblox over child safety/);
});

test('traduzirAssunto: resposta inválida da IA lança', async () => {
  await assert.rejects(
    traduzirAssunto(assunto, { env: { GEMINI_API_KEY: 'k' }, fetchFn: respostaGemini({ titulo: '', resumo: '' }) }),
    /tradução inválida/,
  );
});

test('cache: grava com TTL de 7 dias e lê de volta', async () => {
  const kv = new Map();
  const ttl = [];
  const redis = { async get(k) { return kv.get(k) ?? null; }, async set(k, v, o) { kv.set(k, v); ttl.push(o.ex); } };
  assert.equal(chaveTraducao('x'), 'caderno:radar:pt:x');
  assert.equal(await lerTraducao(redis, 'x'), null);
  await salvarTraducao(redis, 'x', valida);
  assert.deepEqual(ttl, [7 * 24 * 3600]);
  assert.deepEqual(await lerTraducao(redis, 'x'), valida);
});
