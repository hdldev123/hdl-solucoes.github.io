import test from 'node:test';
import assert from 'node:assert/strict';
import { processar, gerarFala, pcmParaMp3, validarParametros } from '../caderno/voz.js';
import { montarFila, hashTexto, urlAudio } from '../../src/caderno/artigo/filaLeitura.js';

const POST = {
  titulo: 'Título da notícia',
  subtitulo: 'Subtítulo',
  pontosChave: ['Ponto um'],
  secoes: [{ titulo: 'Seção', paragrafos: ['Parágrafo um.', 'Parágrafo dois.'] }],
  porQueImporta: 'Importa porque sim.',
  fontes: [{ nome: 'Fonte A' }, { nome: 'Fonte A' }, { nome: 'Fonte B' }],
};
const FILA = montarFila(POST);
const ENV = { GEMINI_API_KEY: 'chave-teste', CADERNO_SALT: 'sal' };

// PCM 16-bit LE mono 24 kHz sintético (senoide de 440 Hz)
function senoide(segundos = 0.5) {
  const n = Math.floor(24000 * segundos);
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i += 1) pcm.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / 24000) * 12000), i * 2);
  return pcm;
}

function respostaGemini(pcm) {
  return { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16', data: pcm.toString('base64') } }] } }] };
}

// fetch falso: a notícia JSON no host + respostas sequenciais do Gemini
function fetchFalso({ gemini = [{ status: 200, corpo: respostaGemini(senoide()) }], tipoPost = 'application/json' } = {}) {
  const chamadas = [];
  const fila = [...gemini];
  const fn = async (url, opcoes) => {
    chamadas.push({ url: String(url), opcoes });
    if (String(url).includes('/caderno/posts/')) {
      return new Response(JSON.stringify(POST), { status: 200, headers: { 'content-type': tipoPost } });
    }
    const r = fila.length > 1 ? fila.shift() : fila[0];
    return new Response(JSON.stringify(r.corpo ?? {}), { status: r.status, headers: { 'content-type': 'application/json' } });
  };
  return { fn, chamadas };
}

function redisFalso() {
  const kv = new Map();
  return {
    kv,
    sets: [],
    async get(k) { return kv.has(k) ? kv.get(k) : null; },
    async set(k, v, op = {}) {
      this.sets.push({ k, op });
      if (op.nx && kv.has(k)) return null;
      kv.set(k, v);
      return 'OK';
    },
    async del(k) { return kv.delete(k) ? 1 : 0; },
    async incr(k) { const n = (Number(kv.get(k)) || 0) + 1; kv.set(k, n); return n; },
    async expire() { return 1; },
  };
}

function req(query, extras = {}) {
  const qs = new URLSearchParams(query).toString();
  return { method: 'GET', url: `/api/caderno/voz?${qs}`, headers: { host: 'site.teste', 'x-forwarded-for': '1.2.3.4' }, ...extras };
}

const consulta = (i = 0) => ({ slug: 'noticia-teste', i: String(i), h: hashTexto(FILA[i].texto) });

test('voz: validarParametros', () => {
  assert.equal(validarParametros({ slug: 'X!', i: '0', h: 'abcdef12' }).erro, 'Notícia inválida.');
  assert.ok(validarParametros({ slug: 'noticia-teste', i: '-1', h: 'abcdef12' }).erro);
  assert.ok(validarParametros({ slug: 'noticia-teste', i: '1.5', h: 'abcdef12' }).erro);
  assert.ok(validarParametros({ slug: 'noticia-teste', i: '0', h: 'ABCDEF12' }).erro);
  assert.deepEqual(validarParametros({ slug: 'noticia-teste', i: '3', h: 'abcdef12' }), { slug: 'noticia-teste', indice: 3, hash: 'abcdef12' });
});

test('voz: parâmetros inválidos -> 400 e método errado -> 405', async () => {
  const { fn } = fetchFalso();
  const r = await processar(req({ slug: 'a', i: '0', h: 'x' }), { fetchFn: fn, env: ENV, redis: redisFalso() });
  assert.equal(r.status, 400);
  const r2 = await processar(req(consulta(), { method: 'POST' }), { fetchFn: fn, env: ENV, redis: redisFalso() });
  assert.equal(r2.status, 405);
});

test('voz: notícia inexistente (HTML do rewrite) -> 404; índice fora da fila -> 404', async () => {
  const html = fetchFalso({ tipoPost: 'text/html' });
  assert.equal((await processar(req(consulta()), { fetchFn: html.fn, env: ENV, redis: redisFalso() })).status, 404);
  const { fn } = fetchFalso();
  assert.equal((await processar(req({ ...consulta(), i: '99' }), { fetchFn: fn, env: ENV, redis: redisFalso() })).status, 404);
});

test('voz: hash diferente do texto -> 409 sem chamar o Gemini', async () => {
  const { fn, chamadas } = fetchFalso();
  const r = await processar(req({ ...consulta(), h: '00000000' }), { fetchFn: fn, env: ENV, redis: redisFalso() });
  assert.equal(r.status, 409);
  assert.equal(chamadas.length, 1);
});

test('voz: sem GEMINI_API_KEY -> 503 sem_chave', async () => {
  const { fn } = fetchFalso();
  const r = await processar(req(consulta()), { fetchFn: fn, env: { CADERNO_SALT: 'sal' }, redis: redisFalso() });
  assert.equal(r.status, 503);
  assert.equal(r.corpo.motivo, 'sem_chave');
});

test('voz: sucesso devolve MP3 imutável e usa o formato atual do Gemini', async () => {
  const { fn, chamadas } = fetchFalso();
  const r = await processar(req(consulta(2)), { fetchFn: fn, env: ENV, redis: redisFalso() });
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'audio/mpeg');
  assert.equal(r.headers['Cache-Control'], 'public, max-age=31536000, s-maxage=31536000, immutable');
  assert.equal(r.headers['Content-Length'], String(r.corpo.length));
  const inicio = r.corpo.subarray(0, 3);
  assert.ok(inicio.toString('latin1') === 'ID3' || (inicio[0] === 0xff && (inicio[1] & 0xe0) === 0xe0), 'deve começar com frame MP3');
  assert.ok(r.corpo.length > 1000);

  const g = chamadas.find((c) => c.url.includes('generativelanguage'));
  assert.match(g.url, /models\/gemini-3\.8-flash-tts:generateContent$/);
  assert.equal(g.opcoes.headers['x-goog-api-key'], 'chave-teste');
  const corpo = JSON.parse(g.opcoes.body);
  assert.equal(corpo.contents[0].parts[0].text, FILA[2].texto);
  assert.ok(corpo.contents[0].parts[0].speech_metadata.style);
  assert.equal(corpo.generationConfig.speechConfig.voiceConfig.voice, 'Sulafat');
  assert.equal(corpo.generationConfig.responseFormat.audio.sampleRate, 24000);
});

