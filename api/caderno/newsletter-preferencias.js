// Preferências de e-mail da newsletter: GET lê, POST grava (salvar/pausar/retomar/cancelar/desinteresse).
// Autenticação por token HMAC (acao 'preferencias', ou 'desinteresse' vindo do link de cada e-mail).
import { createHash } from 'node:crypto';
import { criarHandler } from '../_lib/http.js';
import { criarBrevo } from '../_lib/brevo.js';
import { gerarToken, lerToken } from '../_lib/token.js';
import {
  normalizarPreferencias, paraAtributos, deAtributos, registrarDesinteresse, fimDaPausa,
} from '../../src/caderno/relevancia.js';
import { reportarErro } from '../_lib/monitoramento.js';

let brevoPadrao;

const TTL_DESINTERESSE = 34560000; // 400 dias, igual à validade do token de desinteresse

const ACOES_POST = ['salvar', 'pausar', 'retomar', 'cancelar', 'desinteresse'];

/** "ma•••@gmail.com": 2 primeiros caracteres do usuário + "•••" + domínio. */
export function mascararEmail(email) {
  const [usuario, dominio = ''] = String(email).split('@');
  return `${usuario.slice(0, 2)}•••@${dominio}`;
}

const obterBrevo = (deps) => deps.brevo || (brevoPadrao ||= criarBrevo());

// Valida o token. -> { t } ou { erro: { status, corpo } }
function validarToken(bruto, acaoEsperada, agora) {
  const t = lerToken(bruto, agora);
  if (!t) return { erro: { status: 401, corpo: { erro: 'Link inválido.' } } };
  if (t.expirado) return { erro: { status: 410, corpo: { erro: 'Este link expirou. Peça um novo abaixo.' } } };
  if (t.acao !== acaoEsperada) return { erro: { status: 401, corpo: { erro: 'Link inválido.' } } };
  return { t };
}

const inscrito = (contato, listId) => Boolean(contato && !contato.bloqueado && contato.listIds.includes(listId));

function semBrevo() {
  reportarErro('BREVO_API_KEY ausente: as preferências da newsletter não abrem.', { origem: 'caderno:newsletter-preferencias' });
  return { status: 503, corpo: { erro: 'Preferências indisponíveis no momento.' } };
}

export async function processarLer({ query, agora, deps = {} }) {
  const v = validarToken(query.t, 'preferencias', agora);
  if (v.erro) return v.erro;
  const brevo = obterBrevo(deps);
  if (!brevo.configurado) return semBrevo();
  try {
    const listId = await brevo.obterListaNewsletter();
    const contato = await brevo.obterContato(v.t.email);
    const ativo = inscrito(contato, listId);
    return {
      status: 200,
      corpo: {
        email: mascararEmail(v.t.email),
        inscrito: ativo,
        preferencias: ativo ? deAtributos(contato.atributos) : normalizarPreferencias({}),
      },
    };
  } catch (e) {
    console.error('[caderno] newsletter-preferencias (ler):', e?.status, e?.code);
    reportarErro(e, { origem: 'caderno:newsletter-preferencias-ler', sigiloso: true });
    return { status: 503, corpo: { erro: 'Preferências indisponíveis no momento.' } };
  }
}

