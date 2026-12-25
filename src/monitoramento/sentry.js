// Parte pesada do monitoramento no navegador, baixada só no primeiro erro (ver navegador.js).
// Cliente montado à mão, sem as integrações padrão (sessões, cliques, console, gravação de tela).
// Só importe aqui o que o resto do site não usa: arquivo em comum iria para o pacote principal, e o
// aviso não carregaria justamente quando ele quebra.
import {
  BrowserClient, Scope, defaultStackParser, linkedErrorsIntegration, makeFetchTransport,
} from '@sentry/browser';
import { prepararEvento } from './avisos.js';
import { SEM_COLETA } from './limpar.js';

/** @param {typeof fetch} buscar fetch original, sem a observação feita em navegador.js */
export function criarRelator({ dsn, ambiente, versao }, buscar) {
  const cliente = new BrowserClient({
    dsn,
    environment: ambiente,
    release: versao || undefined,
    transport: (opcoes) => makeFetchTransport(opcoes, buscar),
    stackParser: defaultStackParser,
    integrations: [linkedErrorsIntegration()],
    dataCollection: SEM_COLETA,
    sendClientReports: false,
    beforeSend: prepararEvento,
  });
  cliente.init();
  return (erro, { etiquetas, nivel, grupo }) => {
    const escopo = new Scope();
    escopo.setClient(cliente);
    escopo.setTags(etiquetas);
    escopo.setLevel(nivel);
    if (grupo) escopo.setFingerprint(grupo);
    escopo.captureException(erro, { mechanism: { type: 'site', handled: false } });
  };
}
