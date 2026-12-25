// Cliente mínimo da API do Brevo (fetch nativo). Nunca expõe a chave em erros.
const BASE = 'https://api.brevo.com/v3';
export const NOME_LISTA = 'Caderno HDL — Newsletter';
const NOME_PASTA = 'Caderno HDL';

// Atributos de contato usados pelas preferências da newsletter (nome -> tipo no Brevo).
export const ATRIBUTOS = {
  CADERNO_NIVEL: 'float',
  CADERNO_ASSUNTOS: 'text',
  CADERNO_MENSAL: 'text',
  CADERNO_PAUSA_ATE: 'text',
  CADERNO_DESINTERESSE: 'text',
  CADERNO_ULTIMO_ENVIO: 'text',
};

export class ErroBrevo extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ErroBrevo';
    this.status = status;
    this.code = code;
  }
}

export function remetente(env = process.env) {
  return { name: 'Caderno HDL', email: env.CADERNO_REMETENTE_EMAIL || 'comunicacaohdl@hdlsolucoes.dev.br' };
}

export function urlSite(env = process.env) {
  const u = env.SITE_URL
    || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://hdl-solucoes-mu.vercel.app');
  return String(u).replace(/\/+$/, '');
}

export function criarBrevo({ apiKey = process.env.BREVO_API_KEY, fetch = globalThis.fetch, env = process.env } = {}) {
  let listaCache = null;
  let atributosGarantidos = null;

  function limpar(txt) {
    let t = String(txt ?? '');
    if (apiKey) t = t.split(apiKey).join('***');
    return t.slice(0, 300);
  }

  async function chamar(metodo, caminho, corpo) {
    if (!apiKey) throw new ErroBrevo(503, 'sem_chave', 'Brevo não configurado.');
    let resp;
    try {
      resp = await fetch(`${BASE}${caminho}`, {
        method: metodo,
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        signal: AbortSignal.timeout(15000),
      });
    } catch (e) {
      throw new ErroBrevo(0, 'rede', `Falha de rede ao chamar o Brevo: ${limpar(e?.message)}`);
    }
    if (resp.ok) {
      if (resp.status === 204) return {};
      try {
        return (await resp.json()) ?? {};
      } catch {
        return {};
      }
    }
    let dados = {};
    try {
      dados = (await resp.json()) ?? {};
    } catch { /* corpo vazio */ }
    const code = limpar(dados.code || (resp.status === 429 ? 'rate_limit' : 'erro'));
    const msg = limpar(dados.message || `Brevo respondeu ${resp.status}`);
    throw new ErroBrevo(resp.status, code, msg);
  }

  async function obterListaNewsletter() {
    if (listaCache) return listaCache;
    const fixa = Number(env.BREVO_LISTA_ID);
    if (Number.isInteger(fixa) && fixa > 0) return (listaCache = fixa);

    for (let offset = 0; offset < 1000; offset += 50) {
      const r = await chamar('GET', `/contacts/lists?limit=50&offset=${offset}`);
      const achada = (r.lists || []).find((l) => l.name === NOME_LISTA);
      if (achada) return (listaCache = achada.id);
      if ((r.lists || []).length < 50) break;
    }
    const pastas = await chamar('GET', '/contacts/folders?limit=50&offset=0');
    let pastaId = pastas.folders?.[0]?.id;
    if (pastaId === undefined) {
      pastaId = (await chamar('POST', '/contacts/folders', { name: NOME_PASTA })).id;
    }
    const nova = await chamar('POST', '/contacts/lists', { name: NOME_LISTA, folderId: pastaId });
    return (listaCache = nova.id);
  }

  async function atualizarContato(email, atributos) {
    await chamar('PUT', `/contacts/${encodeURIComponent(email)}`, { attributes: atributos });
  }

  const ehNaoEncontrado = (e) => e instanceof ErroBrevo && (e.status === 404 || e.code === 'document_not_found');

  return {
    configurado: Boolean(apiKey),
    obterListaNewsletter,
    // Cria os atributos CADERNO_* no Brevo (uma vez por instância). Qualquer 400 = "já existe".
    garantirAtributos() {
      atributosGarantidos ||= (async () => {
        for (const [nome, type] of Object.entries(ATRIBUTOS)) {
          try {
            await chamar('POST', `/contacts/attributes/normal/${nome}`, { type });
          } catch (e) {
            if (!(e instanceof ErroBrevo && e.status === 400)) throw e;
          }
        }
      })().catch((e) => {
        atributosGarantidos = null; // permite tentar de novo na próxima chamada
        throw e;
      });
      return atributosGarantidos;
    },
    async adicionarContato(email, listId, atributos) {
      const corpo = { email, listIds: [listId], updateEnabled: true, emailBlacklisted: false };
      if (atributos) corpo.attributes = atributos;
      await chamar('POST', '/contacts', corpo);
    },
    async obterContato(email) {
      try {
        const r = await chamar('GET', `/contacts/${encodeURIComponent(email)}`);
        return { email, atributos: r.attributes || {}, listIds: r.listIds || [], bloqueado: Boolean(r.emailBlacklisted) };
      } catch (e) {
        if (ehNaoEncontrado(e)) return null;
        throw e;
      }
    },
    atualizarContato,
    // Todos os contatos da lista (exceto bloqueados), paginando de 500 em 500.
    async listarContatosDaLista(listId) {
      const saida = [];
      for (let offset = 0; ; offset += 500) {
        const r = await chamar('GET', `/contacts/lists/${listId}/contacts?limit=500&offset=${offset}`);
        const contatos = r.contacts || [];
        for (const c of contatos) {
          if (!c.emailBlacklisted) saida.push({ email: c.email, atributos: c.attributes || {} });
        }
        if (contatos.length < 500) break;
      }
      return saida;
    },
    // Atualiza atributos de vários contatos (blocos de 100). Se o endpoint em lote não existir, vai um a um.
    async atualizarContatosEmLote(lista) {
      let emLote = true;
      for (let i = 0; i < lista.length; i += 100) {
        const bloco = lista.slice(i, i + 100);
        if (emLote) {
          try {
            await chamar('POST', '/contacts/batch', { contacts: bloco.map((c) => ({ email: c.email, attributes: c.atributos })) });
            continue;
          } catch (e) {
            if (!(e instanceof ErroBrevo && e.status === 404)) throw e;
            emLote = false;
          }
        }
        for (const c of bloco) await atualizarContato(c.email, c.atributos);
      }
    },
    // Envio em lote: um HTML com placeholders {{ params.NOME }} e `params` por destinatário.
    // `aoEnviarBloco(emails)` (opcional): chamado após cada bloco de até 1000 aceito pelo Brevo.
    async enviarLote({ assunto, html, texto, versoes, tags, headers, aoEnviarBloco }) {
      const ids = [];
      for (let i = 0; i < versoes.length; i += 1000) {
        const bloco = versoes.slice(i, i + 1000);
        const corpo = {
          sender: remetente(env),
          subject: assunto,
          htmlContent: html,
          messageVersions: bloco.map((v) => ({ to: [{ email: v.para }], params: v.params })),
        };
        if (texto) corpo.textContent = texto;
        if (tags) corpo.tags = tags;
        if (headers) corpo.headers = headers;
        const r = await chamar('POST', '/smtp/email', corpo);
        ids.push(r.messageIds ?? r.messageId);
        if (aoEnviarBloco) await aoEnviarBloco(bloco.map((v) => v.para));
      }
      return ids;
    },
    async removerContato(email, listId) {
      try {
        await chamar('POST', `/contacts/lists/${listId}/contacts/remove`, { emails: [email] });
      } catch (e) {
        if (e instanceof ErroBrevo && (e.status === 404 || e.code === 'document_not_found')) return;
        throw e;
      }
    },
    async enviarTransacional({ para, responderPara, nomeRemetente, assunto, html, texto, tags }) {
      const sender = remetente(env);
      if (nomeRemetente) sender.name = nomeRemetente;
      const corpo = { sender, to: [{ email: para }], subject: assunto, htmlContent: html };
      if (responderPara) corpo.replyTo = { email: responderPara };
      if (texto) corpo.textContent = texto;
      if (tags) corpo.tags = tags;
      const r = await chamar('POST', '/smtp/email', corpo);
      return r.messageId;
    },
    // Sem `tag`: o plano atual do Brevo recusa campanhas com tag
    // ("You are not allowed to avail tag option for your campaign").
    async criarCampanha({ nome, assunto, html, listId, previewText }) {
      const corpo = { name: nome, subject: assunto, sender: remetente(env), htmlContent: html, recipients: { listIds: [listId] } };
      if (previewText) corpo.previewText = previewText;
      return (await chamar('POST', '/emailCampaigns', corpo)).id;
    },
    async enviarCampanhaAgora(id) {
      await chamar('POST', `/emailCampaigns/${id}/sendNow`);
    },
    async listarCampanhasEnviadas({ inicio, fim }) {
      const q = new URLSearchParams({
        type: 'classic', status: 'sent', startDate: inicio.toISOString(), endDate: fim.toISOString(),
        limit: '50', excludeHtmlContent: 'true',
      });
      const r = await chamar('GET', `/emailCampaigns?${q}`);
      return (r.campaigns || []).map((c) => ({ id: c.id, name: c.name, status: c.status, sentDate: c.sentDate }));
    },
  };
}
