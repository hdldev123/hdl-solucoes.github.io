// Vercel Routing Middleware: "porta" do CMS.
//
// /admin e /api/cms/* (exceto /api/cms/publico, usado pelo site) só existem para quem tem
// o cookie de porta. Sem ele, a resposta é um 404 igual ao de qualquer página inexistente,
// então quem varre rotas não descobre o painel. O cookie é emitido ao abrir o link secreto
// /admin/?acesso=<CMS_CHAVE_ACESSO> (compartilhado só entre os sócios). Sem a variável
// configurada, o CMS fica fechado para todos (falha fechada).
//
// Camadas seguintes (na API): lista de sócios (CMS_EMAILS_PERMITIDOS), senha com scrypt,
// verificação em duas etapas (TOTP), bloqueio por tentativas e registro de atividades.
import { next, rewrite } from '@vercel/functions';
import {
  COOKIE_PORTA, chaveConfigurada, chaveConfere, gerarPorta, portaValida, cookiePorta, lerCookieDoCabecalho,
} from './api/_lib/cms/porta.js';

export const config = {
  matcher: ['/admin', '/admin/:path*', '/api/cms/:path*'],
  runtime: 'nodejs',
};

// Reescreve para um caminho que não existe: quem responde é a própria Vercel, com o mesmo
// 404 (HTML, cabeçalhos e id de requisição) de qualquer página inexistente do site.
export const CAMINHO_INEXISTENTE = '/__nao-encontrado';

function naoEncontrado(request) {
  return rewrite(new URL(`${CAMINHO_INEXISTENTE}-${crypto.randomUUID()}`, request.url));
}

export default async function middleware(request) {
  const url = new URL(request.url);
  if (url.pathname === '/api/cms/publico') return next();

  const chave = chaveConfigurada(process.env);
  if (!chave) return naoEncontrado(request);

  const fornecida = url.searchParams.get('acesso');
  if (fornecida !== null && url.pathname.startsWith('/admin')) {
    if (!(await chaveConfere(fornecida, chave))) return naoEncontrado(request);
    // Tira a chave da URL (histórico/compartilhamento de tela) e grava o cookie de porta.
    return new Response(null, {
      status: 303,
      headers: {
        Location: '/admin/',
        'Set-Cookie': cookiePorta(await gerarPorta(chave)),
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  }

  const porta = lerCookieDoCabecalho(request.headers.get('cookie'), COOKIE_PORTA);
  if (await portaValida(porta, chave)) return next();
  return naoEncontrado(request);
}
