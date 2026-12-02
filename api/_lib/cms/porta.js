// "Porta" do CMS e lista de sócios autorizados.
//
// Porta: o painel (/admin) e a API do CMS (/api/cms/*, exceto `publico`) respondem 404 —
// iguais a uma página inexistente — para quem não tem o cookie de porta. O cookie só é
// emitido ao abrir o link secreto `/admin/?acesso=<CMS_CHAVE_ACESSO>`, compartilhado só entre
// os sócios. Varreduras e quem tenta adivinhar rotas não descobrem que o CMS existe.
// É uma camada extra: login + senha + verificação em duas etapas continuam obrigatórios.
//
// Só usa Web Crypto (sem node:crypto) para rodar igual na middleware e nas funções.

export const COOKIE_PORTA = 'hdl_porta';
export const DURACAO_PORTA_S = 30 * 24 * 60 * 60; // 30 dias
export const TAMANHO_MIN_CHAVE = 32;

const codificador = new TextEncoder();

async function hmac(chave, mensagem) {
  const k = await crypto.subtle.importKey('raw', codificador.encode(chave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, codificador.encode(mensagem)));
}

function iguais(a, b) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}

function base64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function chaveConfigurada(env) {
  const c = env?.CMS_CHAVE_ACESSO;
  return typeof c === 'string' && c.length >= TAMANHO_MIN_CHAVE ? c : null;
}

/** Compara a chave informada no link com a configurada, em tempo constante. */
export async function chaveConfere(fornecida, chave) {
  if (typeof fornecida !== 'string' || !fornecida || fornecida.length > 256 || !chave) return false;
  const [a, b] = await Promise.all([hmac(chave, `chave:${fornecida}`), hmac(chave, `chave:${chave}`)]);
  return iguais(a, b);
}

/** Valor do cookie de porta: "{expiraEmSegundos}.{assinatura}". */
export async function gerarPorta(chave, agora = Date.now()) {
  const exp = Math.floor(agora / 1000) + DURACAO_PORTA_S;
  return `${exp}.${base64url(await hmac(chave, `porta:v1:${exp}`))}`;
}

export async function portaValida(valor, chave, agora = Date.now()) {
  if (!chave || typeof valor !== 'string' || valor.length > 200) return false;
  const [expTexto, assinatura] = valor.split('.');
  const exp = Number(expTexto);
  if (!Number.isInteger(exp) || exp < Math.floor(agora / 1000) || !assinatura) return false;
  const esperada = base64url(await hmac(chave, `porta:v1:${exp}`));
  return iguais(codificador.encode(esperada), codificador.encode(assinatura));
}

export function cookiePorta(valor) {
  // Lax (não Strict): o link chega por WhatsApp/e-mail e a navegação de topo precisa levar o cookie.
  return `${COOKIE_PORTA}=${valor}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${DURACAO_PORTA_S}`;
}

export function lerCookieDoCabecalho(cabecalho, nome) {
  for (const par of String(cabecalho || '').split(';')) {
    const i = par.indexOf('=');
    if (i > 0 && par.slice(0, i).trim() === nome) return par.slice(i + 1).trim();
  }
  return null;
}

/**
 * Lista de sócios autorizados (CMS_EMAILS_PERMITIDOS, separada por vírgula).
 * Aceita e-mails exatos e domínios inteiros com "@dominio". Sem a variável, ninguém entra
 * (falha fechada).
 */
export function emailPermitido(email, env) {
  const lista = String(env?.CMS_EMAILS_PERMITIDOS || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!lista.length || typeof email !== 'string') return false;
  const e = email.trim().toLowerCase();
  const dominio = e.slice(e.lastIndexOf('@'));
  return lista.includes(e) || (dominio.length > 1 && lista.includes(dominio));
}
