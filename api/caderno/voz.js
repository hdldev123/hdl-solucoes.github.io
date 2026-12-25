// GET|HEAD /api/caderno/voz?slug=...&i=...&h=...
// Narra um trecho da notícia com o Gemini TTS e devolve MP3 (mono, 24 kHz).
// Resposta de áudio, por isso não usa criarHandler (que responde JSON). A URL traz o
// hash do texto, então o resultado é imutável e a CDN da Vercel guarda por 1 ano.
// Defesas de custo: só aceita slug/i/h (sem variações de URL para furar a CDN), exige
// Redis, guarda o MP3 no Redis (7 dias), usa trava single-flight por trecho e conta o
// teto diário só em gerações bem-sucedidas. Suporta Range (206) para o iOS Safari.
import { Mp3Encoder } from '@breezystack/lamejs';
import { extrairIp, gerarIpHash, responder } from '../_lib/http.js';
import { obterRedis } from '../_lib/redis.js';
import { verificarLimite } from '../_lib/limite.js';
import { slugValido } from '../_lib/slug.js';
import { montarFila, hashTexto } from '../../src/caderno/artigo/filaLeitura.js';
import { reportarErro } from '../_lib/monitoramento.js';

const RE_HASH = /^[0-9a-f]{8}$/;
const RE_HOST = /^[a-z0-9.-]+(?::\d{1,5})?$/i;
const TAXA = 24000;
const KBPS = 48;
const LIMITE_DIA_PADRAO = 3000;
const REGRAS = [
  { janela: 60, max: 60 },
  { janela: 3600, max: 600 },
];
const PARAMS_PERMITIDOS = new Set(['slug', 'i', 'h']);
const TTL_MP3 = 7 * 24 * 3600;
const TTL_TRAVA = 50; // maior que o orçamento de 45 s da geração
const ORCAMENTO_MS = 45000;
const MIN_RESTANTE_MS = 5000;
const ESPERA_INTERVALO_MS = 700;
const ESPERA_TENTATIVAS = 36; // ~25 s
const CACHE_IMUTAVEL = 'public, max-age=31536000, s-maxage=31536000, immutable';
const ESTILO = 'narração de notícia em português do Brasil, tom natural, calmo e acolhedor, ritmo de conversa, sem exagero';
const URL_GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models';

class ErroVoz extends Error {
  constructor(status, mensagem, extras = {}) {
    super(mensagem);
    this.status = status;
    this.extras = extras;
  }
}

function lerQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    return Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  } catch {
    return {};
  }
}

export function validarParametros(query) {
  const { slug, i, h } = query || {};
  if (Object.keys(query || {}).some((k) => !PARAMS_PERMITIDOS.has(k))) return { erro: 'Parâmetros inválidos.' };
  if (!slugValido(slug)) return { erro: 'Notícia inválida.' };
  if (typeof i !== 'string' || !/^\d{1,4}$/.test(i)) return { erro: 'Trecho inválido.' };
  if (typeof h !== 'string' || !RE_HASH.test(h)) return { erro: 'Versão do texto inválida.' };
  return { slug, indice: Number(i), hash: h };
}

async function carregarPost(slug, req, fetchFn) {
  const h = req.headers || {};
  const host = String(h.host || '').trim();
  if (!RE_HOST.test(host)) throw new ErroVoz(503, 'Não foi possível carregar a notícia agora.');
  const proto = String(h['x-forwarded-proto'] || 'https').split(',')[0].trim() === 'http' ? 'http' : 'https';
  let resp;
  try {
    resp = await fetchFn(`${proto}://${host}/caderno/posts/${slug}.json`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new ErroVoz(503, 'Não foi possível carregar a notícia agora.');
  }
  // O rewrite /caderno/* -> index.html responde 200 para inexistentes: exige JSON.
  const tipo = resp.headers?.get?.('content-type') || 'application/json';
  if (!resp.ok || !/json/i.test(tipo)) throw new ErroVoz(404, 'Notícia não encontrada.');
  try {
    return await resp.json();
  } catch {
    throw new ErroVoz(404, 'Notícia não encontrada.');
  }
}

function dormir(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function corpoGemini(texto, voz, formato) {
  if (formato === 'atual') {
    return {
      contents: [{ role: 'user', parts: [{ text: texto, speech_metadata: { style: ESTILO } }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { voice: voz } },
        responseFormat: { audio: { mimeType: 'AUDIO_L16', sampleRate: TAXA } },
      },
    };
  }
  // Formato clássico, sem estilo e sem responseFormat (PCM L16 24 kHz é o padrão).
  return {
    contents: [{ role: 'user', parts: [{ text: texto }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } },
    },
  };
}

// Todas as tentativas (retry e fallback de formato) dividem um único orçamento: `prazo` é
// um timestamp em ms. Cada fetch usa o tempo restante como timeout; se não sobrarem >= 5 s
// não há nova tentativa (devolve a última resposta, ou null se nem a primeira coube).
async function chamarGemini(url, chave, corpo, fetchFn, prazo) {
  let resp = null;
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    const restante = prazo - Date.now();
    if (restante < MIN_RESTANTE_MS) return resp;
    resp = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(restante),
    });
    // 1 nova tentativa em 429/5xx, com espera curta
    if (resp.status !== 429 && resp.status < 500) return resp;
    if (tentativa === 0) await dormir(800);
  }
  return resp;
}

