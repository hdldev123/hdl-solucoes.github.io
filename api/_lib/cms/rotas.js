// Tabela de rotas do CMS e o handler único (api/cms/[rota].js).
// Spec: docs/cms.md. Regras comuns: método, Redis, Origin, Content-Type, rate limit,
// sessão, permissão, cabeçalhos de cache e erro 500 genérico.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { pode, PAPEIS } from '../../../src/cms/permissoes.js';
import { ErroHttp, responder, extrairIp, gerarIpHash, lerCorpo } from '../http.js';
import { obterRedis } from '../redis.js';
import { verificarLimite } from '../limite.js';
import { registrar, listarRegistro } from './registro.js';
import { cookieSessao, cookieApagar, criarSessao, lerSessao, destruirSessao, destruirSessoesDe } from './sessao.js';
import {
  autenticar, criarUsuario, alterarUsuario, existeAlgumUsuario, listarUsuariosBrutos, marcarAcesso,
  trocarPropriaSenha, visaoPublica, visaoSessao, obterUsuario, normalizarEmail, gravar,
} from './usuarios.js';
import {
  conteudoPublico, obterRascunho, salvarRascunho, publicar, descartar, listarRevisoes, obterRevisao, reverter,
} from './conteudo.js';
import { listarMidia, enviarMidia, removerMidia, lerArquivoMidia, midiaDisponivel } from './midia.js';
import { gerarSegredo, conferirTotp, uriOtpauth } from './totp.js';
import {
  chaveConfigurada, portaValida, lerCookieDoCabecalho, COOKIE_PORTA, emailPermitido,
  chaveConfere, gerarPorta, cookiePorta,
} from './porta.js';
import { lerJson } from './registro.js';
import { salvarConfig } from '../caderno/agenda.js';
import { montarPainelAgenda } from './agendamentos.js';
import { procDatasGet, procDatasPost, procDatasPrevia } from './datas.js';
import { procRadarGet, procRadarKit, procRadarKitGet } from './radar.js';
import { reportarErro } from '../monitoramento.js';

const LIMITE_JSON = 256 * 1024;
const REGRAS_ENTRAR = [{ janela: 900, max: 10 }];
const REGRAS_GERAL = [{ janela: 60, max: 300 }];
const MSG_LOGIN = 'E-mail ou senha inválidos.';
const MSG_NAO_AUTORIZADO = 'Este e-mail não está na lista de acesso autorizado (CMS_EMAILS_PERMITIDOS).';
const TTL_DESAFIO = 5 * 60;
const MAX_TENTATIVAS_TOTP = 5;
// Limite por conta (não só por IP): impede força bruta distribuída do código de 6 dígitos.
const MAX_FALHAS_TOTP_CONTA = 10;
const JANELA_FALHAS_TOTP = 24 * 60 * 60;
const chaveFalhasTotp = (email) => `cms:totp-falhas:${email}`;
const blobPadrao = () => import('@vercel/blob');

// Cache da rota pública em duas camadas:
// - navegador: sempre revalida (sem stale-while-revalidate, senão quem acabou de publicar vê a
//   versão antiga até um segundo carregamento);
// - CDN da Vercel (Vercel-CDN-Cache-Control, não chega ao navegador): cache curto + resposta de
//   reserva enquanto revalida, para o site seguir rápido e no ar mesmo se o Redis oscilar.
function cabecalhosPublico(segundosCdn) {
  return {
    'Cache-Control': 'public, max-age=0, must-revalidate',
    'Vercel-CDN-Cache-Control': `max-age=${segundosCdn}, stale-while-revalidate=86400`,
  };
}

const hash = (s) => createHash('sha256').update(String(s)).digest();
function iguais(a, b) {
  return timingSafeEqual(hash(a), hash(b));
}

const ok = (corpo, extras) => ({ status: 200, corpo, extras });

// ---- Processadores. Contexto: { redis, req, corpo, query, usuario, sessaoHash, ipHash, agora, env, blob } ----

