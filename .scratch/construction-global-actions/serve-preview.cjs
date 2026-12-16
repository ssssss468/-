const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'../..'),file=path.join(root,'.scratch/process-checklist-only/service-regression.cjs'),mod=new Module(file,module);
mod.paths=Module._nodeModulePaths(root);mod._compile(fs.readFileSync(file,'utf8').split('(async()=>{')[0]+'\nmodule.exports={createFixture};',file);
let current,failNext=false,uploadDelay=0,commands=[];
async function reset(options={}){current=mod.exports.createFixture({dynamic:true,...options});delete current.draft.files['budget:a'];delete current.draft.files['budget:b'];await current.fixture.send('save',current.draft);commands=[];failNext=false;uploadDelay=0;}
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
reset().then(()=>http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1:5296');let body;
 if(req.method!=='GET'){let text='';for await(const c of req)text+=c;body=JSON.parse(text||'{}');}
 if(url.pathname==='/api/fixture/reset'){await reset(body);return json(res,200,{ok:true});}
 if(url.pathname==='/api/fixture/control'){if(body.failNext)failNext=true;if(body.uploadDelay!==undefined)uploadDelay=body.uploadDelay;return json(res,200,{ok:true});}
 if(url.pathname==='/api/fixture/state')return json(res,200,{...await current.fixture.service.get(current.fixture.row.id),writes:current.fixture.writes.length,commands,status:current.fixture.row.status});
 if(url.pathname==='/api/fixture/upload'){if(uploadDelay)await new Promise(resolve=>setTimeout(resolve,uploadDelay));return json(res,200,{download_url:'http://127.0.0.1:5296/attachment.png',file_path:body.filePath});}
 if(url.pathname.startsWith('/api/delivery-migrated/construction/')){
  if(req.method==='GET')return json(res,200,await current.fixture.service.get(current.fixture.row.id));
  commands.push(body.action);if(failNext){failNext=false;throw Error('隔离保存失败');}return json(res,200,await current.fixture.service.command(current.fixture.row.id,body,'worker'));
 }
 if(url.pathname==='/app.js'||url.pathname==='/app.css'){res.setHeader('content-type',url.pathname.endsWith('.js')?'text/javascript':'text/css');return res.end(fs.readFileSync(path.join(__dirname,'preview',url.pathname.slice(1))));}
 if(url.pathname==='/attachment.png'){res.setHeader('content-type','image/png');return res.end(fs.readFileSync(path.join(root,'.scratch/process-checklist-only/attachment.png')));}
 res.setHeader('content-type','text/html; charset=utf-8');res.end('<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>');
}catch(error){json(res,/工单已更新|版本|刷新/.test(error.message)?409:400,{message:error.message});}}).listen(5296,'127.0.0.1',()=>console.log('ready actual construction service preview 5296')));
