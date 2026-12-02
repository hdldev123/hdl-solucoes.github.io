// Usuários do CMS: hash `cms:usuarios` (chave = e-mail em minúsculas).
import { PAPEIS, permissoesDoPapel } from '../../../src/cms/permissoes.js';
import { ErroHttp } from '../http.js';
import { gerarHashSenha, conferirSenha, HASH_FALSO } from './senha.js';
import { destruirSessoesDe } from './sessao.js';
import { lerJson } from './registro.js';

const CHAVE = 'cms:usuarios';
const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;
const RE_EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export function normalizarEmail(valor) {
  if (typeof valor !== 'string') return null;
  const e = valor.trim().toLowerCase();
  return e.length <= 254 && RE_EMAIL.test(e) ? e : null;
}

export function validarNome(valor) {
  if (typeof valor !== 'string') return null;
  const n = valor.replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim();
  return n.length >= 1 && n.length <= 80 ? n : null;
}

export function validarSenha(valor) {
  return typeof valor === 'string' && valor.length >= 10 && valor.length <= 200;
}

export const MSG_SENHA = 'A senha deve ter entre 10 e 200 caracteres.';

/** Visão segura do usuário (nunca inclui senhaHash nem falhas). */
export function visaoPublica(u) {
  return {
    email: u.email,
    nome: u.nome,
    papel: u.papel,
    ativo: u.ativo !== false,
    criadoEm: u.criadoEm,
    ultimoAcesso: u.ultimoAcesso ?? null,
    doisFatores: Boolean(u.totpSegredo),
  };
}

/** Visão para a sessão: inclui as permissões do papel. */
export function visaoSessao(u) {
  return { email: u.email, nome: u.nome, papel: u.papel, permissoes: permissoesDoPapel(u.papel) };
}

export async function obterUsuario(redis, email) {
  if (!email) return null;
  return lerJson(await redis.hget(CHAVE, email));
}

export async function listarUsuariosBrutos(redis) {
  const todos = (await redis.hgetall(CHAVE)) || {};
  return Object.values(todos).map(lerJson).filter(Boolean);
}

export async function existeAlgumUsuario(redis) {
  return (await redis.hlen(CHAVE)) > 0;
}

export async function gravar(redis, u) {
  await redis.hset(CHAVE, { [u.email]: JSON.stringify(u) });
}

export async function criarUsuario(redis, { email, nome, papel, senha }, agora = Date.now()) {
  const e = normalizarEmail(email);
  if (!e) throw new ErroHttp(400, 'E-mail inválido.');
  const n = validarNome(nome);
  if (!n) throw new ErroHttp(400, 'Informe o nome (até 80 caracteres).');
  if (!Object.hasOwn(PAPEIS, papel)) throw new ErroHttp(400, 'Papel inválido.');
  if (!validarSenha(senha)) throw new ErroHttp(400, MSG_SENHA);
  if (await obterUsuario(redis, e)) throw new ErroHttp(409, 'Já existe uma pessoa com este e-mail.');
  const u = {
    email: e,
    nome: n,
    papel,
    senhaHash: await gerarHashSenha(senha),
    ativo: true,
    criadoEm: new Date(agora).toISOString(),
    ultimoAcesso: null,
    falhas: 0,
    bloqueadoAte: null,
  };
  await gravar(redis, u);
  return u;
}

async function adminsAtivos(redis) {
  return (await listarUsuariosBrutos(redis)).filter((u) => u.papel === 'administrador' && u.ativo !== false);
}

// Impede ficar sem nenhum administrador ativo.
async function garantirOutroAdmin(redis, email) {
  const admins = await adminsAtivos(redis);
  if (!admins.some((a) => a.email !== email)) {
    throw new ErroHttp(400, 'É preciso manter ao menos um administrador ativo.');
  }
}

/**
 * Ações administrativas: atualizar | senha | desativar | ativar.
 * `quem` é o e-mail de quem executa (para impedir desativar a si mesmo).
 */
