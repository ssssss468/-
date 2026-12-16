import path from 'node:path';
import {build} from 'vite';
import tailwind from '@tailwindcss/vite';
const scratch=import.meta.dirname;
const boundary=path.join(scratch,'preview-boundaries.tsx').replaceAll('\\','/');
await build({
  configFile:false,cacheDir:scratch+'/cache',publicDir:false,
  plugins:[tailwind(),{name:'isolated-external-boundaries',enforce:'pre',resolveId(id){
    if(id.startsWith('@lark-apaas/')||id.endsWith('/amap-checkin')||id.endsWith('/business-ui/user-display'))return boundary;
  }}],
  resolve:{alias:{'@shared':path.resolve('shared'),'@client':path.resolve('client'),'@':path.resolve('client/src')}},
  build:{outDir:scratch+'/preview',emptyOutDir:true,rollupOptions:{input:scratch+'/preview.tsx',
    output:{entryFileNames:'app.js',assetFileNames:'app.[ext]'}}},
});
