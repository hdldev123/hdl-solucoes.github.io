// Cliente da API do CMS (/api/cms/{rota}). Sempre devolve { ok, status, dados, retryAfter }:
// nunca lança, para a interface poder mostrar mensagens amigáveis.

const BASE = '/api/cms/';
const MSG_REDE = 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.';

// Rotas em que 401 é resposta esperada (não derruba a sessão).
const ROTAS_PUBLICAS = new Set(['sessao', 'entrar', 'instalar', 'publico']);

let aoPerderSessao = null;
/** O Painel registra aqui o que fazer quando uma rota autenticada devolve 401. */
export function definirAoPerderSessao(fn) {
  aoPerderSessao = fn;
}

async function processar(rota, resposta) {
  let dados = null;
  try {
    dados = await resposta.json();
  } catch {
    dados = null;
  }
  if (!resposta.ok && (!dados || typeof dados !== 'object')) {
    dados = { erro: `O servidor respondeu com erro ${resposta.status}.` };
  }
  const retry = Number(resposta.headers.get('Retry-After'));
  const resultado = {
    ok: resposta.ok,
    status: resposta.status,
    dados,
    retryAfter: Number.isFinite(retry) && retry > 0 ? retry : null,
  };
  if (resposta.status === 401 && !ROTAS_PUBLICAS.has(rota) && aoPerderSessao) aoPerderSessao();
  return resultado;
}

function falhaRede() {
  return { ok: false, status: 0, dados: { erro: MSG_REDE }, retryAfter: null };
}

export async function chamar(rota, { metodo = 'GET', corpo, query } = {}) {
  const qs = query ? `?${new URLSearchParams(query)}` : '';
  const opcoes = { method: metodo, credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (corpo !== undefined) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(corpo);
  }
  try {
    return await processar(rota, await fetch(`${BASE}${rota}${qs}`, opcoes));
  } catch {
    return falhaRede();
  }
}

export const ler = (rota, query) => chamar(rota, { query });
export const enviar = (rota, corpo = {}) => chamar(rota, { metodo: 'POST', corpo });

/** Upload cru de imagem (não é JSON). */
export async function enviarArquivo(arquivo) {
  try {
    const resposta = await fetch(`${BASE}midia`, {
      method: 'POST',
      credentials: 'same-origin',
      body: arquivo,
      headers: {
        'Content-Type': arquivo.type,
        'X-CMS': '1',
        'X-Nome-Arquivo': encodeURIComponent(arquivo.name),
      },
    });
    return await processar('midia', resposta);
  } catch {
    return falhaRede();
  }
}

export const mensagemDe = (r, padrao = 'Algo deu errado. Tente novamente.') => r?.dados?.erro || padrao;
