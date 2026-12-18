import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'vite';
const require=createRequire(import.meta.url);
require('reflect-metadata');
const {createDatabase,createBase}=require('../../../tests/subsystem-create-store.cjs');
const {SubsystemCreateService}=require('../../../dist/server/modules/service-center/subsystem-create.service.js');
const {SubsystemNumberService}=require('../../../dist/server/modules/service-center/subsystem-number.service.js');
const {SubsystemCatalogService}=require('../../../dist/server/modules/service-center/subsystem-catalog.service.js');
const base=createBase(),db=createDatabase();
const creation=new SubsystemCreateService(base,new SubsystemNumberService(db),db);
const catalog=new SubsystemCatalogService(base);
const dir=import.meta.dirname,root=path.resolve(dir,'../../..');
const boundary=path.join(dir,'boundary.tsx').replaceAll('\\','/');
const requests=[];
let failOptions=false,loseResponse=false;
await build({
 configFile:false,publicDir:false,logLevel:'error',cacheDir:dir+'/cache',
 resolve:{alias:{'@/inspector.dev.css':dir+'/empty.css','@shared':root+'/shared','@client':root+'/client','@':root+'/client/src'}},
 plugins:[{name:'isolated-platform',enforce:'pre',resolveId(id){
  if(id.startsWith('@lark-apaas/')&&!id.endsWith('.css')||id.endsWith('/RecordEditor'))return boundary;
 }}],
 build:{outDir:dir+'/build',emptyOutDir:true,cssCodeSplit:false,rollupOptions:{input:dir+'/main.tsx',output:{entryFileNames:'app.js',assetFileNames:'app.[ext]',codeSplitting:false}}},
});
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const send=(value,status=200)=>{res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(value));};
 try{
  if(url.pathname==='/app.js'||url.pathname==='/app.css'){
   res.setHeader('content-type',url.pathname.endsWith('.js')?'text/javascript':'text/css');
   return res.end(fs.readFileSync(dir+'/build'+url.pathname));
  }
  if(url.pathname==='/qa/state')return send({requests,writes:base.calls.filter(c=>c.operation==='create'),records:[...base.rows.values()].filter(r=>r.record_id!=='recProject')});
  if(url.pathname==='/qa/fail-options'){failOptions=true;return send({ok:true});}
  if(url.pathname==='/qa/lose-response'){loseResponse=true;return send({ok:true});}
  if(url.pathname.startsWith('/api/')){
   let text='';for await(const chunk of req)text+=chunk;
   const body=text?JSON.parse(text):undefined;
   requests.push({method:req.method,path:url.pathname,query:Object.fromEntries(url.searchParams),body});
   if(url.pathname.endsWith('/options')||url.pathname.endsWith('/create-options')){
    if(failOptions){failOptions=false;return send({error:{message:'隔离项目读取失败，请重试'}},503);}
    return send(await creation.options(Object.fromEntries(url.searchParams)));
   }
   if(req.method==='POST'){
    const {revision,...draft}=body;
    if(url.pathname.endsWith('/create-subsystem')&&(revision!==7||draft.projectId!=='recProject'))return send({error:{message:'本单项目或版本错误'}},409);
    const saved=await creation.create(draft,'isolated-admin');
    if(loseResponse){loseResponse=false;return send({error:{message:'隔离保存响应丢失，请重试核对'}},502);}
    return send(saved);
   }
   return send(await catalog.list({...Object.fromEntries(url.searchParams),demo:false}));
  }
  res.setHeader('content-type','text/html;charset=utf-8');
  res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><title>创建子系统样式隔离验证</title><div id="root"></div><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script>');
 }catch(error){send({error:{message:error.message}},error.getStatus?.()??500);}
}).listen(5298,'127.0.0.1',()=>console.log('Subsystem dialog style fixture http://127.0.0.1:5298'));