async function procPublico({ redis }) {
  let c;
  try {
    c = await conteudoPublico(redis);
  } catch (e) {
    reportarErro(e, { origem: 'cms:publico' });
    // Redis com problema: 503 sem cache. O CDN segue servindo a última resposta boa
    // (stale-while-revalidate) e o navegador mantém o conteúdo que já tem em cache.
    return { status: 503, corpo: { erro: 'Conteúdo indisponível no momento.' }, extras: { 'Cache-Control': 'no-store' } };
  }
  const { noAr, ...corpo } = c;
  return {
    status: 200,
    corpo,
    extras: cabecalhosPublico(noAr ? 30 : 10),
  };
}

async function procSessao({ redis, usuario, env }) {
  if (!usuario) {
    return { status: 401, corpo: { erro: 'Não autenticado.', configurado: await existeAlgumUsuario(redis) } };
  }
  return ok({ usuario: visaoSessao(usuario), midia: midiaDisponivel(env) });
}

async function iniciarSessao(ctx, usuario) {
  const token = await criarSessao(ctx.redis, usuario.email, ctx.agora);
  return { 'Set-Cookie': cookieSessao(token) };
}

async function procInstalar(ctx) {
  const { redis, corpo, env, ipHash, agora } = ctx;
  const esperado = env.CMS_SETUP_TOKEN;
  if (!esperado) throw new ErroHttp(403, 'Instalação indisponível.');
  if (await existeAlgumUsuario(redis)) throw new ErroHttp(403, 'O CMS já foi instalado.');
  if (typeof corpo.token !== 'string' || !iguais(corpo.token, esperado)) throw new ErroHttp(403, 'Token de instalação inválido.');
  if (!emailPermitido(normalizarEmail(corpo.email), env)) throw new ErroHttp(403, MSG_NAO_AUTORIZADO);
  const u = await criarUsuario(redis, { email: corpo.email, nome: corpo.nome, papel: 'administrador', senha: corpo.senha }, agora);
  await registrar(redis, { quem: u.email, acao: 'instalar', detalhe: 'Primeiro administrador criado', ipHash }, agora);
  // Ainda sem sessão: o acesso só é liberado depois de cadastrar o app autenticador.
  return { status: 201, corpo: await criarDesafio(redis, u) };
}

// ---- Verificação em duas etapas (TOTP): desafio de 5 min entre a senha e o código ----

const chaveDesafio = (token) => `cms:desafio:${createHash('sha256').update(token).digest('hex')}`;

/** Cria o desafio da 2ª etapa. Sem TOTP cadastrado, gera um segredo pendente para cadastrar. */
async function criarDesafio(redis, u) {
  const desafio = randomBytes(32).toString('base64url');
  const pendente = u.totpSegredo ? null : gerarSegredo();
  await redis.set(chaveDesafio(desafio), JSON.stringify({ email: u.email, pendente, tentativas: 0 }), { ex: TTL_DESAFIO });
  if (!pendente) return { etapa: 'totp', desafio };
  return { etapa: 'cadastrar-totp', desafio, segredo: pendente, otpauth: uriOtpauth(u.email, pendente) };
}

