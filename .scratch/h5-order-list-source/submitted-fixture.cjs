const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'client/public/mobile-delivery-home.html'),'utf8');
const mode={canManage:true,unauthorized:false,listFail:false,detailFail:false,version:1};
const history=[];
const rows=Array.from({length:101},(_,i)=>({id:'server-'+i,ticketNo:'QA-'+String(i).padStart(3,'0'),status:i%2?'completed':'pending_project',projectName:i%2?'服务端项目':null,currentNode:null,contractNo:'CONTRACT-'+i,serviceAddress:'服务端列表地址'+i,contactName:'服务端联系人',contactPhone:'测试不可拨打',createdAt:'2026-12-16T00:00:00Z'}));
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname;
 const json=(s,d)=>{res.writeHead(s,{'content-type':'application/json'});res.end(JSON.stringify(d));};
 if(p==='/control'){
  let text='';for await(const part of req)text+=part;
  Object.assign(mode,JSON.parse(text||'{}'));return json(200,mode);
 }
 if(p==='/history')return json(200,history);
 if(p.startsWith('/app/app_17jva2s4uvj/api/')){
  history.push({path:req.url,mode:{...mode}});
  if(mode.unauthorized)return json(401,{error:{message:'登录失效'}});
  if(p.endsWith('/mobile-work/context'))return json(200,{userId:'user-server',staffId:'staff-server',staffName:'真实服务端身份',canManage:mode.canManage});
  if(p.endsWith('/tickets')){
   if(!mode.canManage)return json(403,{error:{message:'禁止全量查询'}});
   if(mode.listFail)return json(500,{error:{message:'隔离读取失败'}});
   const page=Number(url.searchParams.get('page')),size=Number(url.searchParams.get('pageSize'));
   return json(200,{items:rows.slice((page-1)*size,page*size),total:rows.length,page,pageSize:size});
  }
  if(p.includes('/delivery/tickets/')&&p.endsWith('/fields')){
   if(mode.detailFail)return json(500,{error:{message:'隔离详情失败'}});
   const id=p.split('/').at(-2);
   return json(200,{ticketId:id,projectName:null,contractNo:'服务端合同',needConstruction:false,debugMode:'none',projectManagerName:'服务端负责人',source:{salesName:'服务端销售',acceptanceRequirement:'none'},values:{serviceAddress:'服务端地址第'+mode.version+'版',operatorInfo:'服务端运营方',parkingContact:'服务端联系人',province:'广东省',city:'佛山市',district:'禅城区'},providerStaffNames:{}});
  }
  if(p.includes('/tickets/server-')){
   if(mode.detailFail)return json(500,{error:{message:'隔离详情失败'}});
   return json(200,rows.find(r=>r.id===p.split('/').at(-1)));
  }
  return json(404,{error:{message:'unknown fixture route'}});
 }
 const outer='<!doctype html><html><meta charset="utf-8"><title>移动建单隔离页面验收</title><body><iframe id="home" style="width:410px;height:900px;border:0"></iframe><script>localStorage.setItem("aiservice_current_user",JSON.stringify({id:"forged",name:"伪造缓存身份"}));localStorage.setItem("aiservice_delivery_tickets",JSON.stringify([{ticketNo:"CACHE-FAKE",id:"fake"}]));document.querySelector("iframe").srcdoc='+JSON.stringify(html).replace(/<\//g,'<\\/')+';</script></body></html>';
 res.writeHead(200,{'content-type':'text/html;charset=utf-8'});res.end(outer);
});
server.listen(5323,'127.0.0.1',()=>console.log('SUBMITTED_FIXTURE http://127.0.0.1:5323'));
