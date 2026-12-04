// Cloudflare Turnstile no primeiro voto (PLANO D7, D21). O script só carrega quando é preciso.
// Sem VITE_TURNSTILE_SITE_KEY, usa a chave pública de teste do Cloudflare (sempre aprova); em produção,
// o servidor com a chave secreta real recusa esse token, então a chave do site precisa estar configurada.

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const CHAVE_TESTE = '1x00000000000000000000AA';

type OpcoesWidget = {
  sitekey: string;
  callback: (token: string) => void;
  'error-callback'?: () => void;
  'expired-callback'?: () => void;
  language?: string;
  theme?: 'light' | 'dark' | 'auto';
};
type Turnstile = {
  render: (el: HTMLElement, opcoes: OpcoesWidget) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let carregando: Promise<Turnstile> | null = null;

export function chaveDoSite(): string {
  const chave = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
  if (!chave && import.meta.env.PROD) console.warn('[jogos] VITE_TURNSTILE_SITE_KEY ausente: usando a chave de teste.');
  return chave || CHAVE_TESTE;
}

function carregarScript(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (carregando) return carregando;
  carregando = new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile ausente')));
    s.onerror = () => {
      carregando = null;
      reject(new Error('turnstile não carregou'));
    };
    document.head.appendChild(s);
  });
  return carregando;
}

/** Mostra o widget dentro de `el` e devolve o token. Chame `cancelar` para remover. */
export function obterToken(el: HTMLElement): { token: Promise<string>; cancelar: () => void } {
  let id: string | null = null;
  let api: Turnstile | null = null;
  let cancelado = false;
  const token = carregarScript().then(
    (t) =>
      new Promise<string>((resolve, reject) => {
        // Cancelado antes do script carregar (diálogo fechado, StrictMode): não renderiza nada.
        if (cancelado) {
          reject(new Error('cancelado'));
          return;
        }
        api = t;
        const tema = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        id = t.render(el, {
          sitekey: chaveDoSite(),
          language: 'pt-br',
          theme: tema,
          callback: resolve,
          'error-callback': () => reject(new Error('verificação falhou')),
          'expired-callback': () => reject(new Error('verificação expirou')),
        });
      }),
  );
  return {
    token,
    cancelar: () => {
      cancelado = true;
      if (api && id) api.remove(id);
    },
  };
}
