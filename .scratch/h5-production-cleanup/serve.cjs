const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const scratch=__dirname,root=path.resolve(scratch,'../..'),html=fs.readFileSync(path.join(root,'client/public/mobile-delivery-home.html'),'utf8');
const json=(res,data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname.endsWith('/mobile-work/context'))return json(res,{userId:'test',staffId:'test',staffName:'验收人员',canManage:true});
 if(url.pathname.endsWith('/tickets'))return json(res,{items:[{id:'home-fixture',ticketNo:'QA-HOME',status:'pending_project',serviceAddress:'测试地址',projectName:'测试项目',createdAt:'2026-12-16T00:00:00Z'}],total:1,page:1,pageSize:20});
 if(url.pathname.endsWith('/delivery/tickets/home-fixture/fields'))return json(res,{ticketId:'home-fixture',projectName:'测试项目',values:{serviceAddress:'测试地址',parkingContact:'现场联系人'},source:{},providerStaffNames:{}});
 if(url.pathname.endsWith('/tickets/home-fixture'))return json(res,{id:'home-fixture',ticketNo:'QA-HOME',status:'pending_project',serviceAddress:'测试地址',createdAt:'2026-12-16T00:00:00Z'});
 if(url.pathname==='/app.js'||url.pathname==='/app.css'){res.writeHead(200,{'content-type':url.pathname.endsWith('.js')?'text/javascript':'text/css'});return res.end(fs.readFileSync(path.join(scratch,'preview',url.pathname.slice(1))));}
 res.setHeader('content-type','text/html;charset=utf-8');res.setHeader('Set-Cookie','suda-csrf-token=00000000000000000000000000000000; Path=/; SameSite=Lax');
 if(url.pathname==='/home')return res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{width:100%;height:100vh;border:0}</style><iframe id="home"></iframe><script>document.getElementById("home").srcdoc='+JSON.stringify(html).replace(/<\//g,'<\\/')+';</script>');
 res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>');
});server.listen(5479,'127.0.0.1',()=>console.log('ISOLATED_UI http://127.0.0.1:5479'));
