// Limpeza dos avisos de erro antes de irem para o Sentry (navegador, API e robôs usam o mesmo arquivo).
// O evento é refeito por lista de permitidos: campo que não está aqui não sai, nem se uma versão nova
// do SDK passar a coletar mais. Os links da newsletter levam o e-mail do assinante no token (?t=…).
const MAX_TEXTO = 500;
// As expressões abaixo ficam lentas em texto enorme: o corte vem antes delas.
const MAX_LIDO = 2000;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Tira parâmetros e âncora de um endereço (é onde ficam tokens e chaves). */
export function limparUrl(url) {
  return String(url ?? '').split(/[?#]/)[0].slice(0, MAX_TEXTO);
}

/** Mensagens que repetem o conteúdo lido (comentários, sessões): só a parte fixa é aproveitada. */
function semConteudoRepetido(texto) {
  if (/is not valid JSON/i.test(texto)) return '[conteúdo] is not valid JSON'; // Chrome, Firefox e Node
  for (const marca of ['JSON Parse error:', 'Unable to parse response body:', 'command was:']) { // Safari e Upstash
    const i = texto.indexOf(marca);
    if (i >= 0) return `${texto.slice(0, i + marca.length)} [conteúdo]`;
  }
  return texto;
}

// Endereço de notícia (palavras minúsculas com hífen) diz qual página quebrou e não é token.
function mascararToken(trecho) {
  const ehSlug = /^[a-z0-9-]+$/.test(trecho) && !UUID.test(trecho) && trecho.split('-').every((p) => p.length <= 20);
  return ehSlug ? trecho : '[token]';
}

/** Tira dados pessoais e segredos de uma mensagem de erro. */
export function limparTexto(texto) {
  return semConteudoRepetido(String(texto ?? ''))
    .slice(0, MAX_LIDO)
    .replace(/(\/[^\s?#"']*)[?#][^\s"']+/g, '$1')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [token]')
    .replace(/[^\s@<>"'(),;:/]+(?:@|%40)[^\s@<>"'(),;:/]+\.[a-z]{2,}/gi, '[e-mail]')
    .replace(/[\w-]{32,}(?:\.[\w-]+)*/g, mascararToken)
    .slice(0, MAX_TEXTO);
}

const limparQuadro = (q) => ({
  filename: q.filename && limparUrl(q.filename),
  abs_path: q.abs_path && limparUrl(q.abs_path),
  function: q.function,
  module: q.module,
  lineno: q.lineno,
  colno: q.colno,
  in_app: q.in_app,
});

const limparExcecao = (x) => ({
  type: x.type,
  value: limparTexto(x.value),
  mechanism: x.mechanism && { type: x.mechanism.type, handled: x.mechanism.handled },
  stacktrace: x.stacktrace?.frames && { frames: x.stacktrace.frames.map(limparQuadro) },
});

const limparEtiquetas = (tags) => Object.fromEntries(
  Object.entries(tags || {}).filter(([, valor]) => valor != null).map(([nome, valor]) => [nome, limparTexto(valor).slice(0, 200)]),
);

/** Só os campos permitidos, limpos. O texto em português é acrescentado depois, em avisos.js. */
export function limparEvento(evento) {
  return {
    event_id: evento.event_id,
    timestamp: evento.timestamp,
    platform: evento.platform,
    level: evento.level,
    environment: evento.environment,
    release: evento.release,
    sdk: evento.sdk,
    debug_meta: evento.debug_meta, // liga a pilha aos mapas do código enviados no build
    tags: limparEtiquetas(evento.tags),
    fingerprint: evento.fingerprint?.map(limparTexto), // junta avisos iguais em um só item
    exception: evento.exception?.values && { values: evento.exception.values.map(limparExcecao) },
  };
}

/** Opções comuns aos dois SDKs. Na versão 11 tudo isto vem ligado por padrão. */
export const SEM_COLETA = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};
