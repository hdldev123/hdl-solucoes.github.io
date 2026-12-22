// Cliente mínimo da API do Instagram para publicar carrosséis e stories: cria os itens (imagens),
// o container do carrossel (ou do story: media_type=STORIES, só imagem, sem legenda) e publica.
// Dois modos:
// - 'unificado' (padrão): "Instagram API with Unified Login" (host graph.facebook.com, v27.0,
//   token de usuário do sistema que não expira; o ID da conta vem de /me/assigned_instagram_accounts).
// - 'instagram': "Instagram API with Instagram Login" (host graph.instagram.com, v24.0,
//   token de 60 dias renovado com refresh_access_token). Mantido para apps antigos.
const HOSTS = { unificado: 'https://graph.facebook.com', instagram: 'https://graph.instagram.com' };
const VERSOES = { unificado: 'v27.0', instagram: 'v24.0' };
const TIMEOUT_MS = 30000;
const TIMEOUT_UPLOAD_MS = 120000;
const HOST_UPLOAD = 'https://rupload.facebook.com';
const LIMITE_ALT_TEXT = 1000;

export class ErroInstagram extends Error {
  constructor({ status = 0, codigo = null, mensagem = 'Erro desconhecido' } = {}) {
    super(mensagem);
    this.name = 'ErroInstagram';
    this.status = status;
    this.codigo = codigo;
    this.mensagem = mensagem;
  }
}

const dormir = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function ocultar(texto, token) {
  let saida = String(texto ?? '');
  if (token) saida = saida.split(token).join('***');
  return saida;
}

