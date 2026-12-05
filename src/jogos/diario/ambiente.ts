// Ambiente do navegador para o hub (docs/jogos/diario/PLANO.md, D-10). Só roda no navegador.
// A Vercel expõe VITE_VERCEL_ENV quando "Automatically expose System Environment Variables" está ligado.
// Sem a variável num build, vale produção (falha fechada).
import type { Ambiente } from './visibilidade.js';

export function ambienteDoNavegador(): Ambiente {
  if (import.meta.env.DEV) return 'local';
  const env = import.meta.env.VITE_VERCEL_ENV as string | undefined;
  if (env === 'preview') return 'previa';
  if (env === 'development') return 'local';
  return 'producao';
}
