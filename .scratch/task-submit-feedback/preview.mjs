import path from 'node:path'
import fs from 'node:fs'
import {build} from 'vite'
import tailwind from '@tailwindcss/vite'
const scratch=import.meta.dirname
const fake=path.join(scratch,'fake.tsx').replaceAll('\\','/')
await build({
 configFile:false,cacheDir:scratch+'/cache',publicDir:false,
 plugins:[tailwind(),{name:'isolated-api',enforce:'pre',resolveId(id){
  if(id.startsWith('@lark-apaas/')||id.endsWith('/amap-checkin')||id.endsWith('/SubsystemAssociationPanel'))return fake
 }}],
 resolve:{dedupe:["react","react-dom"],alias:{'react':fs.realpathSync('node_modules/react'),'react-dom':fs.realpathSync('node_modules/react-dom'),'@shared':path.resolve('shared'),'@client':path.resolve('client'),'@':path.resolve('client/src')}},
 build:{outDir:scratch+'/preview',emptyOutDir:true,rollupOptions:{input:scratch+'/preview.tsx',output:{entryFileNames:'app.js',assetFileNames:'app.[ext]'}}}
})
