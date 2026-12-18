import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import fixtures from '../../../scripts/check-debugging-inspection-service.cjs';
const dir=import.meta.dirname;
const current=fixtures.fixture({debugMode:'onsite',needConstruction:false,state:{appointmentAt:fixtures.now}});
current.fieldDoc.values.subsystemIds=[];
current.fieldDoc.subsystems=[];
current.row.status='pending_subsystem';
current.service.readinessService={
  inspect:async()=>({ready:false,status:'pending_subsystem',reasons:['请先关联子系统'],protected:false,preserved:false}),
  requireReady:async()=>{throw Error('请先关联子系统');},
};
const boundary=path.resolve('.scratch/debug-visit-records/qa/boundary.tsx').replaceAll('\\','/');
const result=await build({configFile:false,publicDir:false,logLevel:'error',
  plugins:[{name:'isolated-platform',enforce:'pre',resolveId(id){
    if(id.startsWith('@lark-apaas/')||id.endsWith('/amap-checkin')||id.endsWith('/business-ui/user-display'))return boundary;
  }}],
  resolve:{alias:{'@shared':path.resolve('shared'),'@client':path.resolve('client'),'@':path.resolve('client/src')}},
  build:{write:false,rollupOptions:{input:dir+'/panel.tsx'}}});
const js=result.output.find(file=>file.isEntry).code;
const attachments=new Map();
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const send=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(data));};
  try{
    if(url.pathname.startsWith('/attachment/')){
      if(req.method==='PUT'){const parts=[];for await(const chunk of req)parts.push(chunk);attachments.set(url.pathname,Buffer.concat(parts));return res.end();}
      return res.end(attachments.get(url.pathname));
    }
    if(url.pathname==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(js);}
    if(url.pathname==='/api/fixture/state')return send({doc:await current.get(),snapshots:current.snapshots,attachments:[...attachments.keys()]});
    if(url.pathname.includes('subsystem-association'))return send({ticketId:'order-1',revision:current.row.deliveryRevision,canEdit:false,lockedReason:'隔离目录边界',selected:[],items:[],hasMore:false});
    if(url.pathname.includes('/debugging/')){
      if(req.method==='GET')return send(await current.get());
      let text='';for await(const chunk of req)text+=chunk;
      return send(await current.send(JSON.parse(text)));
    }
    res.setHeader('content-type','text/html;charset=utf-8');
    res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/app.js"></script>');
  }catch(error){send({message:error.message},error.status??400);}
}).listen(5287,'127.0.0.1',()=>console.log('Preparation UI with real service http://127.0.0.1:5287'));
