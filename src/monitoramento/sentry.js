// Parte pesada do monitoramento no navegador, baixada só no primeiro erro (ver navegador.js).
// Cliente montado à mão, sem as integrações padrão (sessões, cliques, console, gravação de tela).
// Não importe nada do site aqui: este arquivo dependeria do pacote principal e não carregaria
// justamente quando ele quebra. O que for preciso vem por parâmetro.
import {
  BrowserClient, Scope, defaultStackParser, linkedErrorsIntegration, makeFetchTransport,
} from '@sentry/browser';

export function criarRelator({ dsn, ambiente, versao, coleta, limparEvento }) {
  const cliente = new BrowserClient({
    dsn,
    environment: ambiente,
    release: versao || undefined,
    transport: makeFetchTransport,
    stackParser: defaultStackParser,
    integrations: [linkedErrorsIntegration()],
    dataCollection: coleta,
    sendClientReports: false,
    beforeSend: limparEvento,
  });
  cliente.init();
  return (erro, etiquetas) => {
    const escopo = new Scope();
    escopo.setClient(cliente);
    escopo.setTags(etiquetas);
    escopo.captureException(erro, { mechanism: { type: 'site', handled: false } });
  };
}
