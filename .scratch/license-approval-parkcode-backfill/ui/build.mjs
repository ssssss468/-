import fs from 'node:fs';
import path from 'node:path';
import {build} from 'vite';
import tailwind from '@tailwindcss/vite';
const scratch = import.meta.dirname;
await build({configFile: false, publicDir: false, cacheDir: scratch + '/cache',
  plugins: [tailwind(), {name: 'isolate-api', enforce: 'pre', resolveId(id) {
    if (id.startsWith('@lark-apaas/') || id.includes('/business-ui/user-display') ||
      ['./LicenseCreateForm', './LicenseAuthorizationForm', './DeliveryProviderTransferFields', './DeliveryLocationPicker'].includes(id)) return scratch + '/fake.tsx';
  }}],
  resolve: {dedupe: ['react', 'react-dom'], alias: {react: fs.realpathSync('node_modules/react'),
    'react-dom': fs.realpathSync('node_modules/react-dom'), '@client': path.resolve('client'), '@shared': path.resolve('shared'), '@': path.resolve('client/src')}},
  build: {outDir: scratch + '/preview', emptyOutDir: true, rollupOptions: {input: scratch + '/preview.tsx',
    output: {entryFileNames: 'app.js', assetFileNames: 'app.[ext]'}}}});