async function procEntrarTotp(ctx) {
  const { redis, corpo, ipHash, agora, env } = ctx;
  const token = typeof corpo.desafio === 'string' && corpo.desafio.length <= 100 ? corpo.desafio : '';
  const chave = token ? chaveDesafio(token) : null;
  const d = chave ? lerJson(await redis.get(chave)) : null;
  const expirado = { status: 410, corpo: { erro: 'A verificação expirou. Entre novamente com e-mail e senha.' } };
  if (!d?.email) return expirado;

  // INCR atômico: requisições paralelas não passam do limite do desafio.
  const tentativas = Number(await redis.incr(`${chave}:tentativas`));
  if (tentativas === 1) await redis.expire(`${chave}:tentativas`, TTL_DESAFIO);
  if (tentativas > MAX_TENTATIVAS_TOTP) {
    await redis.del(chave);
    return expirado;
  }
  const falhasConta = Number(await redis.get(chaveFalhasTotp(d.email))) || 0;
  if (falhasConta >= MAX_FALHAS_TOTP_CONTA) {
    await redis.del(chave);
    return { status: 429, corpo: { erro: 'Muitos códigos inválidos nesta conta. Tente novamente amanhã ou peça a um administrador para redefinir as 2 etapas.' } };
  }

  const u = await obterUsuario(redis, d.email);
  if (!u || u.ativo === false || !emailPermitido(u.email, env)) {
    await redis.del(chave);
    return expirado;
  }
  const segredo = d.pendente || u.totpSegredo;
  const passo = segredo ? conferirTotp(segredo, corpo.codigo, agora, u.totpUltimoPasso ?? -1) : null;
  if (passo === null) {
    const n = Number(await redis.incr(chaveFalhasTotp(u.email)));
    if (n === 1) await redis.expire(chaveFalhasTotp(u.email), JANELA_FALHAS_TOTP);
    await registrar(redis, { quem: '', acao: 'entrar-falha', detalhe: `código 2 etapas: ${u.email}`, ipHash }, agora);
    return { status: 401, corpo: { erro: 'Código inválido. Confira o app autenticador e tente de novo.' } };
  }

  await redis.del(chave);
  await redis.del(chaveFalhasTotp(u.email));
  if (d.pendente) u.totpSegredo = d.pendente;
  u.totpUltimoPasso = passo;
  await gravar(redis, u);
  await marcarAcesso(redis, u, agora);
  if (d.pendente) await registrar(redis, { quem: u.email, acao: '2fa-cadastrar', ipHash }, agora);
  await registrar(redis, { quem: u.email, acao: 'entrar', ipHash }, agora);
  return { status: 200, corpo: { usuario: visaoSessao(u) }, extras: await iniciarSessao(ctx, u) };
}

async function procEntrar(ctx) {
  const { redis, corpo, ipHash, agora, env } = ctx;
  const r = await autenticar(redis, corpo.email, corpo.senha, agora);
  // Fora da lista de sócios: mesma resposta genérica (não revela que a conta existe).
  if (r.falhou || !emailPermitido(r.usuario.email, env)) {
    const tentado = typeof corpo.email === 'string' ? corpo.email.trim().toLowerCase().slice(0, 120) : '';
    await registrar(redis, { quem: '', acao: 'entrar-falha', detalhe: tentado, ipHash }, agora);
    return { status: 401, corpo: { erro: MSG_LOGIN } };
  }
  // Senha certa ainda não dá sessão: falta a 2ª etapa (entrar-totp).
  return { status: 200, corpo: await criarDesafio(redis, r.usuario) };
}

async function procSair({ redis, usuario, sessaoHash, ipHash, agora }) {
  await destruirSessao(redis, sessaoHash, usuario.email);
  await registrar(redis, { quem: usuario.email, acao: 'sair', ipHash }, agora);
  return ok({ ok: true }, { 'Set-Cookie': cookieApagar() });
}

async function procSenha({ redis, corpo, usuario, sessaoHash, ipHash, agora }) {
  await trocarPropriaSenha(redis, usuario.email, corpo.senhaAtual, corpo.novaSenha);
  await destruirSessoesDe(redis, usuario.email, { exceto: sessaoHash });
  await registrar(redis, { quem: usuario.email, acao: 'senha', ipHash }, agora);
  return ok({ ok: true });
}

async function procRascunhoGet({ redis }) {
  return ok(await obterRascunho(redis));
}

async function procRascunhoPost({ redis, corpo, usuario, ipHash, agora }) {
  const r = await salvarRascunho(redis, usuario.email, corpo, agora);
  if (r.status === 200) {
    const detalhe = corpo.mensagem ? String(corpo.mensagem).slice(0, 120) : `versão ${r.corpo.versao}`;
    await registrar(redis, { quem: usuario.email, acao: 'rascunho', detalhe, ipHash }, agora);
  }
  return r;
}

