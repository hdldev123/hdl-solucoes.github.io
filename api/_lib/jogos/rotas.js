// Função única dos jogos (api/jogos/[rota].js): /api/jogos/{rota}?jogo=<slug>.
// Uma função para todos os minigames, por causa do limite de 12 funções do plano Hobby da Vercel (PLANO D15, D18).
import { ErroHttp, extrairIp, gerarIpHash, lerCorpo, responder } from '../http.js';
import { obterRedis } from '../redis.js';
import { verificarLimite } from '../limite.js';
import { JOGO } from '../../../src/jogos/disco-de-ouro/contrato.js';
import { JOGO as JOGO_PA } from '../../../src/jogos/primeiro-acorde/contrato.js';
import { carregarCatalogoServidor, prepararCatalogo } from './catalogo.js';
import { ROTAS_DISCO_DE_OURO } from './disco-de-ouro.js';
import { ROTAS_PRIMEIRO_ACORDE } from './primeiro-acorde/rotas.js';
import { criarChaves, lerSid, prefixoDoAmbiente, segredoDaSessao } from './sessao.js';

// Limites por pessoa: pela sessão (cookie assinado, que só nasce depois do Turnstile) ou, sem sessão, pelo IP.
export const LIMITES_JOGOS = {
  'jogos-votar': [
    { janela: 600, max: 120 },
    { janela: 86400, max: 1500 },
  ],
  'jogos-sessao': [{ janela: 60, max: 60 }],
  'jogos-leitura': [{ janela: 60, max: 120 }],
  'jogos-mata-mata': [{ janela: 3600, max: 10 }],
  // Primeiro Acorde (PA-D8): uma partida tem no máximo 4 jogadas por dia.
  'jogos-palpite': [
    { janela: 600, max: 30 },
    { janela: 86400, max: 100 },
  ],
};

// Sem sessão (pessoa nova), o limite é do IP inteiro. Voto sem sessão é só o primeiro de cada pessoa (com Turnstile):
// fica no limite por pessoa, para não facilitar criar sessões em massa num IP (revisão de segurança da D32).
// Sessão e leitura sem cookie (quem abre o jogo e ainda não votou) têm 5 vezes o limite, para várias pessoas novas
// na mesma rede. Mata-mata sem sessão nem chega a registrar.
export const LIMITES_SEM_SESSAO_JOGOS = {
  'jogos-votar': [
    { janela: 600, max: 120 },
    { janela: 86400, max: 1500 },
  ],
  'jogos-sessao': [{ janela: 60, max: 300 }],
  'jogos-leitura': [{ janela: 60, max: 600 }],
  'jogos-mata-mata': [{ janela: 3600, max: 10 }],
  // Sem sessão, só chega a primeira jogada de cada pessoa (com Turnstile).
  'jogos-palpite': [
    { janela: 600, max: 120 },
    { janela: 86400, max: 1500 },
  ],
};

// Teto por IP (com ou sem sessão), só contra abuso: muitas pessoas reais dividem o mesmo IP (CGNAT do celular,
// escola, empresa), então ele é 20 vezes o limite por pessoa (simulação de carga de 2026-12-03, achado BE-001).
export const TETO_POR_IP_JOGOS = {
  'jogos-votar': [
    { janela: 600, max: 2400 },
    { janela: 86400, max: 30000 },
  ],
  'jogos-sessao': [{ janela: 60, max: 1200 }],
  'jogos-leitura': [{ janela: 60, max: 2400 }],
  'jogos-mata-mata': [{ janela: 3600, max: 200 }],
  'jogos-palpite': [
    { janela: 600, max: 2400 },
    { janela: 86400, max: 30000 },
  ],
};

const JOGOS = { [JOGO]: ROTAS_DISCO_DE_OURO, [JOGO_PA]: ROTAS_PRIMEIRO_ACORDE };

// A rota vem só do caminho, nunca de ?rota=… (mesma regra do CMS e do Caderno).
export function nomeDaRota(req) {
  try {
    const m = /^\/api\/jogos\/([a-z-]+)\/?$/.exec(new URL(req.url || '/', 'http://x').pathname);
    return m ? m[1] : '';
  } catch {
    return '';
  }
}

function lerQuery(req) {
  const q = {};
  try {
    for (const [k, v] of new URL(req.url || '/', 'http://x').searchParams) q[k] = v;
  } catch { /* sem query */ }
  if (req.query && typeof req.query === 'object') {
    for (const [k, v] of Object.entries(req.query)) if (k !== 'rota') q[k] = Array.isArray(v) ? v[0] : v;
  }
  // Na Vercel, o segmento do arquivo api/jogos/[rota].js chega também como ?rota=<nome> na URL. Ele não é
  // parâmetro de quem chamou: sai quando é igual à rota do caminho (outro valor continua sendo recusado).
  if (q.rota !== undefined && q.rota === nomeDaRota(req)) delete q.rota;
  return q;
}

// Escrita só do próprio site: com Origin, o host precisa ser o mesmo.
function origemValida(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === String(req.headers?.host || '');
  } catch {
    return false;
  }
}

function enviar(res, { status, corpo, headers = {} }) {
  if (status === 204) {
    res.statusCode = 204;
    res.setHeader('Cache-Control', 'no-store');
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    return res.end();
  }
  return responder(res, status, corpo ?? {}, headers);
}

