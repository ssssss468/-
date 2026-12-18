import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
const qa = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(qa, '../../..');
await build({
  configFile: false, root: qa, publicDir: false,
  resolve: { alias: [
    { find: '@/inspector.dev.css', replacement: path.join(qa, 'inspector-empty.css') },
    { find: '@lark-apaas/client-toolkit/utils/getAxiosForBackend', replacement: path.join(qa, 'sdk-http.ts') },
    { find: '@client', replacement: path.join(root, 'client') },
    { find: '@shared', replacement: path.join(root, 'shared') },
    { find: '@', replacement: path.join(root, 'client/src') },
  ] },
  css: { postcss: path.join(root, 'postcss.config.cjs') },
  esbuild: { jsx: 'automatic' },
  build: { outDir: path.join(qa, 'public'), emptyOutDir: true, rollupOptions: { input: path.join(qa, 'index.html') } },
});