async function procPublicar({ redis, corpo, usuario, ipHash, agora }) {
  const r = await publicar(redis, usuario.email, corpo, agora);
  if (r.status === 200) {
    await registrar(redis, { quem: usuario.email, acao: 'publicar', detalhe: r.corpo.revisao, ipHash }, agora);
  }
  return { status: r.status, corpo: r.corpo };
}

async function procDescartar({ redis, corpo, usuario, ipHash, agora }) {
  const r = await descartar(redis, corpo);
  if (r.status === 200) await registrar(redis, { quem: usuario.email, acao: 'descartar', ipHash }, agora);
  return r;
}

async function procRevisoes({ redis, query }) {
  return ok(await listarRevisoes(redis, query.limite));
}

async function procRevisao({ redis, query }) {
  const revisao = await obterRevisao(redis, query.id);
  if (!revisao) return { status: 404, corpo: { erro: 'Revisão não encontrada.' } };
  return ok({ revisao });
}

async function procReverter({ redis, corpo, usuario, ipHash, agora }) {
  const r = await reverter(redis, usuario.email, corpo, agora);
  if (r.status === 200) {
    await registrar(redis, { quem: usuario.email, acao: 'reverter', detalhe: `${corpo.id}${r.publicou ? ' (publicado)' : ''}`, ipHash }, agora);
  }
  return { status: r.status, corpo: r.corpo };
}

async function procUsuariosGet({ redis }) {
  const todos = await listarUsuariosBrutos(redis);
  const usuarios = todos.map(visaoPublica).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  const papeis = Object.fromEntries(Object.entries(PAPEIS).map(([k, v]) => [k, { rotulo: v.rotulo, descricao: v.descricao, permissoes: v.permissoes }]));
  return ok({ usuarios, papeis });
}

const ACOES_USUARIO = {
  criar: 'usuario-criar', atualizar: 'usuario-atualizar', senha: 'usuario-senha',
  desativar: 'usuario-desativar', ativar: 'usuario-ativar', 'zerar-2fa': 'usuario-zerar-2fa',
};

async function procUsuariosPost({ redis, corpo, usuario, ipHash, agora, env }) {
  const log = Object.hasOwn(ACOES_USUARIO, corpo.acao) ? ACOES_USUARIO[corpo.acao] : null;
  if (!log) throw new ErroHttp(400, 'Ação inválida.');
  if (corpo.acao === 'criar' && !emailPermitido(normalizarEmail(corpo.email), env)) {
    throw new ErroHttp(400, MSG_NAO_AUTORIZADO);
  }
  const u = corpo.acao === 'criar'
    ? await criarUsuario(redis, corpo, agora)
    : await alterarUsuario(redis, corpo, usuario.email);
  await registrar(redis, { quem: usuario.email, acao: log, detalhe: u.email, ipHash }, agora);
  return ok({ usuario: visaoPublica(u) });
}

async function procRegistro({ redis, query }) {
  return ok({ itens: await listarRegistro(redis, query.limite) });
}

async function procMidiaGet({ redis, env }) {
  return ok(await listarMidia(redis, env));
}

async function procMidiaPost({ redis, req, usuario, ipHash, agora, env, blob }) {
  const item = await enviarMidia(redis, { req, quem: usuario.email, env, blob }, agora);
  await registrar(redis, { quem: usuario.email, acao: 'midia-enviar', detalhe: item.pathname, ipHash }, agora);
  return { status: 201, corpo: { item } };
}

async function procMidiaArquivo({ redis, env, blob, query }) {
  const arq = await lerArquivoMidia(redis, { pathname: query?.p, env, blob });
  if (!arq) return { status: 404, corpo: { erro: 'Arquivo não encontrado.' }, extras: { 'Cache-Control': 'public, max-age=60' } };
  return { status: 200, bytes: arq.bytes, tipo: arq.tipo };
}

async function procMidiaRemover({ redis, corpo, usuario, ipHash, agora, env, blob }) {
  const item = await removerMidia(redis, { url: corpo.url, env, blob });
  if (!item) return { status: 404, corpo: { erro: 'Imagem não encontrada na biblioteca.' } };
  await registrar(redis, { quem: usuario.email, acao: 'midia-remover', detalhe: item.pathname, ipHash }, agora);
  return ok({ ok: true });
}