test('voz: saída em WAV tem o cabeçalho de 44 bytes ignorado', async () => {
  const pcm = senoide(0.3);
  const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(40), pcm]);
  const { fn } = fetchFalso({ gemini: [{ status: 200, corpo: respostaGemini(wav) }] });
  const saida = await gerarFala('oi', { fetchFn: fn, env: ENV });
  assert.equal(saida.length, pcm.length);
});

test('voz: 400 no formato atual faz fallback para o formato clássico', async () => {
  const { fn, chamadas } = fetchFalso({
    gemini: [{ status: 400, corpo: { error: 'campo desconhecido' } }, { status: 200, corpo: respostaGemini(senoide()) }],
  });
  const r = await processar(req(consulta()), { fetchFn: fn, env: ENV, redis: redisFalso() });
  assert.equal(r.status, 200);
  const g = chamadas.filter((c) => c.url.includes('generativelanguage'));
  assert.equal(g.length, 2);
  const segundo = JSON.parse(g[1].opcoes.body);
  assert.equal(segundo.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Sulafat');
  assert.equal(segundo.generationConfig.responseFormat, undefined);
  assert.equal(segundo.contents[0].parts[0].speech_metadata, undefined);
});

test('voz: 5xx tem uma nova tentativa; falha persistente -> 502', async () => {
  const ok = fetchFalso({ gemini: [{ status: 503, corpo: {} }, { status: 200, corpo: respostaGemini(senoide(0.2)) }] });
  assert.equal((await processar(req(consulta()), { fetchFn: ok.fn, env: ENV, redis: redisFalso() })).status, 200);
  const ruim = fetchFalso({ gemini: [{ status: 500, corpo: {} }] });
  const r = await processar(req(consulta()), { fetchFn: ruim.fn, env: ENV, redis: redisFalso() });
  assert.equal(r.status, 502);
  assert.ok(r.corpo.erro);
});

test('voz: rate limit por IP -> 429 com Retry-After', async () => {
  const redis = redisFalso();
  const { fn } = fetchFalso({ tipoPost: 'text/html' }); // 404 barato; o limite vem antes
  const agora = Date.UTC(2026, 11, 2, 12, 0, 10);
  let ultimo;
  for (let i = 0; i < 61; i += 1) ultimo = await processar(req(consulta()), { fetchFn: fn, env: ENV, redis, agora });
  assert.equal(ultimo.status, 429);
  assert.ok(Number(ultimo.headers['Retry-After']) >= 1);
});

test('voz: teto diário global -> 503 limite_dia (só conta gerações bem-sucedidas)', async () => {
  const redis = redisFalso();
  const { fn } = fetchFalso();
  const agora = Date.UTC(2026, 11, 2, 12, 0, 0);
  const env = { ...ENV, CADERNO_VOZ_LIMITE_DIA: '2' };
  const rs = [];
  // trechos diferentes (o mesmo trecho vem do cache e não conta)
  for (let i = 0; i < 3; i += 1) rs.push(await processar(req(consulta(i)), { fetchFn: fn, env, redis, agora }));
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 503]);
  assert.equal(rs[2].corpo.motivo, 'limite_dia');
  assert.equal(redis.kv.get('caderno:voz:dia:2026-12-02'), 2);
});

