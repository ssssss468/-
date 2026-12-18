import path from 'node:path';
import {build} from 'vite';
import tailwind from '@tailwindcss/vite';
const scratch=import.meta.dirname;
const fake=path.join(scratch,'boundary.tsx').replaceAll('\\','/');
await build({configFile:false,cacheDir:scratch+'/cache',publicDir:false,plugins:[tailwind(),{name:'isolated-http',enforce:'pre',resolveId(id){if(/(WorkInfoDetails|DebuggingExecutionPanel|ConstructionExecutionPanel|BriefingPanel|AcceptanceExecutionPanel)$/.test(id))return '\0child';if(id.startsWith('@lark-apaas/')||id.endsWith('/amap-checkin'))return fake;},load(id){if(id==='\0child')return 'export default function Child(){return null;}';}}],resolve:{alias:{'@shared':path.resolve('shared'),'@client':path.resolve('client'),'@':path.resolve('client/src')}},build:{outDir:scratch+'/preview',emptyOutDir:true,rollupOptions:{input:scratch+'/preview.tsx',output:{entryFileNames:'app.js',assetFileNames:'app.[ext]'}}}});
