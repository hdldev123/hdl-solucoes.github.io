import { criarHandler } from '../_lib/http.js';
import { criarBrevo } from '../_lib/brevo.js';
import { gerarToken, lerToken } from '../_lib/token.js';
import { normalizarPreferencias, paraAtributos, NIVEL_PADRAO } from '../../src/caderno/relevancia.js';
import { reportarErro } from '../_lib/monitoramento.js';

const DESTINO = '/caderno/?newsletter=';
let brevoPadrao;

export async function processar({ query, agora, deps = {} }) {
  const t = lerToken(query.t, agora);
  if (!t) return { location: `${DESTINO}erro` };
  if (t.expirado) return { location: `${DESTINO}expirada` };

  // Só 'assinar' e 'cancelar' são válidos aqui (token de preferências/desinteresse não cancela).
  if (t.acao !== 'assinar' && t.acao !== 'cancelar') return { location: `${DESTINO}erro` };

  const brevo = deps.brevo || (brevoPadrao ||= criarBrevo());
  if (!brevo.configurado) return { location: `${DESTINO}erro` };
  try {
    const listId = await brevo.obterListaNewsletter();
    if (t.acao === 'assinar') {
      await brevo.garantirAtributos();
      const p = t.dados?.p || {};
      const prefs = normalizarPreferencias(
        { nivel: p.n, assuntos: p.a, mensal: p.m === undefined ? undefined : p.m === 1 },
        { nivelPadrao: NIVEL_PADRAO },
      );
      await brevo.adicionarContato(t.email, listId, paraAtributos(prefs));
      const tp = gerarToken({ email: t.email, acao: 'preferencias', agora });
      return { location: `${DESTINO}confirmada&t=${encodeURIComponent(tp)}` };
    }
    await brevo.removerContato(t.email, listId);
    return { location: `${DESTINO}cancelada` };
  } catch (e) {
    console.error('[caderno] newsletter-confirmar:', e?.status, e?.code);
    reportarErro(e, { origem: 'caderno:newsletter-confirmar', sigiloso: true });
    return { location: `${DESTINO}erro` };
  }
}

export const rota = {
  metodo: 'GET',
  acao: 'newsletter-confirmar',
  regras: [{ janela: 60, max: 30 }],
  precisaVisitante: false,
  processar,
};

export default criarHandler(rota);
