import { createLogger, defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { sentryVitePlugin } from '@sentry/vite-plugin';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', ['SENTRY_', 'VERCEL_']);
  // Mapas do código: só com o token configurado. Vão para o Sentry e são apagados antes de publicar.
  const enviarMapas = Boolean(env.SENTRY_AUTH_TOKEN && env.SENTRY_ORG && env.SENTRY_PROJECT);

  return {
    plugins: [
      react(),
      enviarMapas && sentryVitePlugin({
        org: env.SENTRY_ORG,
        project: env.SENTRY_PROJECT,
        authToken: env.SENTRY_AUTH_TOKEN,
        telemetry: false,
        release: { create: false, finalize: false, inject: false, setCommits: false, deploy: false },
        sourcemaps: { filesToDeleteAfterUpload: ['dist/**/*.map'] },
        // Sentry fora do ar não pode impedir a publicação do site.
        errorHandler: (erro) => createLogger().warn(`[monitoramento] mapas não enviados: ${erro.message}`),
      }),
    ],
    define: {
      __MONITORAMENTO__: JSON.stringify({
        dsn: env.SENTRY_DSN ?? '',
        ambiente: env.VERCEL_ENV ?? 'local',
        versao: env.VERCEL_GIT_COMMIT_SHA ?? '',
      }),
    },
    build: { sourcemap: enviarMapas ? 'hidden' : false },
    optimizeDeps: {
      exclude: ['lucide-react'],
    },
  };
});
