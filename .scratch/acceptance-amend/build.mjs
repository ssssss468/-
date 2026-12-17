import path from 'node:path';
import { build } from 'vite';
import tailwind from '@tailwindcss/vite';
const dir = import.meta.dirname;
await build({
  configFile: false, publicDir: false, logLevel: 'error', cacheDir: dir + '/cache',
  plugins: [tailwind(), {
    name: 'isolated-storage-and-context', enforce: 'pre',
    resolveId(id) {
      if (/(DebuggingExecutionPanel|ConstructionExecutionPanel|BriefingPanel|WorkInfoDetails)$/.test(id)) return '\0unused';
      if (id.endsWith('/employee-auth/employee-upload')) return '\0upload';
      if (id.startsWith('@lark-apaas/') && !id.endsWith('.css') || id.endsWith('/amap-checkin'))
        return path.resolve('.scratch/acceptance-style/boundary.tsx');
    },
    load(id) {
      if (id === '\0unused') return 'export default function Child(){return null;}';
      if (id === '\0upload') return `export async function uploadEmployeeAwareFile(file,path){
        const response=await fetch('/attachment/'+encodeURIComponent(path),{method:'PUT',body:file});
        if(!response.ok)throw Error('上传失败');
        return {error:null,data:{download_url:location.origin+'/attachment/'+encodeURIComponent(path),file_path:path}};}`;
    },
  }],
  resolve: { alias: {
    '@/inspector.dev.css': path.resolve('node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
    '@shared': path.resolve('shared'), '@client': path.resolve('client'), '@': path.resolve('client/src'),
  } },
  build: { outDir: dir + '/preview', emptyOutDir: true, cssCodeSplit: false,
    rollupOptions: { input: dir + '/preview.tsx', output: { entryFileNames: 'app.js', assetFileNames: 'app.[ext]' } } },
});
