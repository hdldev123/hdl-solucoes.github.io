// Formulário "Fale com a HDL": a mensagem precisa chegar à caixa de e-mail, ou a tela não pode dizer que chegou.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerCaderno } from '../_lib/caderno/rotas.js';
import { REGRA_TOTAL } from '../_lib/caderno/contato.js';
import { criarBrevo, ErroBrevo, remetente } from '../_lib/brevo.js';
import { emailContato } from '../_lib/email-contato.js';
import { enviarMensagem, guardarNoBrevo } from '../../src/contato/enviar.js';

process.env.CADERNO_SALT = 'sal-de-teste';
const VALIDO = { email: 'Ana@Exemplo.com', descricao: 'Quero um app', site: '', tempo: 9000 };

function redisFalso(kv = new Map()) {
  return {
    async incr(k) { const n = (kv.get(k) || 0) + 1; kv.set(k, n); return n; },
    async expire() { return 1; },
    async get(k) { return kv.get(k) ?? null; },
  };
}
function brevoFalso(falha) {
  const enviados = [];
  return { configurado: true, enviados, async enviarTransacional(m) { if (falha) throw falha; enviados.push(m); } };
}
async function pedir(corpo, deps, ip = '1.2.3.4') {
  const res = { setHeader() {}, end(s) { this.corpo = JSON.parse(s); } };
  await criarHandlerCaderno({ redis: redisFalso(), ...deps })({
    method: 'POST', url: '/api/caderno/contato', body: corpo,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
  }, res);
  return res;
}

test('envia para o e-mail de contato publicado no painel, com resposta para o visitante', async () => {
  const brevo = brevoFalso();
  const redis = redisFalso(new Map([['cms:publicado', { documento: { site: { emailContato: 'caixa@hdl.test' } } }]]));
  const r = await pedir(VALIDO, { brevo, redis });
  assert.deepEqual([r.statusCode, r.corpo], [200, { ok: true }]);
  assert.equal(brevo.enviados.length, 1);
  const [m] = brevo.enviados;
  assert.equal(m.para, 'caixa@hdl.test');
  assert.equal(m.responderPara, 'ana@exemplo.com');
  assert.match(m.texto, /Quero um app/);
  assert.match(m.assunto, /ana@exemplo\.com/);
});

test('recusa dados inválidos, campo invisível preenchido e envio instantâneo, sem mandar nada', async () => {
  const brevo = brevoFalso();
  const ruins = [{ email: 'ana' }, { descricao: '  ' }, { descricao: 7 }, { descricao: 'x'.repeat(201) }, { site: 'x' }, { tempo: 10 }, { tempo: undefined }];
  for (const [i, ruim] of ruins.entries()) {
    const r = await pedir({ ...VALIDO, ...ruim }, { brevo }, `9.9.9.${i}`);
    assert.equal(r.statusCode, 400, JSON.stringify(ruim));
    assert.ok(r.corpo.erro);
  }
  assert.equal(brevo.enviados.length, 0);
});

test('falha ou falta de configuração do Brevo nunca vira sucesso nem expõe o motivo', async () => {
  const falha = await pedir(VALIDO, { brevo: brevoFalso(new ErroBrevo(401, 'unauthorized', 'Key not found')) });
  const semChave = await pedir(VALIDO, { brevo: criarBrevo({ apiKey: '' }) });
  for (const r of [falha, semChave]) assert.deepEqual([r.statusCode, r.corpo], [503, { erro: 'Envio indisponível no momento.' }]);
});

test('limita por pessoa e no total do dia', async () => {
  const brevo = brevoFalso();
  const redis = redisFalso();
  const agora = 1_800_000_000_000;
  for (let i = 0; i < 5; i += 1) assert.equal((await pedir(VALIDO, { brevo, redis, agora })).statusCode, 200);
  assert.equal((await pedir(VALIDO, { brevo, redis, agora })).statusCode, 429);
  for (let i = 5; i < REGRA_TOTAL[0].max; i += 1) assert.equal((await pedir(VALIDO, { brevo, redis, agora }, `8.8.8.${i}`)).statusCode, 200);
  assert.equal((await pedir(VALIDO, { brevo, redis, agora }, '7.7.7.7')).statusCode, 503);
  assert.equal(brevo.enviados.length, REGRA_TOTAL[0].max);
});

test('o texto do visitante não vira HTML nem comando do Brevo', () => {
  const m = emailContato({ email: 'a{{b}}@x.com', descricao: '<img src=x> {{ contact.EMAIL }} {% if %} {{{x}}} {#n#}' });
  assert.doesNotMatch(m.html, /<img/);
  for (const parte of [m.assunto, m.html, m.texto]) assert.doesNotMatch(parte, /\{[{%#]/);
});

test('o Brevo recebe o endereço de resposta e o nome do remetente', async () => {
  let corpo;
  const fetch = async (_, init) => { corpo = JSON.parse(init.body); return { ok: true, status: 201, json: async () => ({}) }; };
  const brevo = criarBrevo({ apiKey: 'k', env: {}, fetch });
  await brevo.enviarTransacional({ para: 'a@x.com', assunto: 'A', html: 'h', responderPara: 'v@x.com', nomeRemetente: 'Site da HDL' });
  assert.deepEqual(corpo.replyTo, { email: 'v@x.com' });
  assert.deepEqual(corpo.sender, { ...remetente({}), name: 'Site da HDL' });
  await brevo.enviarTransacional({ para: 'a@x.com', assunto: 'A', html: 'h' });
  assert.equal('replyTo' in corpo, false);
  assert.deepEqual(corpo.sender, remetente({}));
});

test('a tela só confirma quando o site respondeu que enviou', async (t) => {
  const responder = (status, dados) => t.mock.method(globalThis, 'fetch', async () => new Response(typeof dados === 'string' ? dados : JSON.stringify(dados), { status }));
  responder(200, { ok: true });
  assert.equal(await enviarMensagem(VALIDO), null);
  responder(429, { erro: 'Muitas tentativas.' });
  assert.equal(await enviarMensagem(VALIDO), 'Muitas tentativas.');
  for (const [status, dados] of [[503, { erro: 'Envio indisponível no momento.' }], [200, '<html>'], [504, 'timeout'], [200, {}]]) {
    responder(status, dados);
    assert.match(await enviarMensagem(VALIDO), /e-mail abaixo do formulário/);
  }
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch'); });
  assert.match(await enviarMensagem(VALIDO), /e-mail abaixo do formulário/);
  await guardarNoBrevo('https://brevo.test', new URLSearchParams()); // não lança
});
