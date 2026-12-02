// Conteúdo do CMS: publicado, rascunho (trava otimista) e revisões.
import { randomBytes } from 'node:crypto';
import { PADRAO } from '../../../src/cms/esquema.js';
import { validarDocumento, mesclarComPadrao, secoesAlteradas } from '../../../src/cms/validar.js';
import { ErroHttp } from '../http.js';
import { lerJson } from './registro.js';

const K_PUBLICADO = 'cms:publicado';
const K_RASCUNHO = 'cms:rascunho';
const K_REVISOES = 'cms:revisoes';
// Contador monotônico da trava otimista: nunca volta a zero (nem ao publicar/descartar),
// então quem está com uma cópia antiga sempre recebe 409 em vez de sobrescrever o trabalho alheio.
const K_VERSAO = 'cms:versao';
const MAX_REVISOES = 200;
const MAX_MENSAGEM = 300;
const RE_ID = /^r_[A-Za-z0-9_-]{12}$/;

const chaveRevisao = (id) => `cms:revisao:${id}`;
const novoId = () => `r_${randomBytes(9).toString('base64url')}`; // 9 bytes -> 12 chars

export function limparMensagem(m) {
  if (m === undefined || m === null) return '';
  if (typeof m !== 'string') throw new ErroHttp(400, 'Mensagem inválida.');
  const s = m.replace(/\s+/g, ' ').trim();
  if (s.length > MAX_MENSAGEM) throw new ErroHttp(400, `A mensagem pode ter no máximo ${MAX_MENSAGEM} caracteres.`);
  return s;
}

function exigirVersao(v) {
  if (!Number.isInteger(v) || v < 0) throw new ErroHttp(400, 'Versão inválida.');
  return v;
}

function erroValidacao(erros) {
  return { status: 422, corpo: { erro: 'O conteúdo tem campos inválidos.', erros } };
}

export const lerPublicado = async (redis) => lerJson(await redis.get(K_PUBLICADO));

/** Versão vigente: a do rascunho, se houver; senão o contador global. */
async function versaoVigente(redis, rasc) {
  if (rasc && Number.isInteger(rasc.versao)) return rasc.versao;
  return Number(await redis.get(K_VERSAO)) || 0;
}

/** Avança o contador global (INCR é atômico no Redis) e garante que passe da versão vigente. */
async function proximaVersao(redis, atual) {
  let n = Number(await redis.incr(K_VERSAO));
  if (!(n > atual)) {
    n = atual + 1;
    await redis.set(K_VERSAO, n);
  }
  return n;
}

const conflito = (atual) => ({ status: 409, corpo: { erro: 'O conteúdo foi alterado por outra pessoa. Recarregue.', versaoAtual: atual } });
export const lerRascunho = async (redis) => lerJson(await redis.get(K_RASCUNHO));

/** Documento que está no ar (ou o padrão do código). */
function baseDe(publicado) {
  return publicado?.documento ? mesclarComPadrao(publicado.documento) : mesclarComPadrao(PADRAO);
}

/** Resposta da rota pública. */
export async function conteudoPublico(redis) {
  const pub = redis ? await lerPublicado(redis) : null;
  return {
    documento: baseDe(pub),
    revisao: pub?.revisao ?? null,
    publicadoEm: pub?.publicadoEm ?? null,
    noAr: Boolean(pub),
  };
}

async function criarRevisao(redis, { documento, autor, mensagem, estado, secoes }, agora) {
  const id = novoId();
  const rev = { id, documento, autor, criadoEm: new Date(agora).toISOString(), mensagem, estado, secoes };
  await redis.set(chaveRevisao(id), JSON.stringify(rev));
  await redis.lpush(K_REVISOES, id);
  // Apara o histórico e apaga as revisões que saíram da lista.
  const excedentes = (await redis.lrange(K_REVISOES, MAX_REVISOES, -1)) || [];
  if (excedentes.length) {
    await redis.ltrim(K_REVISOES, 0, MAX_REVISOES - 1);
    for (const velho of excedentes) await redis.del(chaveRevisao(velho));
  }
  return rev;
}

export async function obterRascunho(redis) {
  const [pub, rasc] = await Promise.all([lerPublicado(redis), lerRascunho(redis)]);
  return {
    documento: rasc?.documento ?? baseDe(pub),
    versao: await versaoVigente(redis, rasc),
    temRascunho: Boolean(rasc),
    atualizadoEm: rasc?.atualizadoEm ?? null,
    atualizadoPor: rasc?.atualizadoPor ?? null,
    publicado: pub ? { revisao: pub.revisao, publicadoEm: pub.publicadoEm, publicadoPor: pub.publicadoPor } : null,
  };
}