async function procAgendaGet({ redis, env, agora, fetch }) {
  return ok(await montarPainelAgenda({ redis, env, agora, fetch }));
}

const hh = (h) => `${String(h).padStart(2, '0')}h`;
const rotuloIntervalo = (n) => String(n).replace('.', ',');

function resumoAgenda({ coleta: c, instagram: i }) {
  const coleta = c.ativa
    ? `Coleta ${hh(c.horaInicio)}–${hh(c.horaFim)} a cada ${rotuloIntervalo(c.intervaloHoras)}h, até ${c.maxPorRodada}/rodada`
    : 'Coleta desligada';
  const insta = i.ativo
    ? `Instagram ligado ${hh(i.horaInicio)}–${hh(i.horaFim)}, stories ${i.stories === false ? 'desligados' : 'ligados'}`
    : 'Instagram desligado';
  return `${coleta}; ${insta}`;
}

async function procAgendaPost({ redis, corpo, usuario, ipHash, agora }) {
  let config;
  try {
    config = await salvarConfig(redis, corpo.config, { quem: usuario.email, agora });
  } catch (e) {
    if (Array.isArray(e?.erros)) return { status: 422, corpo: { erro: 'A configuração tem campos inválidos.', erros: e.erros } };
    throw e;
  }
  await registrar(redis, { quem: usuario.email, acao: 'agenda-salvar', detalhe: resumoAgenda(config), ipHash }, agora);
  return ok({ config });
}

/**
 * Tabela de rotas.
 * - permissao: string (exige sessão + permissão) | 'logado' (só sessão) | null (sem sessão obrigatória)
 * - publica: rota aberta (CDN), sem rate limit/no-store
 * - sessaoOpcional: lê a sessão se houver, sem exigir
 * - login: usa o limite estrito de tentativas
 * - binario: corpo não é JSON (upload)
 */
export const ROTAS = {
  publico: { metodo: 'GET', permissao: null, publica: true, processar: procPublico },
  sessao: { metodo: 'GET', permissao: null, sessaoOpcional: true, processar: procSessao },
  instalar: { metodo: 'POST', permissao: null, login: true, processar: procInstalar },
  entrar: { metodo: 'POST', permissao: null, login: true, processar: procEntrar },
  'entrar-totp': { metodo: 'POST', permissao: null, login: true, processar: procEntrarTotp },
  sair: { metodo: 'POST', permissao: 'logado', processar: procSair },
  senha: { metodo: 'POST', permissao: 'logado', processar: procSenha },
  rascunho: [
    { metodo: 'GET', permissao: 'conteudo.editar', processar: procRascunhoGet },
    { metodo: 'POST', permissao: 'conteudo.editar', processar: procRascunhoPost },
  ],
  publicar: { metodo: 'POST', permissao: 'conteudo.publicar', processar: procPublicar },
  descartar: { metodo: 'POST', permissao: 'conteudo.editar', processar: procDescartar },
  revisoes: { metodo: 'GET', permissao: 'revisoes.ver', processar: procRevisoes },
  revisao: { metodo: 'GET', permissao: 'revisoes.ver', processar: procRevisao },
  reverter: { metodo: 'POST', permissao: 'conteudo.reverter', processar: procReverter },
  usuarios: [
    { metodo: 'GET', permissao: 'usuarios.gerenciar', processar: procUsuariosGet },
    { metodo: 'POST', permissao: 'usuarios.gerenciar', processar: procUsuariosPost },
  ],
  registro: { metodo: 'GET', permissao: 'registro.ver', processar: procRegistro },
  midia: [
    { metodo: 'GET', permissao: 'conteudo.editar', processar: procMidiaGet },
    { metodo: 'POST', permissao: 'midia.enviar', binario: true, processar: procMidiaPost },
  ],
  'midia-arquivo': { metodo: 'GET', permissao: null, publica: true, processar: procMidiaArquivo },
  'midia-remover': { metodo: 'POST', permissao: 'midia.remover', processar: procMidiaRemover },
  agenda: [
    { metodo: 'GET', permissao: 'logado', processar: procAgendaGet },
    { metodo: 'POST', permissao: 'agenda.editar', processar: procAgendaPost },
  ],
  datas: [
    { metodo: 'GET', permissao: 'logado', processar: procDatasGet },
    { metodo: 'POST', permissao: 'agenda.editar', processar: procDatasPost },
  ],
  'datas-previa': { metodo: 'POST', permissao: 'agenda.editar', processar: procDatasPrevia },
  radar: { metodo: 'GET', permissao: 'logado', processar: procRadarGet },
  'radar-kit': [
    { metodo: 'GET', permissao: 'logado', processar: procRadarKitGet },
    { metodo: 'POST', permissao: 'agenda.editar', processar: procRadarKit },
  ],
};

