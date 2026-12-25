// Função única das rotas pequenas do Caderno (curtir, denunciar e interações) e do formulário de contato do site.
// Existe para caber no limite de 12 funções do plano Hobby da Vercel (junto com a função dos jogos).
// As URLs não mudam: /api/caderno/curtir, /denunciar, /interacoes e /contato.
// Os arquivos estáticos irmãos (agendador, comentarios, newsletter…, resumo, voz) têm precedência
// sobre a rota dinâmica api/caderno/[rota].js, então continuam sendo funções próprias.
import { criarHandler, responder } from '../http.js';
import { rota as curtir } from './curtir.js';
import { rota as denunciar } from './denunciar.js';
import { rota as interacoes } from './interacoes.js';
import { rota as contato } from './contato.js';

export const ROTAS_CADERNO = { curtir, denunciar, interacoes, contato };

// A rota vem só do caminho (/api/caderno/{rota}), nunca de ?rota=…, como no CMS.
export function nomeDaRota(req) {
  try {
    const m = /^\/api\/caderno\/([a-z-]+)\/?$/.exec(new URL(req.url || '/', 'http://x').pathname);
    return m ? m[1] : '';
  } catch {
    return '';
  }
}

/** deps (testes): os mesmos de criarHandler — { redis, fetchFn, agora }. */
export function criarHandlerCaderno(deps = {}) {
  const handlers = Object.fromEntries(
    Object.entries(ROTAS_CADERNO).map(([nome, rota]) => [nome, criarHandler(rota, deps)]),
  );
  return async function handlerCaderno(req, res) {
    const nome = nomeDaRota(req);
    const handler = Object.hasOwn(handlers, nome) ? handlers[nome] : null;
    if (!handler) return responder(res, 404, { erro: 'Rota não encontrada.' });
    return handler(req, res);
  };
}