/** -> { status, corpo } */
export async function salvarRascunho(redis, quem, { documento, versao, mensagem }, agora = Date.now()) {
  const msg = limparMensagem(mensagem);
  const v = exigirVersao(versao);
  const rasc = await lerRascunho(redis);
  const atual = await versaoVigente(redis, rasc);
  if (v !== atual) return conflito(atual);

  const val = validarDocumento(documento);
  if (!val.ok) return erroValidacao(val.erros);

  const pub = await lerPublicado(redis);
  const rev = await criarRevisao(redis, {
    documento: val.documento,
    autor: quem,
    mensagem: msg,
    estado: 'rascunho',
    secoes: secoesAlteradas(baseDe(pub), val.documento),
  }, agora);
  const atualizadoEm = rev.criadoEm;
  const nova = await proximaVersao(redis, atual);
  await redis.set(K_RASCUNHO, JSON.stringify({ documento: val.documento, versao: nova, atualizadoEm, atualizadoPor: quem }));
  return { status: 200, corpo: { versao: nova, revisao: rev.id, atualizadoEm } };
}

async function publicarDocumento(redis, quem, documento, mensagem, estado, agora, atual = 0) {
  const anterior = await lerPublicado(redis);
  const rev = await criarRevisao(redis, {
    documento,
    autor: quem,
    mensagem,
    estado,
    secoes: secoesAlteradas(baseDe(anterior), documento),
  }, agora);
  await redis.set(K_PUBLICADO, JSON.stringify({ documento, revisao: rev.id, publicadoEm: rev.criadoEm, publicadoPor: quem }));
  await redis.del(K_RASCUNHO);
  await proximaVersao(redis, atual); // invalida cópias abertas em outros navegadores
  return { status: 200, corpo: { revisao: rev.id, publicadoEm: rev.criadoEm }, revisao: rev };
}

/** -> { status, corpo } */
export async function publicar(redis, quem, { versao, mensagem, documento }, agora = Date.now()) {
  const msg = limparMensagem(mensagem);
  const rasc = await lerRascunho(redis);
  const atual = await versaoVigente(redis, rasc);
  // A versão é obrigatória: sem ela, uma cópia antiga poderia desfazer a publicação de outra pessoa.
  if (versao === undefined || versao === null) throw new ErroHttp(400, 'Informe a versão do rascunho.');
  if (exigirVersao(versao) !== atual) return conflito(atual);

  let doc;
  if (documento !== undefined && documento !== null) {
    const val = validarDocumento(documento);
    if (!val.ok) return erroValidacao(val.erros);
    doc = val.documento;
  } else {
    if (!rasc) throw new ErroHttp(400, 'Não há rascunho para publicar.');
    // Revalida: o esquema pode ter evoluído desde que o rascunho foi salvo.
    const val = validarDocumento(rasc.documento);
    if (!val.ok) return erroValidacao(val.erros);
    doc = val.documento;
  }
  return publicarDocumento(redis, quem, doc, msg, 'publicada', agora, atual);
}

export async function descartar(redis, { versao }) {
  const rasc = await lerRascunho(redis);
  const atual = await versaoVigente(redis, rasc);
  if (exigirVersao(versao) !== atual) return conflito(atual);
  await redis.del(K_RASCUNHO);
  await proximaVersao(redis, atual);
  return { status: 200, corpo: { ok: true } };
}

export async function listarRevisoes(redis, limite) {
  const n = Math.min(MAX_REVISOES, Math.max(1, Number.parseInt(limite, 10) || 50));
  const [ids, pub] = await Promise.all([redis.lrange(K_REVISOES, 0, n - 1), lerPublicado(redis)]);
  const revs = await Promise.all((ids || []).map(async (id) => lerJson(await redis.get(chaveRevisao(id)))));
  return {
    revisoes: revs.filter(Boolean).map(({ id, autor, criadoEm, mensagem, estado, secoes }) => ({ id, autor, criadoEm, mensagem, estado, secoes })),
    publicada: pub?.revisao ?? null,
  };
}

export async function obterRevisao(redis, id) {
  if (typeof id !== 'string' || !RE_ID.test(id)) return null;
  return lerJson(await redis.get(chaveRevisao(id)));
}

/** -> { status, corpo, ...} */
export async function reverter(redis, quem, { id, publicar: publicarJa, mensagem }, agora = Date.now()) {
  const msg = limparMensagem(mensagem);
  const rev = await obterRevisao(redis, id);
  if (!rev) return { status: 404, corpo: { erro: 'Revisão não encontrada.' } };
  const val = validarDocumento(rev.documento);
  if (!val.ok) return erroValidacao(val.erros);

  const rasc = await lerRascunho(redis);
  const atual = await versaoVigente(redis, rasc);
  if (publicarJa === true) {
    return { ...(await publicarDocumento(redis, quem, val.documento, msg || `Revertido para ${id}`, 'revertida', agora, atual)), publicou: true };
  }

  const pub = await lerPublicado(redis);
  const nova = await criarRevisao(redis, {
    documento: val.documento,
    autor: quem,
    mensagem: msg || `Revertido para ${id}`,
    estado: 'rascunho',
    secoes: secoesAlteradas(baseDe(pub), val.documento),
  }, agora);
  const versao = await proximaVersao(redis, atual);
  await redis.set(K_RASCUNHO, JSON.stringify({ documento: val.documento, versao, atualizadoEm: nova.criadoEm, atualizadoPor: quem }));
  return { status: 200, corpo: { versao }, publicou: false };
}