const falha = (res, status, erro, codigo, headers) => responder(res, status, { erro, codigo }, headers);

/**
 * deps (testes): { redis, env, agora, fetchFn, catalogo, filaPrimeiroAcorde } — catalogo é o JSON cru, preparado aqui;
 * filaPrimeiroAcorde é um ModuloFila (como fila.gerada.js), processado por prepararFila a cada requisição, sem cache.
 */
export function criarHandlerJogos(deps = {}) {
  const catTeste = deps.catalogo !== undefined ? prepararCatalogo(deps.catalogo, deps.env) : undefined;
  return async function handlerJogos(req, res) {
    let rotasDoJogo = null;
    try {
      const query = lerQuery(req);
      rotasDoJogo = Object.hasOwn(JOGOS, query.jogo) ? JOGOS[query.jogo] : null;
      const nome = nomeDaRota(req);
      if (!rotasDoJogo) {
        if (!nome) return falha(res, 404, 'Rota não encontrada.');
        return falha(res, 400, 'Jogo inválido.', 'jogo_invalido');
      }
      const rota = Object.hasOwn(rotasDoJogo, nome) ? rotasDoJogo[nome] : null;
      if (!rota) return falha(res, 404, 'Rota não encontrada.');
      const cfg = Object.hasOwn(rota, req.method) ? rota[req.method] : null;
      if (!cfg) return falha(res, 405, 'Método não permitido.', undefined, { Allow: Object.keys(rota).join(', ') });

      // Parâmetro fora da lista não passa: evita furar o cache da CDN com query aleatória.
      const permitidos = ['jogo', ...(cfg.params || [])];
      if (Object.keys(query).some((k) => !permitidos.includes(k))) {
        return falha(res, 400, 'Parâmetro desconhecido.', 'parametro_invalido');
      }

      const escrita = req.method === 'POST' || req.method === 'DELETE';
      if (req.method === 'POST' && !String(req.headers?.['content-type'] || '').toLowerCase().startsWith('application/json')) {
        return falha(res, 415, 'Formato de requisição inválido.');
      }
      if (escrita && !origemValida(req)) return falha(res, 403, 'Origem não permitida.');

      const env = deps.env || process.env;
      const segredo = segredoDaSessao(env);
      if (cfg.precisaSegredo && !segredo) {
        console.error('[jogos] JOGOS_SEGREDO_SESSAO ausente: API dos jogos indisponível neste ambiente.');
        return falha(res, 503, 'O jogo está indisponível no momento.', 'indisponivel');
      }
      const redis = deps.redis !== undefined ? deps.redis : obterRedis(env);
      if (!redis) return falha(res, 503, 'O jogo está indisponível no momento.', 'indisponivel');

      const agora = typeof deps.agora === 'function' ? deps.agora() : (deps.agora ?? Date.now());
      const ip = extrairIp(req);
      const ipHash = gerarIpHash(ip, env);
      const prefixo = prefixoDoAmbiente(env);
      const sid = lerSid(req, segredo);
      // Com sessão, o limite é da pessoa (sessão); sem sessão, do IP. Nos dois casos, o IP inteiro tem um teto alto
      // contra abuso, que soma as requisições com e sem cookie.
      let lim = sid
        ? await verificarLimite(redis, cfg.acao, `s-${sid}`, LIMITES_JOGOS[cfg.acao], agora, prefixo)
        : await verificarLimite(redis, cfg.acao, ipHash, LIMITES_SEM_SESSAO_JOGOS[cfg.acao], agora, prefixo);
      if (lim.ok) lim = await verificarLimite(redis, cfg.acao, `ip-${ipHash}`, TETO_POR_IP_JOGOS[cfg.acao], agora, prefixo);
      if (!lim.ok) {
        return falha(res, 429, 'Muitas tentativas. Tente de novo em instantes.', 'limite', { 'Retry-After': String(lim.retryAfter) });
      }

      // O catálogo é só do Disco de Ouro: o Primeiro Acorde funciona mesmo com ele quebrado.
      let cat = null;
      if (rotasDoJogo === ROTAS_DISCO_DE_OURO) {
        cat = catTeste !== undefined ? catTeste : carregarCatalogoServidor(env);
        if (!cat) return falha(res, 503, 'O catálogo do jogo está indisponível.', 'catalogo_indisponivel');
      }

      const corpo = req.method === 'POST' ? await lerCorpo(req) : {};
      const ctx = {
        req, redis, env, query, corpo, ip, ipHash, agora, cat, segredo, chaves: criarChaves(prefixo),
        sid,
        fetchFn: deps.fetchFn || fetch,
        deps,
      };
      return enviar(res, await cfg.processar(ctx));
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        // Corpo que não é um JSON de objeto: no Primeiro Acorde, o mesmo código de qualquer corpo inválido.
        const codigo = erro.status === 400 && rotasDoJogo === ROTAS_PRIMEIRO_ACORDE ? 'corpo_invalido' : undefined;
        return falha(res, erro.status, erro.message, codigo);
      }
      console.error('[jogos]', erro);
      return falha(res, 500, 'Algo deu errado. Tente de novo.');
    }
  };
}
