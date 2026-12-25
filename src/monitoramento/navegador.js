// Avisa o Sentry quando uma página do site quebra. O SDK só é baixado no primeiro erro: quem navega
// sem erro não baixa nada a mais nem fala com o Sentry. Sem DSN, não faz nada. Ver README.md.
import { SEM_COLETA, limparEvento, limparUrl } from './limpar.js';

export const MAX_POR_PAGINA = 5;

const EXTENSAO = /(?:chrome|moz|safari-web|safari)-extension:\/\//;
// Falha de rede do visitante (sem conexão, aba fechada no meio). Não casa com "Failed to fetch
// dynamically imported module", que é uma parte do site que não carregou.
const REDE = /^(?:Failed to fetch|Load failed)(?: \(.+\))?$|^NetworkError when attempting to fetch resource\.?$/;

/** Erros que não são do site: extensões, rede do visitante e requisições canceladas. */
export function deveIgnorar(erro) {
  if (erro.name === 'AbortError') return true;
  if (REDE.test(erro.message)) return true;
  if (/^ResizeObserver loop/.test(erro.message)) return true;
  return EXTENSAO.test(erro.stack || '');
}

function paraErro(motivo) {
  // DOMException e erros de outra janela não passam em instanceof Error.
  if (motivo && typeof motivo === 'object' && typeof motivo.message === 'string') return motivo;
  // Objeto qualquer pode ter dado do visitante: só o tipo é enviado.
  return new Error(typeof motivo === 'string' ? motivo : `Promessa rejeitada sem erro (${typeof motivo})`);
}

/**
 * @param {{ dsn: string, ambiente: string, versao: string }} config
 * @param {{ janela?: any, carregar?: () => Promise<{ criarRelator: Function }> }} [deps] só para os testes
 */
export function iniciarMonitoramento(config, { janela = window, carregar = () => import('./sentry.js') } = {}) {
  if (!config.dsn) return;
  const vistos = new Set();
  let relator;

  const relatar = async (motivo) => {
    try {
      const erro = paraErro(motivo);
      const chave = `${erro.name}: ${erro.message}`;
      if (vistos.has(chave) || vistos.size >= MAX_POR_PAGINA || deveIgnorar(erro)) return;
      vistos.add(chave);
      const pagina = limparUrl(janela.location.pathname);
      relator ||= carregar().then((m) => m.criarRelator({ ...config, coleta: SEM_COLETA, limparEvento }));
      (await relator)(erro, { parte: 'navegador', pagina });
    } catch {
      relator = undefined; // o SDK não carregou: tenta de novo no próximo erro, sem gerar outro
    }
  };

  // Sem `error` é "Script error." de outro domínio, que não traz informação útil.
  janela.addEventListener('error', (e) => { if (e.error) relatar(e.error); });
  janela.addEventListener('unhandledrejection', (e) => { relatar(e.reason); });
}
