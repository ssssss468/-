import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
import {build} from 'vite';
const require=createRequire(import.meta.url);
const {fixture:debugFixture,completed}=require('../../../scripts/check-debugging-inspection-service.cjs');
const {fixture,id}=require('./acceptance-fixture.cjs');
const dir=import.meta.dirname;
const built=await build({
  configFile:false,publicDir:false,logLevel:'error',
  plugins:[{name:'isolated-boundaries',enforce:'pre',resolveId(source) {
    if(source.startsWith('@lark-apaas/'))return path.join(dir,'boundary.tsx').replaceAll('\\','/');
    if(['./components/BriefingPanel','./components/WorkInfoDetails','../ticket-detail/ConstructionExecutionPanel','./components/DebuggingExecutionPanel'].includes(source))
      return path.join(dir,'task-boundary.tsx').replaceAll('\\','/');
  }}],
  resolve:{alias:{'@shared':path.resolve('shared'),'@client':path.resolve('client'),'@':path.resolve('client/src')}},
  build:{write:false,rollupOptions:{input:path.join(dir,'panel.tsx')}}
});
const js=built.output.find(item=>item.isEntry).code;
let acceptance,debug,mode,uploads=[],traffic=[],forcedConflict=false,failReads=false;
function reset(next='normal') {
  mode=next;uploads=[];traffic=[];forcedConflict=false;failReads=false;
  acceptance=fixture({node:'debugging',status:'pending_debugging'});
  debug=debugFixture({needConstruction:false,state:{...completed(),customerToken:'fixed-token'},executionStaffType:'provider_engineer'});
}
reset();
function work() {
  return {id,ticketNo:'SC-UNIT',projectName:'隔离核查项目',serviceAddress:'隔离地址',createdAt:'2026-12-16T00:00:00Z',
    tasks:[{id:'construction',label:'施工执行',complete:false},{id:'debugging',label:'调试任务',complete:false},{id:'acceptance',label:'验收任务',complete:false}],
    context:{id,title:'隔离核查工单',ticketNo:'SC-UNIT',ticketType:'delivery',status:'pending_debugging',currentNode:'debugging',logs:[],execRecords:[]}};
}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),p=url.pathname;
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const bytes=Buffer.concat(chunks);
  const send=(data,status=200)=>{
    if(p.startsWith('/api/'))traffic.push({method:req.method,path:p,status});
    res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(data));
  };
  try {
    if(p==='/qa/reset'){reset(url.searchParams.get('mode')||'normal');return send(true);}
    if(p==='/qa/state')return send({row:acceptance.row,uploads,traffic,debug:{row:debug.row,state:debug.state}});
    if(p==='/qa/bump'){acceptance.row.deliveryRevision++;return send(true);}
    if(p==='/qa/conflict'){forcedConflict=true;return send(true);}
    if(p==='/qa/fail-reads'){failReads=url.searchParams.get('value')!=='false';return send(true);}
    if(p==='/qa/transition'){
      await acceptance.acceptance.enqueue(acceptance.db,id,await acceptance.acceptance.plan(id),'isolated');
      acceptance.row.currentNode='acceptance';acceptance.row.status='pending_acceptance';return send(true);
    }
    if(p==='/qa/debug-receipt'){await debug.send({action:'receipt'});return send(true);}
    if(p==='/qa/debug-return'){await debug.service.command(debug.row.id,{action:'review',revision:debug.row.deliveryRevision,approve:false,note:'补齐资料'},'reviewer',true);return send(true);}
    if(p==='/qa/upload'){
      const name=url.searchParams.get('name');
      if(name==='bad.txt')return send({message:'隔离第二份失败'},500);
      if(name==='slow.txt')await new Promise(resolve=>setTimeout(resolve,1200));
      uploads.push({name,bytes:bytes.toString()});return send(true);
    }
    if(p.startsWith('/api/delivery-migrated/debugging/customer/'))
      return send(await debug.service.customer(debug.row.id,p.split('/').at(-1),req.method==='POST'?'customer':undefined));
    if(p.startsWith('/api/delivery-migrated/acceptance/')){
      if(req.method==='GET'&&failReads)return send({message:'当前身份无权限'},403);
      const body=bytes.length?JSON.parse(bytes):null;
      if(req.method==='POST'&&forcedConflict){forcedConflict=false;acceptance.row.deliveryRevision++;}
      return send(req.method==='GET'?await acceptance.acceptance.get(id,'1879439246345450',p.includes('/manager/')):await acceptance.acceptance.command(id,body,'1879439246345450'));
    }
    if(p==='/api/delivery-migrated/mobile-work/context')return send({userId:'1879439246345450',staffId:'worker',staffName:'隔离执行人',canManage:false});
    if(p==='/api/delivery-migrated/mobile-work')return send([work()]);
    if(p.startsWith('/api/delivery-migrated/mobile-work/')){
      if(mode==='denied'||mode==='aftersales')return send({message:'仅本人任务可访问'},403);
      return send(work());
    }
    if(p==='/api/delivery-migrated/archive/staffs')return send({items:[]});
    if(p==='/api/delivery-migrated/briefing/identity')return send({staffId:'worker'});
    if(p.startsWith('/api/')){
      if(p.includes('/tickets/')||p.includes('/ticket/'))return send({...work().context,ticketType:mode==='aftersales'?'aftersales':'delivery'});
      return send([]);
    }
    if(p==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(js);}
    res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta charset="utf-8"><div id="root"></div><script type="module" src="/app.js"></script>');
  } catch(error) {send({message:error.message},error.getStatus?.()??error.status??400);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
fs.writeFileSync(path.join(dir,'origin.json'),JSON.stringify({origin}));
console.log('Isolated real-component HTTP fixture',origin);