export function criarInstagram({ token, userId, versao, modo = 'unificado', fetchFn = fetch, aoAviso } = {}) {
  const unificado = modo !== 'instagram';
  const host = unificado ? HOSTS.unificado : HOSTS.instagram;
  const versaoApi = versao || (unificado ? VERSOES.unificado : VERSOES.instagram);
  const base = `${host}/${versaoApi}`;
  let idUsuario = userId || '';

  async function chamar(metodo, url, { params = {}, comHeader = true } = {}) {
    const headers = { Accept: 'application/json' };
    if (comHeader && token) headers.Authorization = `Bearer ${token}`;
    const init = { method: metodo, headers, signal: AbortSignal.timeout(TIMEOUT_MS) };
    let alvo = url;
    if (metodo === 'GET') {
      const qs = new URLSearchParams(params).toString();
      if (qs) alvo += `${url.includes('?') ? '&' : '?'}${qs}`;
    } else {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      init.body = new URLSearchParams(params).toString();
    }

    let resp;
    try {
      resp = await fetchFn(alvo, init);
    } catch (e) {
      throw new ErroInstagram({ status: 0, mensagem: `Falha de rede ao chamar o Instagram: ${ocultar(e?.message, token)}` });
    }
    const corpo = await resp.json().catch(() => null);
    if (!resp.ok || corpo?.error) {
      const erro = corpo?.error || {};
      throw new ErroInstagram({
        status: resp.status,
        codigo: erro.code ?? null,
        mensagem: ocultar(erro.message || `Instagram respondeu ${resp.status}`, token),
      });
    }
    return corpo;
  }

  async function obterUsuario() {
    if (!unificado) return chamar('GET', `${base}/me`, { params: { fields: 'user_id,username' } });
    const r = await chamar('GET', `${base}/me/assigned_instagram_accounts`, { params: { fields: 'id,username' } });
    const conta = r?.data?.[0];
    if (!conta) {
      throw new ErroInstagram({
        mensagem: 'Nenhuma conta do Instagram atribuída ao token. Confira os ativos (conta do Instagram) da configuração do login unificado no painel da Meta.',
      });
    }
    return conta;
  }

  async function resolverUserId() {
    if (!idUsuario) {
      const u = await obterUsuario();
      idUsuario = String((unificado ? u.id : u.user_id || u.id) || '');
      if (!idUsuario) throw new ErroInstagram({ mensagem: 'Não foi possível descobrir o ID do usuário do Instagram.' });
    }
    return idUsuario;
  }

  return {
    obterUsuario,

    async criarItemCarrossel(imageUrl, altText) {
      const id = await resolverUserId();
      const params = { image_url: imageUrl, is_carousel_item: 'true' };
      const alt = typeof altText === 'string' ? altText.trim().slice(0, LIMITE_ALT_TEXT) : '';
      if (alt) params.alt_text = alt;
      const r = await chamar('POST', `${base}/${id}/media`, { params });
      return r.id;
    },

    /** Container de story (imagem 1080x1920, sem legenda); depois segue aguardarContainer + publicar. */
    async criarStory(imageUrl) {
      const id = await resolverUserId();
      const r = await chamar('POST', `${base}/${id}/media`, { params: { image_url: imageUrl, media_type: 'STORIES' } });
      return r.id;
    },

    async criarCarrossel(children, legenda) {
      const id = await resolverUserId();
      const r = await chamar('POST', `${base}/${id}/media`, {
        params: { media_type: 'CAROUSEL', children: children.join(','), caption: legenda },
      });
      return r.id;
    },

    /** Container de Reel com upload resumível (o vídeo vai depois com enviarVideo); trial = Trial Reel. */
    async criarReel({ legenda, trial = false, graduacao = 'SS_PERFORMANCE' } = {}) {
      const id = await resolverUserId();
      const params = { media_type: 'REELS', upload_type: 'resumable', caption: legenda || '' };
      if (trial) params.trial_params = JSON.stringify({ graduation_strategy: graduacao });
      const r = await chamar('POST', `${base}/${id}/media`, { params });
      return { id: r.id, uri: r.uri };
    },

    /** Envia o MP4 (Buffer) ao container criado por criarReel (usa a uri devolvida, se válida). */
    async enviarVideo(containerId, buffer, uri) {
      let resp;
      try {
        const destino = typeof uri === 'string' && uri.startsWith(`${HOST_UPLOAD}/`) ? uri : `${HOST_UPLOAD}/ig-api-upload/${versaoApi}/${containerId}`;
        resp = await fetchFn(destino, {
          method: 'POST',
          headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(buffer.length) },
          body: buffer,
          signal: AbortSignal.timeout(TIMEOUT_UPLOAD_MS),
        });
      } catch (e) {
        throw new ErroInstagram({ status: 0, mensagem: `Falha de rede ao enviar o vídeo ao Instagram: ${ocultar(e?.message, token)}` });
      }
      const corpo = await resp.json().catch(() => null);
      if (!resp.ok || corpo?.error || corpo?.success === false) {
        const erro = corpo?.error || {};
        throw new ErroInstagram({
          status: resp.status,
          codigo: erro.code ?? null,
          mensagem: ocultar(erro.message || corpo?.debug_info?.message || `Upload do vídeo falhou (${resp.status})`, token),
        });
      }
      return corpo;
    },

    /** Métricas de uma mídia: { nome: número }. */
    async insights(mediaId, metricas) {
      const r = await chamar('GET', `${base}/${mediaId}/insights`, { params: { metric: metricas.join(',') } });
      const saida = {};
      for (const item of r?.data || []) {
        const valor = item.total_value?.value ?? item.values?.[0]?.value;
        if (item.name && typeof valor === 'number') saida[item.name] = valor;
      }
      return saida;
    },

    /** Mídias recentes da conta (mais novas primeiro), seguindo paging.next até passar de `desde` ou do `limite`. */
    async listarMidias({ desde, limite = 50 } = {}) {
      const id = await resolverUserId();
      const corte = desde ? new Date(desde).getTime() : -Infinity;
      const saida = [];
      let alvo = `${base}/${id}/media`;
      let params = { fields: 'id,media_type,media_product_type,timestamp,caption,permalink', limit: String(Math.min(limite, 100)) };
      while (alvo && saida.length < limite) {
        const r = await chamar('GET', alvo, { params });
        let passou = false;
        for (const m of r?.data || []) {
          if (Date.parse(m.timestamp) < corte) {
            passou = true;
            break;
          }
          if (saida.length >= limite) break;
          saida.push({
            id: m.id, tipo: m.media_type, produto: m.media_product_type, publicadoEm: m.timestamp, legenda: m.caption || '', permalink: m.permalink,
          });
        }
        if (passou) break;
        alvo = r?.paging?.next || null;
        params = {};
      }
      return saida;
    },

    async statusContainer(containerId) {
      return chamar('GET', `${base}/${containerId}`, { params: { fields: 'status_code,status' } });
    },

    async aguardarContainer(containerId, { tentativas = 20, intervaloMs = 3000, esperar = dormir } = {}) {
      let ultimo = null;
      for (let i = 0; i < tentativas; i++) {
        ultimo = await this.statusContainer(containerId);
        const codigo = ultimo.status_code;
        if (codigo === 'FINISHED' || codigo === 'PUBLISHED') return ultimo;
        if (codigo === 'ERROR' || codigo === 'EXPIRED') {
          throw new ErroInstagram({
            status: 400,
            mensagem: `Container ${containerId} terminou com ${codigo}${ultimo.status ? `: ${ocultar(ultimo.status, token)}` : ''}`,
          });
        }
        await esperar(intervaloMs);
      }
      throw new ErroInstagram({ status: 0, mensagem: `Container ${containerId} não ficou pronto a tempo (último estado: ${ultimo?.status_code || 'desconhecido'}).` });
    },

    async publicar(creationId) {
      const id = await resolverUserId();
      const r = await chamar('POST', `${base}/${id}/media_publish`, { params: { creation_id: creationId } });
      if (r?.config_issue) {
        // Sucesso parcial: a mídia está publicada, então o aviso nunca pode quebrar o fluxo.
        let texto = `AVISO: o Instagram publicou a mídia ${r.id}, mas respondeu config_issue=${r.config_issue}.`;
        if (r.config_issue === 'CAPTION_NOT_ATTACHED') texto += ' O post saiu sem legenda: edite a legenda pelo app.';
        if (r.config_issue === 'USER_TAGGING_FAILURE') texto += ' As marcações de usuário não foram aplicadas.';
        try {
          await aoAviso?.(texto);
        } catch { /* o aviso é opcional */ }
      }
      return r.id;
    },

    /** Renova o token de longa duração (só no modo 'instagram'; a API exige o token na query string). */
    async renovarToken() {
      if (unificado) {
        throw new ErroInstagram({ mensagem: 'O modo unificado não usa renovação: o token de usuário do sistema não expira. Se for revogado, gere outro no painel da Meta.' });
      }
      const r = await chamar('GET', `${host}/refresh_access_token`, {
        params: { grant_type: 'ig_refresh_token', access_token: token },
        comHeader: false,
      });
      return { access_token: r.access_token, expires_in: r.expires_in };
    },
  };
}
