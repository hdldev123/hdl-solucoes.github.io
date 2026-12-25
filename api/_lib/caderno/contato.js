// Entrega a mensagem do formulário "Fale com a HDL" na caixa de e-mail da equipe.
// Fica nas rotas do Caderno para caber no limite de 12 funções da Vercel (ver rotas.js).
import { verificarLimite } from '../limite.js';
import { criarBrevo } from '../brevo.js';
import { conteudoPublico } from '../cms/conteudo.js';
import { emailContato } from '../email-contato.js';
import { reportarErro } from '../monitoramento.js';
import { normalizarEmail } from '../../caderno/newsletter.js';

export const MAX_DESCRICAO = 200;
// O Brevo tem uma cota diária única: este teto impede que abuso aqui deixe a newsletter sem envio.
export const REGRA_TOTAL = [{ janela: 86400, max: 60 }];
const ORIGEM = 'caderno:contato';

let brevoPadrao;
const recusado = (status, erro) => ({ status, corpo: { erro } });
const indisponivel = () => recusado(503, 'Envio indisponível no momento.');

export async function processar({ redis, corpo, agora, deps = {} }) {
  const email = normalizarEmail(corpo.email);
  if (!email) return recusado(400, 'Informe um e-mail válido.');
  const descricao = typeof corpo.descricao === 'string' ? corpo.descricao.replace(/\s+/g, ' ').trim() : '';
  if (!descricao) return recusado(400, 'Escreva uma breve descrição.');
  if (descricao.length > MAX_DESCRICAO) return recusado(400, `Use até ${MAX_DESCRICAO} caracteres na descrição.`);
  // Campo invisível preenchido ou envio rápido demais. Não finge sucesso: pode ser uma pessoa.
  if (corpo.site || !(Number(corpo.tempo) >= 2000)) return recusado(400, 'Não foi possível enviar. Tente novamente em alguns segundos.');

  const brevo = deps.brevo || (brevoPadrao ||= criarBrevo());
  if (!brevo.configurado) {
    reportarErro('BREVO_API_KEY ausente: o formulário de contato não envia mensagens.', { origem: ORIGEM });
    return indisponivel();
  }
  if (!(await verificarLimite(redis, 'contato-total', 'todos', REGRA_TOTAL, agora)).ok) {
    reportarErro(`O formulário de contato passou do limite de ${REGRA_TOTAL[0].max} mensagens por dia.`, { origem: ORIGEM });
    return indisponivel();
  }

  const { documento } = await conteudoPublico(redis);
  try {
    await brevo.enviarTransacional({
      para: documento.site.emailContato,
      responderPara: email,
      nomeRemetente: 'Site da HDL',
      ...emailContato({ email, descricao }),
      tags: ['contato-site'],
    });
  } catch (e) {
    // A mensagem do Brevo pode citar o e-mail do visitante: só o status e o código saem daqui.
    console.error('[contato] falha ao enviar e-mail:', e?.status, e?.code);
    reportarErro(e, { origem: ORIGEM, sigiloso: true });
    return indisponivel();
  }
  return { status: 200, corpo: { ok: true } };
}

export const rota = {
  metodo: 'POST',
  acao: 'contato',
  regras: [
    { janela: 3600, max: 5 },
    { janela: 86400, max: 20 },
  ],
  precisaVisitante: false,
  processar,
};
