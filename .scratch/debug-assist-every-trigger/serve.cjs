const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const base=path.join(__dirname,'preview')
http.createServer((req,res)=>{
 const name=req.url==='/app.js'?'app.js':req.url==='/app.css'?'app.css':null
 if(name){
  res.setHeader('content-type',name.endsWith('.js')?'text/javascript':'text/css')
  res.end(fs.readFileSync(path.join(base,name)))
 }else{
  res.setHeader('content-type','text/html; charset=utf-8')
  res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>')
 }
}).listen(5197,'127.0.0.1',()=>console.log('ready 5197'))


