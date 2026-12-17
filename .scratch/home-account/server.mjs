import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {build} from 'vite';
const dir=import.meta.dirname,root=path.resolve(dir,'../..');
await build({configFile:false,publicDir:false,logLevel:'error',cacheDir:dir+'/cache',resolve:{alias:{'@/inspector.dev.css':root+'/node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css','@client':root+'/client','@shared':root+'/shared','@':root+'/client/src'}},plugins:[{name:'isolate',enforce:'pre',resolveId(id){if(id.startsWith('@lark-apaas/')&&!id.endsWith('.css'))return dir+'/boundary.tsx';}}],build:{outDir:dir+'/build',emptyOutDir:true,cssCodeSplit:false,rollupOptions:{input:dir+'/entry.tsx',output:{entryFileNames:'app.js',assetFileNames:'app.[ext]',codeSplitting:false}}}});
let signedIn=true,denyLogout=false,traffic=[];
http.createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost');let data='';for await(const c of req)data+=c;const body=data?JSON.parse(data):null;const send=(v,status=200)=>{res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(v));};
if(u.pathname==='/qa/reset'){signedIn=true;denyLogout=false;traffic=[];return send(true);}
if(u.pathname==='/qa/deny'){denyLogout=true;return send(true);}
if(u.pathname==='/qa/state')return send({signedIn,traffic});
if(u.pathname.startsWith('/api/')){traffic.push({path:u.pathname,method:req.method,body});
if(u.pathname.endsWith('/session'))return send({enabled:true,authenticated:signedIn});
if(u.pathname.endsWith('/logout')){if(denyLogout){denyLogout=false;return send({message:'隔离退出失败'},503);}signedIn=false;return send({authenticated:false});}
if(u.pathname.endsWith('/login')){if(body.code!=='0123')return send({message:'验证码有误'},401);signedIn=true;return send({authenticated:true});}
if(u.pathname.endsWith('/send'))return send({retryAfterSeconds:60,message:'隔离验证码已发送'});
if(u.pathname.endsWith('/context'))return send({canManage:true});return send({});}
if(u.pathname==='/app.js'||u.pathname==='/app.css'){res.setHeader('content-type',u.pathname.endsWith('.js')?'text/javascript':'text/css');return res.end(fs.readFileSync(dir+'/build'+u.pathname));}
res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script>');
}).listen(5301,'127.0.0.1',()=>console.log('Home account http://127.0.0.1:5301'));
