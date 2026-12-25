// Biblioteca de mídia (Vercel Blob). Só funciona com BLOB_READ_WRITE_TOKEN.
import { ErroHttp } from '../http.js';
import { lerJson } from './registro.js';
import { reportarErro } from '../monitoramento.js';

const CHAVE = 'cms:midia';
const MAX_ITENS = 500;
export const MAX_BYTES = 4 * 1024 * 1024;
const TIPOS = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);

const ROTA_ARQUIVO = '/api/cms/midia-arquivo';

export const midiaDisponivel = (env) => Boolean(env?.BLOB_READ_WRITE_TOKEN);

/** Detecta o tipo real pelos primeiros bytes (magic bytes). */
export function detectarTipo(buf) {
  if (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 6 && buf.subarray(0, 3).toString('latin1') === 'GIF') return 'image/gif';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf.length >= 12 && buf.subarray(4, 8).toString('latin1') === 'ftyp') {
    const marca = buf.subarray(8, 12).toString('latin1');
    if (marca === 'avif' || marca === 'avis') return 'image/avif';
  }
  return null;
}

/** Nome seguro para o pathname: só [a-z0-9-_.], até 80 caracteres. */
export function higienizarNome(bruto) {
  let s = '';
  try {
    s = decodeURIComponent(String(bruto || ''));
  } catch {
    s = String(bruto || '');
  }
  s = s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80)
    .replace(/^[-.]+|[-.]+$/g, '');
  return s || 'imagem';
}

async function lerBinario(req) {
  const declarado = Number(req.headers?.['content-length']);
  if (Number.isFinite(declarado) && declarado > MAX_BYTES) throw new ErroHttp(413, 'A imagem passa de 4 MB.');
  const b = req.body;
  let buf;
  if (Buffer.isBuffer(b)) buf = b;
  else if (b instanceof Uint8Array) buf = Buffer.from(b);
  else if (typeof req.on === 'function') {
    const partes = [];
    let total = 0;
    for await (const p of req) {
      total += p.length;
      if (total > MAX_BYTES) throw new ErroHttp(413, 'A imagem passa de 4 MB.');
      partes.push(p);
    }
    buf = Buffer.concat(partes);
  } else {
    throw new ErroHttp(400, 'Corpo da requisição inválido.');
  }
  if (buf.length > MAX_BYTES) throw new ErroHttp(413, 'A imagem passa de 4 MB.');
  if (!buf.length) throw new ErroHttp(400, 'Arquivo vazio.');
  return buf;
}

const nomeErro = (e) => e?.constructor?.name || e?.name || '';

function lojaPrivada(e) {
  const m = String(e?.message || '');
  return /private (blob )?store|store is private|only (supports )?private|access.*private/i.test(m) && !/access denied/i.test(m);
}

/** Converte falhas do Vercel Blob em ErroHttp com motivo seguro (nunca expõe o token). */
function traduzirErroBlob(e) {
  if (e instanceof ErroHttp) return e;
  console.error('[midia] falha no Blob:', e?.name, e?.message);
  reportarErro(e, { origem: 'cms:midia' });
  const msg = String(e?.message || '');
  const nome = nomeErro(e);
  if (nome === 'BlobAccessError' || /access denied/i.test(msg)) {
    return new ErroHttp(502, 'O Vercel Blob recusou o acesso: confira o BLOB_READ_WRITE_TOKEN do projeto na Vercel.');
  }
  if (nome === 'BlobStoreNotFoundError' || /store does not exist/i.test(msg)) {
    return new ErroHttp(502, 'O Vercel Blob não encontrou a loja: a loja não existe mais; crie uma e atualize o BLOB_READ_WRITE_TOKEN.');
  }
  if (nome === 'BlobStoreSuspendedError' || /suspended/i.test(msg)) {
    return new ErroHttp(502, 'O Vercel Blob recusou o envio: a loja está suspensa.');
  }
  if (lojaPrivada(e)) {
    return new ErroHttp(502, 'A loja do Vercel Blob está como privada e não pôde ser usada; crie uma loja pública (Storage › Blob › Create, acesso Public) e atualize o BLOB_READ_WRITE_TOKEN.');
  }
  if (nome.startsWith('Blob') || /^Vercel Blob:/.test(msg)) {
    const seguro = msg.replace(/^Vercel Blob:\s*/, '').replace(/vercel_blob_rw_\S+/g, '[token]').slice(0, 200);
    return new ErroHttp(502, `O Vercel Blob recusou o envio: ${seguro}`);
  }
  return e;
}