export async function alterarUsuario(redis, { acao, email, nome, papel, senha }, quem) {
  const e = normalizarEmail(email);
  const u = e ? await obterUsuario(redis, e) : null;
  if (!u) throw new ErroHttp(404, 'Pessoa não encontrada.');

  if (acao === 'atualizar') {
    if (nome !== undefined) {
      const n = validarNome(nome);
      if (!n) throw new ErroHttp(400, 'Informe o nome (até 80 caracteres).');
      u.nome = n;
    }
    if (papel !== undefined) {
      if (!Object.hasOwn(PAPEIS, papel)) throw new ErroHttp(400, 'Papel inválido.');
      if (u.papel === 'administrador' && papel !== 'administrador' && u.ativo !== false) {
        await garantirOutroAdmin(redis, u.email);
      }
      u.papel = papel;
    }
  } else if (acao === 'senha') {
    if (!validarSenha(senha)) throw new ErroHttp(400, MSG_SENHA);
    u.senhaHash = await gerarHashSenha(senha);
    u.falhas = 0;
    u.bloqueadoAte = null;
    await gravar(redis, u);
    await destruirSessoesDe(redis, u.email);
    return u;
  } else if (acao === 'desativar') {
    if (u.email === quem) throw new ErroHttp(400, 'Você não pode desativar a própria conta.');
    if (u.papel === 'administrador' && u.ativo !== false) await garantirOutroAdmin(redis, u.email);
    u.ativo = false;
    await gravar(redis, u);
    await destruirSessoesDe(redis, u.email);
    return u;
  } else if (acao === 'zerar-2fa') {
    // A pessoa recadastra o app autenticador no próximo login.
    delete u.totpSegredo;
    delete u.totpUltimoPasso;
    await gravar(redis, u);
    await destruirSessoesDe(redis, u.email);
    return u;
  } else if (acao === 'ativar') {
    u.ativo = true;
    u.falhas = 0;
    u.bloqueadoAte = null;
  } else {
    throw new ErroHttp(400, 'Ação inválida.');
  }
  await gravar(redis, u);
  return u;
}

/**
 * Confere e-mail e senha com bloqueio por tentativas.
 * Sempre roda um scrypt (mesmo sem usuário) para não revelar a existência da conta pelo tempo.
 * -> { usuario } | { falhou: true }
 */
export async function autenticar(redis, emailBruto, senha, agora = Date.now()) {
  const e = normalizarEmail(emailBruto);
  const u = e ? await obterUsuario(redis, e) : null;
  const senhaOk = await conferirSenha(typeof senha === 'string' ? senha : '', u?.senhaHash || HASH_FALSO);
  if (!u) return { falhou: true };

  const bloqueado = u.bloqueadoAte && Date.parse(u.bloqueadoAte) > agora;
  if (bloqueado) return { falhou: true, bloqueado: true };

  if (!senhaOk || u.ativo === false) {
    if (senhaOk) return { falhou: true }; // conta desativada: não conta como tentativa
    u.falhas = (u.falhas || 0) + 1;
    if (u.falhas >= MAX_FALHAS) {
      u.falhas = 0;
      u.bloqueadoAte = new Date(agora + BLOQUEIO_MS).toISOString();
    }
    await gravar(redis, u);
    return { falhou: true };
  }

  u.falhas = 0;
  u.bloqueadoAte = null;
  await gravar(redis, u);
  return { usuario: u };
}

export async function marcarAcesso(redis, u, agora = Date.now()) {
  u.ultimoAcesso = new Date(agora).toISOString();
  await gravar(redis, u);
}

/** Troca a própria senha (exige a atual). Devolve o usuário atualizado. */
export async function trocarPropriaSenha(redis, email, senhaAtual, novaSenha) {
  if (!validarSenha(novaSenha)) throw new ErroHttp(400, MSG_SENHA);
  const u = await obterUsuario(redis, email);
  if (!u || !(await conferirSenha(typeof senhaAtual === 'string' ? senhaAtual : '', u.senhaHash))) {
    throw new ErroHttp(400, 'A senha atual não confere.');
  }
  u.senhaHash = await gerarHashSenha(novaSenha);
  await gravar(redis, u);
  return u;
}