test('voz: parâmetro extra na URL -> 400 no-store sem Gemini', async () => {
  const { fn, chamadas } = fetchFalso();
  const redis = redisFalso();
  const r = await processar(req({ ...consulta(), z: '1' }), { fetchFn: fn, env: ENV, redis });
  assert.equal(r.status, 400);
  assert.ok(r.corpo.erro);
  assert.equal(chamadas.length, 0);
  assert.equal(redis.sets.length, 0);
});

test('voz: sem Redis -> 503 indisponivel e não chama o Gemini', async () => {
  const { fn, chamadas } = fetchFalso();
  const r = await processar(req(consulta()), { fetchFn: fn, env: ENV, redis: null });
  assert.equal(r.status, 503);
  assert.equal(r.corpo.motivo, 'indisponivel');
  assert.equal(chamadas.length, 0);
});

test('voz: segunda requisição serve do cache Redis sem chamar o Gemini nem contar no teto', async () => {
  const { fn, chamadas } = fetchFalso();
  const redis = redisFalso();
  const d = { fetchFn: fn, env: ENV, redis };
  const a = await processar(req(consulta(1)), d);
  const b = await processar(req(consulta(1)), d);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.deepEqual(b.corpo, a.corpo);
  assert.equal(chamadas.filter((c) => c.url.includes('generativelanguage')).length, 1);
  const chave = `caderno:voz:mp3:noticia-teste:1:${hashTexto(FILA[1].texto)}`;
  assert.equal(typeof redis.kv.get(chave), 'string');
  assert.equal(redis.sets.find((s) => s.k === chave).op.ex, 7 * 24 * 3600);
  assert.equal([...redis.kv.keys()].some((k) => k.includes(':trava:')), false, 'trava liberada');
  const dia = [...redis.kv.entries()].find(([k]) => k.startsWith('caderno:voz:dia:'));
  assert.equal(dia[1], 1);
});

test('voz: trava ocupada -> espera e serve o que a outra requisição gerou', async () => {
  const { fn, chamadas } = fetchFalso();
  const redis = redisFalso();
  const mp3 = pcmParaMp3(senoide(0.3));
  const sufixo = `noticia-teste:0:${hashTexto(FILA[0].texto)}`;
  redis.kv.set(`caderno:voz:trava:${sufixo}`, '1');
  let esperas = 0;
  const dormir = async () => {
    esperas += 1;
    if (esperas === 3) redis.kv.set(`caderno:voz:mp3:${sufixo}`, mp3.toString('base64'));
  };
  const r = await processar(req(consulta(0)), { fetchFn: fn, env: ENV, redis, dormir });
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo, mp3);
  assert.equal(esperas, 3);
  assert.equal(chamadas.filter((c) => c.url.includes('generativelanguage')).length, 0);
});

test('voz: trava ocupada e nada aparece -> 503 ocupado', async () => {
  const { fn } = fetchFalso();
  const redis = redisFalso();
  redis.kv.set(`caderno:voz:trava:noticia-teste:0:${hashTexto(FILA[0].texto)}`, '1');
  const r = await processar(req(consulta(0)), { fetchFn: fn, env: ENV, redis, dormir: async () => {} });
  assert.equal(r.status, 503);
  assert.equal(r.corpo.motivo, 'ocupado');
});

test('voz: falha na geração não consome o teto e libera a trava', async () => {
  const { fn } = fetchFalso({ gemini: [{ status: 500, corpo: {} }] });
  const redis = redisFalso();
  const r = await processar(req(consulta()), { fetchFn: fn, env: ENV, redis });
  assert.equal(r.status, 502);
  assert.equal([...redis.kv.keys()].filter((k) => k.startsWith('caderno:voz:dia:') || k.includes(':trava:')).length, 0);
});