export async function processarSalvar({ corpo, agora, redis, deps = {} }) {
  const acao = corpo.acao;
  if (!ACOES_POST.includes(acao)) return { status: 400, corpo: { erro: 'Ação inválida.' } };
  const agoraMs = agora ?? Date.now();
  const v = validarToken(corpo.t, acao === 'desinteresse' ? 'desinteresse' : 'preferencias', agoraMs);
  if (v.erro) return v.erro;
  const { email, dados } = v.t;

  const brevo = obterBrevo(deps);
  if (!brevo.configurado) return semBrevo();
  try {
    const listId = await brevo.obterListaNewsletter();

    if (acao === 'cancelar') {
      await brevo.removerContato(email, listId);
      return { status: 200, corpo: { ok: true, cancelado: true } };
    }

    const contato = await brevo.obterContato(email);
    if (!inscrito(contato, listId)) return { status: 409, corpo: { erro: 'Este e-mail não está inscrito.' } };
    const atuais = deAtributos(contato.atributos);
    const extra = {};
    let prefs;

    if (acao === 'salvar') {
      const entrada = corpo.preferencias && typeof corpo.preferencias === 'object' && !Array.isArray(corpo.preferencias)
        ? corpo.preferencias : {};
      const mesclado = { ...atuais };
      for (const k of ['nivel', 'assuntos', 'mensal']) if (entrada[k] !== undefined) mesclado[k] = entrada[k];
      // Contadores por assunto: o corpo sobrepõe só os assuntos citados (ex.: { ia: 0 } zera "ia").
      const des = entrada.desinteresse;
      if (des && typeof des === 'object' && !Array.isArray(des)) mesclado.desinteresse = { ...atuais.desinteresse, ...des };
      prefs = normalizarPreferencias(mesclado);
      // Assunto que voltou a ser marcado começa do zero (senão 1 clique em "não me interessou" o remove de novo).
      const desinteresse = { ...prefs.desinteresse };
      for (const id of prefs.assuntos) if (!atuais.assuntos.includes(id)) delete desinteresse[id];
      prefs = { ...prefs, desinteresse };
    } else if (acao === 'pausar') {
      prefs = { ...atuais, pausaAte: fimDaPausa(agoraMs) };
      extra.pausaAte = prefs.pausaAte;
    } else if (acao === 'retomar') {
      prefs = { ...atuais, pausaAte: '' };
      extra.pausaAte = '';
    } else {
      const categoria = typeof dados.c === 'string' ? dados.c : '';
      const slug = typeof dados.s === 'string' ? dados.s : '';
      extra.assunto = categoria;
      extra.t = gerarToken({ email, acao: 'preferencias', agora: agoraMs });
      // Idempotência: o mesmo link (mesma notícia) só conta uma vez. Tokens antigos, sem `s`, contam como antes.
      let repetido = false;
      if (slug && redis) {
        const hash = createHash('sha256').update(email + (process.env.CADERNO_SALT || '')).digest('hex').slice(0, 24);
        const r = await redis.set(`caderno:nl:des:${hash}:${slug}`, 1, { nx: true, ex: TTL_DESINTERESSE });
        repetido = r === null || r === undefined;
      }
      if (repetido) {
        extra.removeu = false;
        prefs = atuais;
        return { status: 200, corpo: { ok: true, preferencias: prefs, ...extra } };
      }
      const r = registrarDesinteresse(atuais, categoria);
      prefs = r.prefs;
      extra.removeu = r.removeu;
    }

    await brevo.garantirAtributos();
    await brevo.atualizarContato(email, paraAtributos(prefs));
    return { status: 200, corpo: { ok: true, preferencias: prefs, ...extra } };
  } catch (e) {
    console.error('[caderno] newsletter-preferencias (salvar):', e?.status, e?.code);
    reportarErro(e, { origem: 'caderno:newsletter-preferencias-salvar', sigiloso: true });
    return { status: 503, corpo: { erro: 'Preferências indisponíveis no momento.' } };
  }
}

export const rotaLer = {
  metodo: 'GET',
  acao: 'newsletter-preferencias-ler',
  regras: [{ janela: 60, max: 30 }],
  precisaVisitante: false,
  usaSlug: false,
  processar: processarLer,
};

export const rotaSalvar = {
  metodo: 'POST',
  acao: 'newsletter-preferencias-salvar',
  regras: [{ janela: 60, max: 20 }, { janela: 86400, max: 200 }],
  precisaVisitante: false,
  usaSlug: false,
  processar: processarSalvar,
};

const lerHandler = criarHandler(rotaLer);
const salvarHandler = criarHandler(rotaSalvar);

export default function handler(req, res) {
  return req.method === 'POST' ? salvarHandler(req, res) : lerHandler(req, res); // ≠ GET/POST: 405 do GET
}