/** Lê um blob privado da biblioteca para a rota pública. -> { bytes, tipo } ou null. */
export async function lerArquivoMidia(redis, { pathname, env, blob }) {
  if (!midiaDisponivel(env) || typeof pathname !== 'string' || !pathname) return null;
  const itens = (await redis.lrange(CHAVE, 0, MAX_ITENS - 1)) || [];
  const item = itens.map(lerJson).find((i) => i && i.acesso === 'privado' && i.pathname === pathname);
  if (!item) return null;
  const { get } = await blob();
  let r;
  try {
    r = await get(item.pathname, { access: 'private', token: env.BLOB_READ_WRITE_TOKEN });
  } catch (e) {
    throw traduzirErroBlob(e);
  }
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  const bytes = Buffer.from(await new Response(r.stream).arrayBuffer());
  return { bytes, tipo: TIPOS.has(item.tipo) ? item.tipo : 'application/octet-stream' };
}

export async function listarMidia(redis, env) {
  const itens = ((await redis.lrange(CHAVE, 0, MAX_ITENS - 1)) || []).map(lerJson).filter(Boolean);
  return { disponivel: midiaDisponivel(env), itens };
}

/** -> item salvo. Lança ErroHttp em caso de recusa. */
export async function enviarMidia(redis, { req, quem, env, blob }, agora = Date.now()) {
  if (!midiaDisponivel(env)) {
    reportarErro('BLOB_READ_WRITE_TOKEN ausente: o painel não envia imagens.', { origem: 'cms:midia' });
    throw new ErroHttp(503, 'A biblioteca de mídia não está configurada.');
  }
  const tipo = String(req.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!TIPOS.has(tipo)) throw new ErroHttp(415, 'Tipo de imagem não permitido. Use PNG, JPEG, WebP, GIF ou AVIF.');
  const buf = await lerBinario(req);
  if (detectarTipo(buf) !== tipo) throw new ErroHttp(400, 'O conteúdo do arquivo não corresponde ao tipo informado.');

  const nome = higienizarNome(req.headers?.['x-nome-arquivo']);
  const { put } = await blob();
  const caminho = `cms/${agora}-${nome}`;
  let r;
  let privado = false;
  try {
    r = await put(caminho, buf, { access: 'public', contentType: tipo, addRandomSuffix: true });
  } catch (e) {
    if (!lojaPrivada(e)) throw traduzirErroBlob(e);
    privado = true;
    try {
      r = await put(caminho, buf, { access: 'private', contentType: tipo, addRandomSuffix: true });
    } catch (e2) {
      throw traduzirErroBlob(e2);
    }
  }
  const item = {
    url: privado ? `${ROTA_ARQUIVO}?p=${encodeURIComponent(r.pathname)}` : r.url,
    pathname: r.pathname,
    nome,
    tipo,
    tamanho: buf.length,
    enviadoEm: new Date(agora).toISOString(),
    enviadoPor: quem,
    ...(privado ? { acesso: 'privado' } : {}),
  };
  await redis.lpush(CHAVE, JSON.stringify(item));
  await redis.ltrim(CHAVE, 0, MAX_ITENS - 1);
  return item;
}

/** Remove só URLs que estão na biblioteca. -> item removido ou null. */
export async function removerMidia(redis, { url, env, blob }) {
  if (!midiaDisponivel(env)) throw new ErroHttp(503, 'A biblioteca de mídia não está configurada.');
  if (typeof url !== 'string' || !url) throw new ErroHttp(400, 'Informe a URL da imagem.');
  const itens = (await redis.lrange(CHAVE, 0, MAX_ITENS - 1)) || [];
  const item = itens.map(lerJson).find((i) => i && i.url === url);
  if (!item) return null;
  const { del } = await blob();
  try {
    await del(item.acesso === 'privado' ? item.pathname : url);
  } catch (e) {
    throw traduzirErroBlob(e);
  }
  await redis.lrem(CHAVE, 1, JSON.stringify(item));
  return item;
}