const dos = (v) => (Array.isArray(v) ? v : [v]);

// A rota vem SÓ do caminho (/api/cms/{rota}), nunca de ?rota=…: assim /api/cms/publico?rota=entrar
// não troca de rota nem escapa da checagem da porta.
function nomeDaRota(req) {
  try {
    const caminho = new URL(req.url || '/', 'http://x').pathname;
    // /admin?acesso=… é reescrito para cá pelo vercel.json (a Vercel mantém o caminho original).
    if (caminho === '/admin' || caminho.startsWith('/admin/')) return 'porta';
    const m = /^\/api\/cms\/([a-z-]+)$/.exec(caminho);
    if (m) return m[1];
  } catch { /* cai no 404 */ }
  return '';
}

function lerQuery(req) {
  const q = {};
  try {
    for (const [k, v] of new URL(req.url || '/', 'http://x').searchParams) q[k] = v;
  } catch { /* sem query */ }
  if (req.query && typeof req.query === 'object') {
    for (const [k, v] of Object.entries(req.query)) if (k !== 'rota') q[k] = Array.isArray(v) ? v[0] : v;
  }
  return q;
}

function origemValida(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === String(req.headers?.host || '');
  } catch {
    return false;
  }
}

/**
 * deps (testes): { redis, agora, env, blob } onde blob = async () => ({ put, del }).
 * `agora` pode ser número ou função.
 */
