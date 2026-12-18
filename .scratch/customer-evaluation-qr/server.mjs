import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'vite';
const dir=import.meta.dirname,root=path.resolve(dir,'../..');
const source=fs.readFileSync(root+'/.scratch/task-node-status/fixture.cjs','utf8');
let entry=JSON.parse(source.match(/const entry = ("(?:[^"\\]|\\.)*");/)[1]);
entry=entry.replace('window.posts=[];',`
const missing=params.has('missing');
if(scene==='construction'){
 window.doc.state.customerToken=missing?null:'a'.repeat(64);
 window.doc.state.signIn={time:at,longitude:113,latitude:23,address:'隔离地点'};
 window.doc.state.saves=[];
}
if(scene==='debugging'&&!missing){window.doc.state.customerToken='b'.repeat(48);window.doc.state.receiptAt=at;}
window.clipboardWrites=[];
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async items=>{
 if(params.has('denied'))throw new DOMException('denied','NotAllowedError');
 const blob=await items[0].getType('image/png');
 window.clipboardWrites.push({types:items[0].types,type:blob.type,size:blob.size,signature:[...new Uint8Array(await blob.arrayBuffer()).slice(0,8)]});
}}});
if(params.has('unsupported'))Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});
window.posts=[];
`);
entry=entry.replace("if(body.action==='save'){", "if(body.action==='qr'){window.doc.state.customerToken='a'.repeat(64);window.doc.revision++;}else if(body.action==='save'){");
fs.writeFileSync(dir+'/entry.tsx',entry);
const boundary=dir+'/boundary.tsx';
fs.writeFileSync(boundary,`
export const axiosForBackend=Object.assign(({method='GET',url,data})=>window.api(method,url,data),{get:(url,options)=>window.api('GET',url,null,options),post:(url,body)=>window.api('POST',url,body),put:(url,body)=>window.api('PUT',url,body)});
export const resolveAppUrl=x=>'https://example.com/app'+x,getDataloom=()=>{},getDefaultBucketId=()=>{},locateForCheckin=async()=>({});
export default ()=>null;
`);
await build({root,configFile:false,publicDir:false,logLevel:'error',cacheDir:dir+'/cache',resolve:{alias:{'@/inspector.dev.css':root+'/node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css','@client':root+'/client','@shared':root+'/shared','@':root+'/client/src'}},plugins:[{name:'isolated-api',enforce:'pre',resolveId(id){if(id.startsWith('@lark-apaas/')&&!id.endsWith('.css')||id.endsWith('/amap-checkin'))return boundary;}}],build:{outDir:dir+'/build',emptyOutDir:true,cssCodeSplit:false,rollupOptions:{input:dir+'/entry.tsx',output:{entryFileNames:'app.js',assetFileNames:'app.[ext]',codeSplitting:false}}}});
http.createServer((req,res)=>{if(req.url==='/app.js'||req.url==='/app.css'){res.setHeader('content-type',req.url.endsWith('.js')?'text/javascript':'text/css');res.end(fs.readFileSync(dir+'/build'+req.url));}else{res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><title>客户评价二维码隔离验证</title><div id="root"></div><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script>');}}).listen(5299,'127.0.0.1',()=>console.log('Customer evaluation QR fixture http://127.0.0.1:5299'));
