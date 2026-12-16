// Real DebuggingExecutionService with the repository's existing isolated persistence fixture.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'../..'),fixturePath=path.join(root,'scripts/check-debugging-inspection-service.cjs');
const source=fs.readFileSync(fixturePath,'utf8').split('(async() => {')[0];
const mod=new Module(fixturePath,module);
mod.paths=Module._nodeModulePaths(root);
mod._compile(source+'\nmodule.exports={fixture,completed,now,debugFile};',fixturePath);
const {fixture,completed,now,debugFile}=mod.exports;
let current,failAction=null;
function reset({mode='remote',signed=false,submitted=false}={}){
  current=fixture({needConstruction:false,debugMode:mode,state:{
    ...(submitted?completed():{}),appointmentAt:now,
    visits:signed?[{at:now,departedAt:null,longitude:113,latitude:23,address:'隔离持久化到访（非真实定位）',
      staffId:'11111111-1111-4111-8111-111111111111',userId:'worker',signFile:null,outAt:null,outFile:null}]:[],
    ...(submitted?{receiptAt:now,customerToken:'existing-fixed-token',customerAt:now,reviewRequired:false}:{}),
  }});
  if(submitted){current.row.currentNode='acceptance';current.row.status='pending_acceptance';}
  failAction=null;
}
reset();
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1:5267');
    let body;
    if(req.method!=='GET'){let text='';for await(const chunk of req)text+=chunk;body=JSON.parse(text||'{}');}
    if(url.pathname==='/api/fixture/reset'){reset(body);return json(res,200,{ok:true});}
    if(url.pathname==='/api/fixture/fail'){failAction=body.action;return json(res,200,{ok:true});}
    if(url.pathname==='/api/fixture/full')return json(res,200,{...await current.get(),fields:current.fieldDoc});
    if(url.pathname==='/api/fixture/state')return json(res,200,{...await current.get(),rawMode:current.fieldDoc.debugMode,snapshots:current.snapshots.length});
    if(url.pathname.includes('subsystem-association'))return json(res,200,{ticketId:'order-1',revision:current.row.deliveryRevision,
      canEdit:false,lockedReason:'隔离档案已关联',selected:current.fieldDoc.subsystems,items:[],hasMore:false});
    if(url.pathname.startsWith('/api/delivery-migrated/debugging/')){
      if(req.method==='GET')return json(res,200,await current.get());
      if(body.action===failAction){failAction=null;throw Error('隔离注入失败，请重试');}
      return json(res,200,await current.send(body));
    }
    if(url.pathname==='/app.js'||url.pathname==='/app.css'){
      res.setHeader('content-type',url.pathname.endsWith('.js')?'text/javascript':'text/css');
      return res.end(fs.readFileSync(path.join(__dirname,'preview',url.pathname.slice(1))));
    }
    if(url.pathname==='/isolated-attachment.png'){
      res.setHeader('content-type','image/png');
      return res.end(fs.readFileSync(path.join(__dirname,'isolated-attachment.png')));
    }
    res.setHeader('content-type','text/html; charset=utf-8');
    res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>');
  }catch(e){json(res,400,{message:e.message});}
}).listen(5267,'127.0.0.1',()=>console.log('isolated real service ready on 5267'));
