const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {build}=require('vite');
const root=path.resolve(__dirname,'../..');
const entry=`
import React from 'react';
import {createRoot} from 'react-dom/client';
import LicensePage from '@client/src/delivery/legacy/pages/licenses/LicensePage';
import 'antd/dist/reset.css';
window.actionFixture={
 requests:[],pending:new Map(),
 finish(index,name,status=1){
  const request=this.pending.get(index);
  if(!request)throw Error('No pending request '+index);
  this.pending.delete(index);
  request.resolve({data:request.kind==='list'?{data:{items:[{
   id:'fixture-'+index,license_code:name,pro_name:name,apply_status_code:status,audit_status:0
  }],total:151}}:{}});
 },
 fail(index){
  const request=this.pending.get(index);
  if(!request)throw Error('No pending request '+index);
  this.pending.delete(index);request.reject(Error('Controlled action failure'));
 }
};
createRoot(document.getElementById('root')).render(React.createElement(LicensePage));
`;
(async()=>{
 const bundle=await build({
  root,configFile:false,publicDir:false,logLevel:'error',
  resolve:{alias:{'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},
  plugins:[{name:'license-action-boundaries',enforce:'pre',
   resolveId(source,importer){
    if(source==='license-action-fixture')return '\0license-action-fixture';
    if(source==='@lark-apaas/client-toolkit/utils/getAxiosForBackend')return '\0license-action-http';
    if(importer?.endsWith('/LicensePage.tsx')&&['./LicenseCreateForm','./LicenseAuthorizationForm','../ticket-detail/TicketAttachment'].includes(source))return '\0license-action-unused';
   },
   load(id){
    if(id==='\0license-action-fixture')return entry;
    if(id==='\0license-action-unused')return 'export const TicketAttachment=()=>null;export default ()=>null;';
    if(id==='\0license-action-http')return `
     export const axiosForBackend={
      get:async()=>({data:{readConfigured:true,createConfigured:true,message:'Isolated actions'}}),
      post:(url,body)=>new Promise((resolve,reject)=>{
       const index=window.actionFixture.requests.length,kind=url.split('/').at(-1);
       window.actionFixture.requests.push({index,url,kind,body});
       window.actionFixture.pending.set(index,{resolve,reject,kind});
      })
     };`;
   }
  }],
  build:{write:false,rollupOptions:{input:'license-action-fixture'}}
 });
 const javascript=bundle.output.find(item=>item.isEntry).code;
 const css=bundle.output.filter(item=>item.type==='asset'&&item.fileName.endsWith('.css')).map(item=>item.source).join('\n');
 const server=http.createServer((req,res)=>{
  if(req.url==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(javascript);}
  res.setHeader('content-type','text/html;charset=utf-8');
  res.end('<!doctype html><meta charset="utf-8"><style>'+css+'</style><div id="root"></div><script type="module" src="/app.js"></script>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 fs.writeFileSync(path.join(__dirname,'origin.json'),JSON.stringify({origin}));
 console.log(origin);
})().catch(error=>{console.error(error);process.exitCode=1;});
