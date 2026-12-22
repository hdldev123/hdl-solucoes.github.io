import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarInstagram, ErroInstagram } from './instagram-api.mjs';

const TOKEN = 'SEGREDO-TOKEN-999';

function fetchFalso(respostas) {
  const chamadas = [];
  const fn = async (url, init = {}) => {
    chamadas.push({ url, init });
    const r = typeof respostas === 'function' ? respostas(url, init) : respostas;
    return { ok: r.ok ?? true, status: r.status ?? 200, json: async () => r.corpo };
  };
  fn.chamadas = chamadas;
  return fn;
}

const cliente = (fetchFn, extra = {}) => criarInstagram({ token: TOKEN, userId: '111', fetchFn, ...extra });

test('criarReel: parâmetros sem trial', async () => {
  const f = fetchFalso({ corpo: { id: 'c1', uri: 'https://rupload/x' } });
  const r = await cliente(f).criarReel({ legenda: 'Oi' });
  assert.deepEqual(r, { id: 'c1', uri: 'https://rupload/x' });
  const { url, init } = f.chamadas[0];
  assert.equal(url, 'https://graph.facebook.com/v27.0/111/media');
  const p = new URLSearchParams(init.body);
  assert.equal(p.get('media_type'), 'REELS');
  assert.equal(p.get('upload_type'), 'resumable');
  assert.equal(p.get('caption'), 'Oi');
  assert.equal(p.has('trial_params'), false);
});

test('criarReel: trial envia trial_params com a graduação', async () => {
  const f = fetchFalso({ corpo: { id: 'c2' } });
  await cliente(f).criarReel({ legenda: 'x', trial: true });
  assert.equal(new URLSearchParams(f.chamadas[0].init.body).get('trial_params'), JSON.stringify({ graduation_strategy: 'SS_PERFORMANCE' }));
  await cliente(f).criarReel({ legenda: 'x', trial: true, graduacao: 'MANUAL' });
  assert.equal(new URLSearchParams(f.chamadas[1].init.body).get('trial_params'), JSON.stringify({ graduation_strategy: 'MANUAL' }));
});

test('enviarVideo: url, cabeçalhos e corpo', async () => {
  const f = fetchFalso({ corpo: { success: true } });
  const buf = Buffer.from('video-bytes');
  const r = await cliente(f, { versao: 'v30.0' }).enviarVideo('abc', buf);
  assert.deepEqual(r, { success: true });
  const { url, init } = f.chamadas[0];
  assert.equal(url, 'https://rupload.facebook.com/ig-api-upload/v30.0/abc');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, `OAuth ${TOKEN}`);
  assert.equal(init.headers.offset, '0');
  assert.equal(init.headers.file_size, String(buf.length));
  assert.equal(init.body, buf);
});

test('enviarVideo: usa a uri do rupload quando válida e ignora uri de outro host', async () => {
  const f = fetchFalso({ corpo: { success: true } });
  await cliente(f).enviarVideo('abc', Buffer.from('x'), 'https://rupload.facebook.com/ig-api-upload/v27.0/abc-uri');
  assert.equal(f.chamadas[0].url, 'https://rupload.facebook.com/ig-api-upload/v27.0/abc-uri');
  await cliente(f).enviarVideo('abc', Buffer.from('x'), 'https://malicioso.example/x');
  assert.equal(f.chamadas[1].url, 'https://rupload.facebook.com/ig-api-upload/v27.0/abc');
});

test('enviarVideo: erro sem vazar o token', async () => {
  const f = fetchFalso({ ok: false, status: 400, corpo: { error: { code: 100, message: `token ${TOKEN} inválido` } } });
  await assert.rejects(cliente(f).enviarVideo('abc', Buffer.from('x')), (e) => {
    assert.ok(e instanceof ErroInstagram);
    assert.equal(e.codigo, 100);
    assert.equal(e.status, 400);
    assert.ok(!e.message.includes(TOKEN));
    return true;
  });
  const g = fetchFalso({ corpo: { success: false } });
  await assert.rejects(cliente(g).enviarVideo('abc', Buffer.from('x')), ErroInstagram);
  const h = async () => { throw new Error(`falha com ${TOKEN}`); };
  await assert.rejects(cliente(h).enviarVideo('abc', Buffer.from('x')), (e) => !e.message.includes(TOKEN));
});

test('insights: lê total_value e values', async () => {
  const f = fetchFalso({
    corpo: { data: [
      { name: 'reach', values: [{ value: 120 }] },
      { name: 'likes', total_value: { value: 9 } },
      { name: 'saved', total_value: { value: 0 } },
    ] },
  });
  const r = await cliente(f).insights('m1', ['reach', 'likes', 'saved']);
  assert.deepEqual(r, { reach: 120, likes: 9, saved: 0 });
  assert.equal(f.chamadas[0].url, 'https://graph.facebook.com/v27.0/m1/insights?metric=reach%2Clikes%2Csaved');
});

test('aguardarContainer: PUBLISHED conta como pronto e IN_PROGRESS espera', async () => {
  const estados = ['IN_PROGRESS', 'PUBLISHED'];
  const f = fetchFalso(() => ({ corpo: { status_code: estados.shift() } }));
  const r = await cliente(f).aguardarContainer('c', { tentativas: 3, intervaloMs: 0, esperar: async () => {} });
  assert.equal(r.status_code, 'PUBLISHED');
  assert.equal(f.chamadas.length, 2);
});
