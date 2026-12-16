import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import tailwind from '@tailwindcss/vite';

const scratch = import.meta.dirname;
await build({
  configFile: false,
  publicDir: false,
  cacheDir: scratch + '/search-select-cache',
  plugins: [tailwind(), {
    name: 'isolate-boundaries',
    enforce: 'pre',
    resolveId(id) {
      if (id.startsWith('@lark-apaas/') || id.endsWith('/amap-checkin')) return path.resolve(scratch, '../assist-two-stage/fake.tsx');
    },
  }],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      react: fs.realpathSync('node_modules/react'),
      'react-dom': fs.realpathSync('node_modules/react-dom'),
      '@client': path.resolve('client'),
      '@shared': path.resolve('shared'),
      '@': path.resolve('client/src'),
    },
  },
  build: {
    outDir: scratch + '/search-select-preview',
    emptyOutDir: true,
    rollupOptions: {
      input: scratch + '/search-select-preview.tsx',
      output: { entryFileNames: 'app.js', assetFileNames: 'app.[ext]' },
    },
  },
});