/**
 * Gera a fala (PCM 16-bit LE mono 24 kHz, Buffer) com o Gemini TTS.
 * Tenta primeiro o formato atual da documentação (speech_metadata, voiceConfig.voice,
 * responseFormat). Se a API recusar com 400, repete uma vez no formato clássico
 * (prebuiltVoiceConfig.voiceName, sem estilo e sem responseFormat). Tudo dentro de um
 * orçamento único de tempo (`prazo`, timestamp em ms; padrão agora + 45 s).
 */
export async function gerarFala(texto, { fetchFn = globalThis.fetch, env = process.env, prazo = Date.now() + ORCAMENTO_MS } = {}) {
  const chave = env.GEMINI_API_KEY;
  if (!chave) throw new ErroVoz(503, 'Voz natural indisponível no momento.', { motivo: 'sem_chave' });
  const modelo = env.CADERNO_MODELO_VOZ || 'gemini-3.8-flash-tts';
  const voz = env.CADERNO_VOZ || 'Sulafat';
  const url = `${URL_GEMINI}/${encodeURIComponent(modelo)}:generateContent`;

  let resp;
  try {
    resp = await chamarGemini(url, chave, corpoGemini(texto, voz, 'atual'), fetchFn, prazo);
    if (resp && resp.status === 400) {
      console.warn('[voz] formato atual recusado (400); tentando o formato clássico');
      resp = (await chamarGemini(url, chave, corpoGemini(texto, voz, 'classico'), fetchFn, prazo)) || resp;
    }
  } catch (e) {
    throw new ErroVoz(502, 'Falha ao gerar o áudio.', { detalhe: e?.name });
  }
  if (!resp || !resp.ok) {
    const detalhe = resp ? `HTTP ${resp.status}` : 'sem tempo';
    console.warn(`[voz] Gemini falhou (${detalhe})`);
    throw new ErroVoz(502, 'Falha ao gerar o áudio.', { detalhe });
  }

  let dados;
  try {
    dados = await resp.json();
  } catch {
    throw new ErroVoz(502, 'Resposta de áudio inválida.');
  }
  const partes = dados?.candidates?.[0]?.content?.parts || [];
  const b64 = partes.map((p) => (p.inlineData || p.inline_data)?.data).find(Boolean);
  if (!b64) throw new ErroVoz(502, 'Resposta de áudio vazia.');

  let pcm = Buffer.from(b64, 'base64');
  if (pcm.length > 44 && pcm.toString('latin1', 0, 4) === 'RIFF') pcm = pcm.subarray(44);
  if (pcm.length < 2) throw new ErroVoz(502, 'Resposta de áudio vazia.');
  return pcm;
}

/** PCM 16-bit LE mono 24 kHz -> MP3 mono ~48 kbps (Buffer). */
export function pcmParaMp3(pcm) {
  const amostras = new Int16Array(Math.floor(pcm.length / 2));
  for (let i = 0; i < amostras.length; i += 1) amostras[i] = pcm.readInt16LE(i * 2);
  const enc = new Mp3Encoder(1, TAXA, KBPS);
  const partes = [];
  const bloco = 1152 * 10;
  for (let i = 0; i < amostras.length; i += bloco) {
    const out = enc.encodeBuffer(amostras.subarray(i, i + bloco));
    if (out.length) partes.push(Buffer.from(out));
  }
  const fim = enc.flush();
  if (fim.length) partes.push(Buffer.from(fim));
  return Buffer.concat(partes);
}

