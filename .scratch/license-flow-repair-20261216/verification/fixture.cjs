const path=require('node:path'),fs=require('node:fs'),http=require('node:http');
const root=path.resolve(__dirname,'../../..');
require(path.join(root,'scripts/register-server-ts.cjs'));
const {build}=require('vite');
const {licenseAuthorizationError}=require(path.join(root,'shared/delivery-source/license-authorization.ts'));
const port=18849;
let state,stored=new Map();
function reset(scenario='normal'){
 stored=new Map();state={scenario,saves:0,rejected:0,uploads:0,detail:{id:'fixture-'+scenario,license_code:'FIXTURE-'+scenario,project_name:'隔离授权验证 '+scenario,apply_type_code:scenario==='platform'?2:0,software_type_code:scenario==='mqtt'?2:0,apply_status_code:1,audit_status:3,handel_license_status:true,channel_result:scenario==='mqtt'?[{channel_id:'ch-1',channel_name:'入口一',channel_mac:'AA-BB-CC-01'},{channel_id:'ch-2',channel_name:'出口二',channel_mac:'AA-BB-CC-02'}]:[]}};
 if(scenario==='legacy'){
 const file={name:'历史真实结果形状.dat',url:`http://127.0.0.1:${port}/stored?path=legacy`,filePath:'software-licenses/tester/legacy.dat',size:22};stored.set('legacy',Buffer.from('controlled legacy file'));
 Object.assign(state.detail,{apply_status_code:3,authorization_result:{requestId:'legacy-fixture-only',kind:'file',files:[file],channels:[],explanation:'历史结果受控回读',completedAt:'2026-12-16T08:00:00.000Z',operatorName:'隔离办理人',operatorId:'tester'}});
 }
}
reset();
const entry=`import React from 'react';import{createRoot}from'react-dom/client';import LicensePage from '@client/src/delivery/legacy/pages/licenses/LicensePage';import 'antd/dist/reset.css';createRoot(document.getElementById('root')).render(<LicensePage/>);`;
async function main(){
 const fixture=path.join(__dirname,'controlled-entry.tsx');
 const bundle=await build({root,configFile:false,logLevel:'error',publicDir:false,resolve:{alias:{'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},plugins:[{name:'controlled-license-sdk',enforce:'pre',resolveId(name){if(name==='controlled-entry.tsx')return fixture;if(name.startsWith('@lark-apaas/'))return '\0controlled-license-sdk';},load(id){if(id===fixture)return entry;if(id==='\0controlled-license-sdk')return `import React from 'react';async function call(url,data,method='POST'){const r=await fetch(url,{method,headers:{'content-type':'application/json'},body:method==='GET'?undefined:JSON.stringify(data)});const body=await r.json();if(!r.ok)throw {response:{data:body}};return {data:body};}export const axiosForBackend={get:url=>call(url,null,'GET'),post:(url,data)=>call(url,data)};export const UniversalLink=({to,children,...p})=>React.createElement('a',{href:to,...p},children);export const getDefaultBucketId=()=> 'memory-only';export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file,options)=>{const r=await fetch('/upload',{method:'POST',headers:{'x-file-path':encodeURIComponent(options.filePath)},body:file});return {error:null,data:await r.json()};}})}});`;}}],build:{write:false,cssCodeSplit:false,rollupOptions:{input:'controlled-entry.tsx'}}});
 const js=bundle.output.find(o=>o.isEntry).code,css=bundle.output.filter(o=>o.type==='asset'&&o.fileName.endsWith('.css')).map(o=>o.source).join('\n');
 const server=http.createServer(async(req,res)=>{const url=new URL(req.url,`http://127.0.0.1:${port}`);res.setHeader('content-type','application/json;charset=utf-8');try{
 if(url.pathname==='/app.js'){res.setHeader('content-type','text/javascript');res.end(js);return;}
 if(url.pathname==='/style.css'){res.setHeader('content-type','text/css');res.end(css);return;}
 if(url.pathname==='/fixture/reset'){reset(url.searchParams.get('scenario')||'normal');res.end(JSON.stringify(state));return;}
 if(url.pathname==='/fixture/state'){res.end(JSON.stringify(state));return;}
 if(url.pathname==='/stored'){res.setHeader('content-type','application/octet-stream');res.end(stored.get(url.searchParams.get('path'))||'');return;}
 let buf=Buffer.alloc(0);for await(const c of req)buf=Buffer.concat([buf,c]);
 if(url.pathname==='/upload'){const p=decodeURIComponent(req.headers['x-file-path']);stored.set(p,buf);state.uploads++;res.end(JSON.stringify({file_path:p,download_url:`http://127.0.0.1:${port}/stored?path=${encodeURIComponent(p)}`}));return;}
 if(url.pathname.endsWith('/configuration')){res.end(JSON.stringify({readConfigured:true,writeConfigured:true,message:'隔离组件验收，接口与存储均为内存模拟'}));return;}
 if(url.pathname.endsWith('/upload-context')){res.end(JSON.stringify({prefix:'software-licenses/tester/'}));return;}
 if(url.pathname.endsWith('/list')){res.end(JSON.stringify({data:{items:[state.detail],total:1}}));return;}
 if(url.pathname.endsWith('/detail')){res.end(JSON.stringify({data:{license_data:state.detail}}));return;}
 if(url.pathname.endsWith('/authorization-result')){const p=JSON.parse(buf);const error=licenseAuthorizationError(p,state.detail,state.detail.apply_type_code,state.detail.software_type_code);if(error){state.rejected++;res.statusCode=400;res.end(JSON.stringify({message:error}));return;}state.saves++;state.lastRequest=p;state.detail.apply_status_code=3;state.detail.authorization_result={requestId:p.request_id,kind:state.scenario==='platform'?'platform':state.scenario==='mqtt'?'channels':'file',files:p.file_list,channels:p.channel_result,explanation:p.explain,completedAt:new Date().toISOString(),operatorName:'隔离办理人',operatorId:'tester'};res.end(JSON.stringify({code:0}));return;}
 if(url.pathname.startsWith('/api/')){res.statusCode=404;res.end(JSON.stringify({message:'unmocked boundary '+url.pathname}));return;}
 res.setHeader('content-type','text/html;charset=utf-8');res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><style>body{padding:20px}h1{font-size:24px}.space-y-4>*+*{margin-top:16px}.space-y-2>*+*{margin-top:8px}label.block{display:block}input[type=file]{display:block;padding:8px}.ant-modal-body section{padding:8px}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
 }catch(e){res.statusCode=500;res.end(JSON.stringify({message:String(e)}));}});
 server.listen(port,'127.0.0.1',()=>console.log('Controlled actual LicensePage fixture ready http://127.0.0.1:'+port));
}main().catch(e=>{console.error(e);process.exitCode=1});