export function criarHandlerCms(deps = {}) {
  return async function handlerCms(req, res) {
    const sem = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
    try {
      const nome = nomeDaRota(req);
      const rota = Object.hasOwn(ROTAS, nome) ? ROTAS[nome] : null;
      if (!rota && nome !== 'porta') return responder(res, 404, { erro: 'Rota não encontrada.' }, sem);

      // Porta: o link secreto /admin/?acesso=<CMS_CHAVE_ACESSO> grava o cookie assinado e volta
      // para /admin/. Chave errada recebe o mesmo 303, sem cookie, e cai no 404 nativo da Vercel
      // (o vercel.json só serve /admin com o cookie presente). Não depende do Redis.
      if (nome === 'porta') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return responder(res, 404, { erro: 'Rota não encontrada.' }, sem);
        const env = deps.env || process.env;
        const agora = typeof deps.agora === 'function' ? deps.agora() : (deps.agora ?? Date.now());
        const chave = chaveConfigurada(env);
        res.statusCode = 303;
        res.setHeader('Location', '/admin/');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('X-Robots-Tag', 'noindex');
        if (chave && (await chaveConfere(lerQuery(req).acesso, chave))) {
          res.setHeader('Set-Cookie', cookiePorta(await gerarPorta(chave, agora)));
        }
        return res.end();
      }

      const variantes = dos(rota);
      const cfg = variantes.find((v) => v.metodo === req.method);
      if (!cfg) {
        const permitidos = variantes.map((v) => v.metodo).join(', ');
        return responder(res, 405, { erro: 'Método não permitido.' }, { ...sem, Allow: permitidos });
      }

      const env = deps.env || process.env;
      const redis = deps.redis !== undefined ? deps.redis : obterRedis(env);
      if (!redis) {
        if (cfg.publica) {
          return responder(res, 200, (await procPublico({ redis: null })).corpo, cabecalhosPublico(10));
        }
        return responder(res, 503, { erro: 'CMS indisponível no momento.' }, sem);
      }

      const agora = typeof deps.agora === 'function' ? deps.agora() : (deps.agora ?? Date.now());
      const blob = deps.blob ? async () => deps.blob : blobPadrao;

      if (cfg.publica) {
        const r = await cfg.processar({ redis, env, agora, blob, query: lerQuery(req) });
        if (r.bytes) {
          res.statusCode = 200;
          res.setHeader('Content-Type', r.tipo);
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          return res.end(r.bytes);
        }
        return responder(res, r.status, r.corpo, r.extras);
      }

      // Porta: sem o cookie assinado, toda rota (menos publico/porta) responde como inexistente.
      // Em produção/preview sem a chave configurada, o CMS fica fechado (falha fechada).
      const chavePorta = chaveConfigurada(env);
      const naVercel = env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';
      if (!chavePorta && naVercel) return responder(res, 404, { erro: 'Rota não encontrada.' }, sem);
      if (chavePorta && !(await portaValida(lerCookieDoCabecalho(req.headers?.cookie, COOKIE_PORTA), chavePorta, agora))) {
        return responder(res, 404, { erro: 'Rota não encontrada.' }, sem);
      }

      if (req.method === 'POST') {
        if (!origemValida(req)) return responder(res, 403, { erro: 'Origem não permitida.' }, sem);
        const tipo = String(req.headers?.['content-type'] || '').toLowerCase();
        if (cfg.binario) {
          if (!tipo.startsWith('image/')) return responder(res, 415, { erro: 'Formato de requisição inválido.' }, sem);
          if (req.headers?.['x-cms'] !== '1') return responder(res, 403, { erro: 'Requisição não permitida.' }, sem);
        } else if (!tipo.startsWith('application/json')) {
          return responder(res, 415, { erro: 'Formato de requisição inválido.' }, sem);
        }
      }

      const ipHash = gerarIpHash(extrairIp(req), env);
      const lim = cfg.login
        ? await verificarLimite(redis, 'cms-entrar', ipHash, REGRAS_ENTRAR, agora)
        : await verificarLimite(redis, 'cms', ipHash, REGRAS_GERAL, agora);
      if (!lim.ok) {
        return responder(res, 429, { erro: 'Muitas tentativas. Tente novamente em instantes.' }, { ...sem, 'Retry-After': String(lim.retryAfter) });
      }

      let usuario = null;
      let sessaoHash = null;
      if (cfg.permissao || cfg.sessaoOpcional) {
        const s = await lerSessao(redis, req, agora);
        if (s) ({ usuario, hash: sessaoHash } = s);
        // Saiu da lista de sócios: a sessão deixa de valer na hora.
        if (usuario && !emailPermitido(usuario.email, env)) {
          await destruirSessao(redis, sessaoHash, usuario.email);
          usuario = null;
        }
        if (!usuario && !cfg.sessaoOpcional) return responder(res, 401, { erro: 'Faça login para continuar.' }, sem);
        if (usuario && cfg.permissao && cfg.permissao !== 'logado' && !pode(usuario, cfg.permissao)) {
          return responder(res, 403, { erro: 'Você não tem permissão para isso.' }, sem);
        }
      }

      const corpo = req.method === 'POST' && !cfg.binario ? await lerCorpo(req, LIMITE_JSON) : {};
      const r = await cfg.processar({ redis, req, corpo, query: lerQuery(req), usuario, sessaoHash, ipHash, agora, env, blob, fetch: deps.fetch, caderno: deps.caderno });
      return responder(res, r.status, r.corpo, { ...sem, ...r.extras });
    } catch (e) {
      if (e instanceof ErroHttp) return responder(res, e.status, { erro: e.message }, sem);
      console.error('[cms] erro:', e?.message);
      reportarErro(e, { origem: `cms:${nomeDaRota(req)}` });
      return responder(res, 500, { erro: 'Erro interno. Tente novamente mais tarde.' }, sem);
    }
  };
}