function diaUtc(agora) {
  return new Date(agora).toISOString().slice(0, 10);
}

/**
 * Interpreta o cabeçalho Range para um arquivo de `total` bytes.
 * Retorna null (sem Range ou unidade desconhecida -> 200), { invalido: true } (-> 416)
 * ou { inicio, fim } (inclusivo).
 */
export function interpretarRange(cabecalho, total) {
  if (typeof cabecalho !== 'string' || !cabecalho.trim()) return null;
  const valor = cabecalho.trim();
  if (!/^bytes\s*=/i.test(valor)) return null;
  const m = /^bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*$/i.exec(valor);
  if (!m || (m[1] === '' && m[2] === '')) return { invalido: true };
  if (m[1] === '') {
    const n = Number(m[2]);
    if (!(n > 0) || total === 0) return { invalido: true };
    return { inicio: Math.max(0, total - n), fim: total - 1 };
  }
  const inicio = Number(m[1]);
  const fim = m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1);
  if (inicio >= total || fim < inicio) return { invalido: true };
  return { inicio, fim };
}

function respostaAudio(req, mp3) {
  const total = mp3.length;
  const base = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': CACHE_IMUTAVEL };
  const bruto = req.headers?.range;
  const r = interpretarRange(Array.isArray(bruto) ? bruto[0] : bruto, total);
  const semCorpo = req.method === 'HEAD';
  if (!r) {
    return { status: 200, corpo: semCorpo ? Buffer.alloc(0) : mp3, headers: { ...base, 'Content-Length': String(total) } };
  }
  if (r.invalido) {
    return {
      status: 416,
      corpo: Buffer.alloc(0),
      headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${total}`, 'Content-Length': '0', 'Cache-Control': 'no-store' },
    };
  }
  const pedaco = mp3.subarray(r.inicio, r.fim + 1);
  return {
    status: 206,
    corpo: semCorpo ? Buffer.alloc(0) : pedaco,
    headers: { ...base, 'Content-Range': `bytes ${r.inicio}-${r.fim}/${total}`, 'Content-Length': String(pedaco.length) },
  };
}

async function lerCache(redis, chave) {
  const valor = await redis.get(chave);
  if (typeof valor !== 'string' || !valor) return null;
  const mp3 = Buffer.from(valor, 'base64');
  return mp3.length ? mp3 : null;
}

/**
 * Núcleo testável. deps: { fetchFn, redis, env, agora, dormir }.
 * Retorna { status, corpo (Buffer de áudio ou objeto de erro), headers }.
 */
export async function processar(req, deps = {}) {
  const env = deps.env || process.env;
  const fetchFn = deps.fetchFn || globalThis.fetch;
  const agora = deps.agora ?? Date.now();
  const esperar = deps.dormir || dormir;
  const redis = deps.redis !== undefined ? deps.redis : obterRedis(env);

  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new ErroVoz(405, 'Método não permitido.', { allow: 'GET, HEAD' });

    const p = validarParametros(lerQuery(req));
    if (p.erro) throw new ErroVoz(400, p.erro);

    // Sem Redis não há cache, trava nem teto: não gera (o cliente cai na voz do navegador).
    if (!redis) throw new ErroVoz(503, 'Voz natural indisponível no momento.', { motivo: 'indisponivel' });

    const ipHash = gerarIpHash(extrairIp(req), env);
    const lim = await verificarLimite(redis, 'voz', ipHash, REGRAS, agora);
    if (!lim.ok) throw new ErroVoz(429, 'Muitas requisições de áudio. Tente novamente em instantes.', { retryAfter: lim.retryAfter });

    const sufixo = `${p.slug}:${p.indice}:${p.hash}`;
    const chaveMp3 = `caderno:voz:mp3:${sufixo}`;
    const chaveTrava = `caderno:voz:trava:${sufixo}`;

    // Já gerado antes (a chave inclui o hash do texto): serve sem Gemini e sem contar no teto.
    const emCache = await lerCache(redis, chaveMp3);
    if (emCache) return respostaAudio(req, emCache);

    const post = await carregarPost(p.slug, req, fetchFn);
    const fila = montarFila(post);
    const item = fila[p.indice];
    if (!item) throw new ErroVoz(404, 'Trecho não encontrado.');
    if (hashTexto(item.texto) !== p.hash) throw new ErroVoz(409, 'O texto da notícia mudou. Recarregue a página.');

    if (!env.GEMINI_API_KEY) throw new ErroVoz(503, 'Voz natural indisponível no momento.', { motivo: 'sem_chave' });

    // Teto diário global: confere antes; só incrementa depois de gerar com sucesso.
    const chaveDia = `caderno:voz:dia:${diaUtc(agora)}`;
    const teto = Number(env.CADERNO_VOZ_LIMITE_DIA) || LIMITE_DIA_PADRAO;
    if ((Number(await redis.get(chaveDia)) || 0) >= teto) {
      throw new ErroVoz(503, 'Limite diário de voz natural atingido.', { motivo: 'limite_dia' });
    }

    // Single-flight: só uma requisição gera o mesmo trecho; as demais esperam o resultado.
    const trava = await redis.set(chaveTrava, '1', { nx: true, ex: TTL_TRAVA });
    if (!trava) {
      for (let n = 0; n < ESPERA_TENTATIVAS; n += 1) {
        await esperar(ESPERA_INTERVALO_MS);
        const pronto = await lerCache(redis, chaveMp3);
        if (pronto) return respostaAudio(req, pronto);
      }
      throw new ErroVoz(503, 'O áudio ainda está sendo preparado. Tente novamente.', { motivo: 'ocupado', retryAfter: 2 });
    }

    try {
      // Pode ter sido gerado entre a checagem e a obtenção da trava.
      const aposTrava = await lerCache(redis, chaveMp3);
      if (aposTrava) return respostaAudio(req, aposTrava);

      const pcm = await gerarFala(item.texto, { fetchFn, env, prazo: Date.now() + ORCAMENTO_MS });
      const mp3 = pcmParaMp3(pcm);
      try {
        await redis.set(chaveMp3, mp3.toString('base64'), { ex: TTL_MP3 });
        const total = await redis.incr(chaveDia);
        if (total === 1) await redis.expire(chaveDia, 90000);
      } catch (e) {
        console.warn('[voz] falha ao gravar no Redis:', e?.message);
        reportarErro(e, { origem: 'caderno:voz', nivel: 'warning' });
      }
      return respostaAudio(req, mp3);
    } finally {
      try { await redis.del(chaveTrava); } catch { /* a trava expira sozinha */ }
    }
  } catch (e) {
    if (!(e instanceof ErroVoz)) {
      console.error('[voz] erro:', e?.message);
      reportarErro(e, { origem: 'caderno:voz' });
      return { status: 500, corpo: { erro: 'Erro interno. Tente novamente mais tarde.' }, headers: {} };
    }
    // 'ocupado' é espera normal: outro leitor já está gerando o mesmo trecho.
    // 'indisponivel' é falta do Redis, que redis.js já avisa.
    if (e.status >= 500 && !['ocupado', 'indisponivel'].includes(e.extras.motivo)) {
      const detalhe = e.extras.detalhe ? ` (${e.extras.detalhe})` : '';
      const texto = e.extras.motivo === 'sem_chave' ? 'GEMINI_API_KEY ausente: sem voz natural.' : `${e.message}${detalhe}`;
      reportarErro(texto, { origem: 'caderno:voz', nivel: 'warning' });
    }
    const headers = {};
    if (e.extras.allow) headers.Allow = e.extras.allow;
    if (e.extras.retryAfter) headers['Retry-After'] = String(e.extras.retryAfter);
    const corpo = { erro: e.message };
    if (e.extras.motivo) corpo.motivo = e.extras.motivo;
    return { status: e.status, corpo, headers };
  }
}

export function criarHandlerVoz(deps = {}) {
  return async function handler(req, res) {
    const r = await processar(req, deps);
    if (Buffer.isBuffer(r.corpo)) {
      res.statusCode = r.status;
      for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
      res.end(r.corpo);
      return;
    }
    responder(res, r.status, r.corpo, r.headers);
  };
}

export default criarHandlerVoz();