async function audioDe(headers = {}, method = 'GET') {
  const { fn } = fetchFalso();
  const redis = redisFalso();
  const d = { fetchFn: fn, env: ENV, redis };
  const cheio = await processar(req(consulta()), d);
  const r = await processar(req(consulta(), { method, headers: { host: 'site.teste', 'x-forwarded-for': '1.2.3.4', ...headers } }), d);
  return { cheio, r };
}

test('voz: sem Range -> 200 com Accept-Ranges', async () => {
  const { cheio } = await audioDe();
  assert.equal(cheio.status, 200);
  assert.equal(cheio.headers['Accept-Ranges'], 'bytes');
});

test('voz: Range bytes=0-1 -> 206 com 2 bytes e Content-Range', async () => {
  const { cheio, r } = await audioDe({ range: 'bytes=0-1' });
  assert.equal(r.status, 206);
  assert.equal(r.corpo.length, 2);
  assert.deepEqual(r.corpo, cheio.corpo.subarray(0, 2));
  assert.equal(r.headers['Content-Range'], `bytes 0-1/${cheio.corpo.length}`);
  assert.equal(r.headers['Content-Length'], '2');
  assert.equal(r.headers['Content-Type'], 'audio/mpeg');
  assert.equal(r.headers['Accept-Ranges'], 'bytes');
  assert.match(r.headers['Cache-Control'], /immutable/);
});

test('voz: Range aberto (bytes=a-) e sufixo (bytes=-10)', async () => {
  const { cheio, r } = await audioDe({ range: 'bytes=-10' });
  const t = cheio.corpo.length;
  assert.equal(r.status, 206);
  assert.deepEqual(r.corpo, cheio.corpo.subarray(t - 10));
  assert.equal(r.headers['Content-Range'], `bytes ${t - 10}-${t - 1}/${t}`);
  const aberto = await audioDe({ range: 'bytes=100-' });
  assert.equal(aberto.r.status, 206);
  assert.equal(aberto.r.corpo.length, t - 100);
  assert.equal(aberto.r.headers['Content-Range'], `bytes 100-${t - 1}/${t}`);
});

test('voz: Range fora do arquivo ou inválido -> 416 com Content-Range */total', async () => {
  const { cheio } = await audioDe();
  const t = cheio.corpo.length;
  for (const range of [`bytes=${t}-`, `bytes=${t + 5}-${t + 9}`, 'bytes=5-2', 'bytes=-', 'bytes=abc']) {
    const { r } = await audioDe({ range });
    assert.equal(r.status, 416, range);
    assert.equal(r.headers['Content-Range'], `bytes */${t}`, range);
  }
});

test('voz: HEAD devolve os cabeçalhos sem corpo', async () => {
  const { cheio, r } = await audioDe({}, 'HEAD');
  assert.equal(r.status, 200);
  assert.equal(r.corpo.length, 0);
  assert.equal(r.headers['Content-Length'], String(cheio.corpo.length));
  assert.equal(r.headers['Content-Type'], 'audio/mpeg');
  assert.equal(r.headers['Accept-Ranges'], 'bytes');
});

test('voz: pcmParaMp3 gera MP3 válido', () => {
  const mp3 = pcmParaMp3(senoide(1));
  assert.ok(mp3.length > 2000 && mp3.length < 12000);
  assert.equal(mp3[0], 0xff);
});

// ---- filaLeitura ----
test('filaLeitura: montarFila preserva ordem, ids e deduplica fontes', () => {
  assert.deepEqual(FILA.map((f) => f.id), [
    'artigo-titulo', 'artigo-subtitulo', 'artigo-pontos', 'ponto-0', 'secao-0-titulo', 'par-0-0', 'par-0-1',
    'artigo-importa', 'artigo-importa-texto', 'artigo-fontes',
  ]);
  assert.equal(FILA.at(-1).texto, 'Fontes: Fonte A, Fonte B.');
  assert.deepEqual(montarFila({ titulo: 'T', secoes: [{ paragrafos: ['  ', 'x'] }] }).map((f) => f.texto), ['T', 'x']);
});

test('filaLeitura: hashTexto estável (FNV-1a) e urlAudio', () => {
  assert.equal(hashTexto(''), '811c9dc5');
  assert.equal(hashTexto('a'), 'e40c292c');
  assert.match(hashTexto('Olá, mundo'), /^[0-9a-f]{8}$/);
  assert.notEqual(hashTexto('a'), hashTexto('b'));
  assert.equal(urlAudio('meu-slug', 3, 'a'), '/api/caderno/voz?slug=meu-slug&i=3&h=e40c292c');
});
