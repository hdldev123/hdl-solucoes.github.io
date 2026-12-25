// Avisa o Sentry quando algo do site falha para o visitante. O SDK só é baixado no primeiro erro: quem
// navega sem erro não baixa nada a mais nem fala com o Sentry. Sem DSN, não faz nada. Ver README.md.
export const MAX_POR_PAGINA = 5;

const EXTENSAO = /(?:chrome|moz|safari-web|safari)-extension:\/\//;
// Falha de rede do visitante (sem conexão, aba fechada no meio). Não casa com "Failed to fetch
// dynamically imported module", que é uma parte do site que não carregou.
const REDE = /^(?:Failed to fetch|Load failed)(?: \(.+\))?$|^NetworkError when attempting to fetch resource\.?$/;
const MODULO = /dynamically imported module: (https?:\/\/\S+)/;
const MODULO_SAFARI = /^Importing a module script failed/; // não diz o arquivo: pode ser a internet do visitante

const RECURSOS = { IMG: 'Uma imagem', SCRIPT: 'Um arquivo de código', LINK: 'Um arquivo de estilo ou ícone' };
const IMAGENS_DO_PAINEL = /\.public\.blob\.vercel-storage\.com$/;

// O nome dos arquivos muda a cada publicação (Jogos-Ab12Cd34.js): sem isto, cada deploy abriria itens novos.
const semVersao = (caminho) => caminho.replace(/-[\w-]{8}(?=\.\w+$)/, '');

/** Erros que não são do site (extensões, rede do visitante, cancelamentos) ou que já saem por outro caminho. */
export function deveIgnorar(erro) {
  if (erro.name === 'AbortError') return true;
  if (REDE.test(erro.message)) return true;
  if (/^ResizeObserver loop/.test(erro.message)) return true;
  if (/^Unable to preload CSS/.test(erro.message)) return true; // a falha do próprio <link> já avisa
  return EXTENSAO.test(erro.stack || '');
}

function paraErro(motivo) {
  // DOMException e erros de outra janela não passam em instanceof Error.
  if (motivo && typeof motivo === 'object' && typeof motivo.message === 'string') return motivo;
  // Objeto qualquer pode ter dado do visitante: só o tipo é enviado.
  const texto = typeof motivo === 'string' ? motivo : `Uma operação falhou sem dizer o motivo (${typeof motivo})`;
  return Object.assign(new Error(texto), { name: 'Aviso' });
}

let relatarAtual = () => {};

/**
 * Avisa uma falha que a tela já tratou (o visitante viu uma mensagem, mas a equipe precisa saber).
 * Nunca lança. Não faz nada sem DSN.
 * @param {unknown} motivo
 * @param {{ origem?: string, nivel?: 'error' | 'warning' }} [opcoes] origem: ver LUGARES em avisos.js
 */
export function avisar(motivo, opcoes) {
  relatarAtual(motivo, opcoes);
}

/**
 * @param {{ dsn: string, ambiente: string, versao: string }} config
 * @param {{ janela?: any, carregar?: () => Promise<{ criarRelator: Function }> }} [deps] só para os testes
 */
export function iniciarMonitoramento(config, { janela = window, carregar = () => import('./sentry.js') } = {}) {
  if (!config.dsn) return;
  const buscar = janela.fetch?.bind(janela);
  const vistos = new Set();
  let relator;

  // O arquivo falta mesmo no servidor, ou foi a internet do visitante? Devolve o motivo ou null.
  // Endereço que não existe pode responder 200 com a página inicial (rewrites do vercel.json).
  const motivoDaFalta = async (url) => {
    try {
      const r = await buscar(url, { method: 'HEAD', cache: 'no-store' });
      if (r.status === 405) return null;
      if (r.status >= 400) return `HTTP ${r.status}`;
      return /text\/html/.test(r.headers.get('content-type') || '') ? 'não encontrado' : null;
    } catch {
      return null;
    }
  };

  const relatar = async (motivo, { origem, nivel = 'error', status, grupo } = {}) => {
    try {
      const pagina = janela.location.pathname;
      const erro = paraErro(motivo);
      const chave = `${erro.name}: ${erro.message}`;
      if (vistos.has(chave) || vistos.size >= MAX_POR_PAGINA || deveIgnorar(erro)) return;
      vistos.add(chave);
      const modulo = MODULO.exec(erro.message)?.[1];
      if (modulo && !await motivoDaFalta(modulo)) return;
      if (modulo) grupo = ['recurso', semVersao(new URL(modulo).pathname)];
      else if (MODULO_SAFARI.test(erro.message)) nivel = 'warning';
      // Texto puro não tem pilha própria: sem isto, falhas diferentes cairiam no mesmo item.
      else if (erro !== motivo) grupo ||= [origem || pagina, erro.message];
      relator ||= carregar().then((m) => m.criarRelator(config, buscar));
      (await relator)(erro, { etiquetas: { parte: 'navegador', pagina, origem, status }, nivel, grupo });
    } catch {
      relator = undefined; // o SDK não carregou: tenta de novo no próximo erro, sem gerar outro
    }
  };
  relatarAtual = relatar;

  const relatarRecurso = async (alvo) => {
    const endereco = alvo.currentSrc || alvo.src || alvo.href;
    // modulepreload é só adiantamento: se o arquivo faltar, o import dele avisa.
    if (!endereco || /preload/.test(alvo.rel || '')) return;
    const url = new URL(endereco, janela.location.href);
    if (url.origin !== janela.location.origin && !IMAGENS_DO_PAINEL.test(url.hostname)) return;
    const falta = await motivoDaFalta(url.href);
    if (!falta) return;
    relatar(`${RECURSOS[alvo.tagName]} do site não carregou (${falta}): ${url.pathname}`, {
      origem: 'recurso',
      nivel: alvo.tagName === 'IMG' ? 'warning' : 'error',
      grupo: ['recurso', semVersao(url.pathname)],
    });
  };

  // Resposta em JSON é da própria API, que já avisou com mais detalhe. Aqui interessa a função que
  // caiu ou estourou o tempo e não teve como avisar.
  const conferirResposta = (resposta) => {
    if (resposta.status < 500) return;
    const url = new URL(resposta.url, janela.location.href);
    if (url.origin !== janela.location.origin) return;
    const falhaVercel = resposta.headers.get('x-vercel-error');
    if (!falhaVercel && /json/.test(resposta.headers.get('content-type') || '')) return;
    const motivo = /TIMEOUT/.test(falhaVercel || '') ? 'O servidor demorou demais e foi interrompido' : 'O servidor caiu ao responder';
    relatar(`${motivo} (HTTP ${resposta.status}): ${url.pathname}`, {
      origem: 'servidor', status: resposta.status, grupo: ['servidor', url.pathname, String(resposta.status)],
    });
  };

  // Na fase de captura chegam também as falhas de imagem, script e estilo. Sem `error` e sem alvo é
  // "Script error." de outro domínio, que não traz informação útil.
  janela.addEventListener('error', (e) => {
    if (e.error) relatar(e.error);
    else if (RECURSOS[e.target?.tagName]) relatarRecurso(e.target).catch(() => {});
  }, true);
  janela.addEventListener('unhandledrejection', (e) => { relatar(e.reason); });
  // Parte do site que não baixou, mesmo quando a tela trata a falha.
  janela.addEventListener('vite:preloadError', (e) => { relatar(e.payload); });

  if (buscar) {
    janela.fetch = (...args) => {
      const pedido = buscar(...args);
      pedido.then(conferirResposta).catch(() => {}); // quem pediu continua recebendo a falha
      return pedido;
    };
  }
}
