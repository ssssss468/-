import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const repo = fileURLToPath(new URL('../', import.meta.url));
  const cacheDir = repo + 'node_modules/.vite-customer-' + mode;
  if (mode !== 'work-integration') return { cacheDir };
  const env = loadEnv(mode, repo, ['CLIENT_BASE_PATH', 'SERVER_PORT']);
  const appPath = (env.CLIENT_BASE_PATH || '').replace(/\/+$/, '');
  return {
    cacheDir,
    server: {
      proxy: {
        '/api/customer': {
          target: 'http://localhost:' + (env.SERVER_PORT || '3097'),
          rewrite: (path) => appPath + path.replace(/^\/api\/customer/, '/customer-api'),
        },
      },
    },
  };
});
