const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'../..');
const file=path.join(root,'scripts/check-construction-checklist-service.cjs');
const mod=new Module(file,module);
mod.paths=Module._nodeModulePaths(root);
mod._compile(fs.readFileSync(file,'utf8').split('(async () => {')[0]
  +'\nmodule.exports={harness,construction};',file);
const NativeDate=Date;
let current, clock='2026-12-16T09:00:00+08:00', failNext=false;
function reset(){
  current=mod.exports.harness(false);
  clock='2026-12-16T09:00:00+08:00';failNext=false;
}
async function command(body){
  if(failNext){failNext=false;throw Error('隔离模拟保存失败，请重试');}
  global.Date=class extends NativeDate {
    constructor(...args){super(...(args.length?args:[clock]));}
    static now(){return new NativeDate(clock).valueOf();}
  };
  try{return await current.service.command(current.row.id,body,'worker');}
  finally{global.Date=NativeDate;}
}
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
reset();
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1:5284');let body;
    if(req.method!=='GET'){let text='';for await(const chunk of req)text+=chunk;body=JSON.parse(text||'{}');}
    if(url.pathname==='/api/fixture/reset'){reset();return json(res,200,{ok:true});}
    if(url.pathname==='/api/fixture/control'){
      if(body.clock)clock=body.clock;if(body.failNext)failNext=true;
      return json(res,200,{clock,failNext});
    }
    if(url.pathname==='/api/fixture/state')return json(res,200,{...await current.service.get(current.row.id),writes:current.writes.length,status:current.row.status});
    if(url.pathname.startsWith('/api/delivery-migrated/construction/')){
      if(req.method==='GET')return json(res,200,await current.service.get(current.row.id));
      return json(res,200,await command(body));
    }
    if(url.pathname==='/app.js'||url.pathname==='/app.css'){
      res.setHeader('content-type',url.pathname.endsWith('.js')?'text/javascript':'text/css');
      return res.end(fs.readFileSync(path.join(__dirname,'preview',url.pathname.slice(1))));
    }
    if(url.pathname==='/attachment.png'){res.setHeader('content-type','image/png');return res.end(fs.readFileSync(path.join(root,'.scratch/process-checklist-only/attachment.png')));}
    res.setHeader('content-type','text/html; charset=utf-8');
    res.end('<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>');
  }catch(error){json(res,/刷新/.test(error.message)?409:400,{message:error.message});}
}).listen(5284,'127.0.0.1',()=>console.log('real construction service preview on 5284'));
