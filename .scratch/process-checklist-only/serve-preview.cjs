const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const file=path.join(__dirname,'service-regression.cjs'),mod=new Module(file,module);
mod.paths=Module._nodeModulePaths(path.resolve(__dirname,'../..'));
mod._compile(fs.readFileSync(file,'utf8').split('(async()=>{')[0]+'\nmodule.exports={createFixture};',file);
let current;
async function reset(options={}){
  current=mod.exports.createFixture(options);
  delete current.draft.files['budget:a'];delete current.draft.files['budget:b'];
  await current.fixture.send('save',current.draft);
}
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
reset({dynamic:true}).then(()=>http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1:5273');let body;
    if(req.method!=='GET'){let text='';for await(const chunk of req)text+=chunk;body=JSON.parse(text||'{}');}
    if(url.pathname==='/api/fixture/reset'){await reset(body);return json(res,200,{ok:true});}
    if(url.pathname==='/api/fixture/state')return json(res,200,{...await current.fixture.service.get(current.fixture.row.id),writes:current.fixture.writes.length});
    if(url.pathname.startsWith('/api/delivery-migrated/construction/')){
      if(req.method==='GET')return json(res,200,await current.fixture.service.get(current.fixture.row.id));
      return json(res,200,await current.fixture.service.command(current.fixture.row.id,body,'worker'));
    }
    if(url.pathname==='/app.js'||url.pathname==='/app.css'){
      res.setHeader('content-type',url.pathname.endsWith('.js')?'text/javascript':'text/css');
      return res.end(fs.readFileSync(path.join(__dirname,'preview',url.pathname.slice(1))));
    }
    if(url.pathname==='/attachment.png'){res.setHeader('content-type','image/png');return res.end(fs.readFileSync(path.join(__dirname,'attachment.png')));}
    res.setHeader('content-type','text/html; charset=utf-8');
    res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>');
  }catch(error){json(res,400,{message:error.message});}
}).listen(5273,'127.0.0.1',()=>console.log('real construction service preview ready on 5273')));
