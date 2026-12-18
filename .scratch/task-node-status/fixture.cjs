// Isolated real React page fixture. No production requests, accounts or messages.
// node client/ui-tests/subsystem-association-fixture.cjs
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');
const root = process.cwd();
const entry = "\nimport { createRoot } from 'react-dom/client';\nimport { QueryClient,QueryClientProvider } from '@tanstack/react-query';\nimport Construction from '@client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';\nimport Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';\nimport Acceptance from '@client/src/delivery/legacy/pages/m/components/AcceptanceExecutionPanel';\nimport { constructionStateSchema,CONSTRUCTION_BASE_REQUIREMENTS } from '@shared/delivery-source/construction-execution';\nimport { debuggingState } from '@shared/delivery-source/debugging-execution';\nimport '@client/src/index.css';\nimport '@client/src/delivery/legacy/pages/m/mobile.css';\nconst params=new URLSearchParams(location.search),scene=params.get('scene')||'construction',complete=params.has('complete'),readonly=params.has('readonly');\nconst at='2026-12-16T01:00:00Z';\nconst ticket={id:'demo',ticketNo:'隔离验证单',currentNode:'construction',status:'pending_construction'};\nconst state=constructionStateSchema.parse({});\n\nif(complete){state.signIn={time:at,longitude:113,latitude:23,address:'隔离数据'};state.submittedAt=at;state.customerReceivedAt=at;}\nwindow.doc=scene==='construction'?{ticketId:'demo',revision:1,appointmentAt:complete?at:null,state,needsCustomer:!params.has('noCustomer'),requirementsReady:true,requirements:CONSTRUCTION_BASE_REQUIREMENTS,budgetItems:[]}:scene==='acceptance'?{ticketId:'demo',ticketNo:'隔离验证单',revision:1,started:true,projectName:'隔离项目',assigneeName:'隔离办理人',requirement:'online',state:complete?'complete':'pending',files:[],note:'',canEdit:!readonly}:null;\nif(scene==='debugging'){\n const debug=debuggingState.parse({});\n if(complete){debug.appointmentAt=at;debug.done=['inspection','devices','training','acceptance'];debug.receiptAt=at;debug.customerAt=at;debug.visits=[{at,longitude:113,latitude:23,address:'隔离数据',staffId:'fixture',userId:'fixture',departedAt:null,outAt:at,outFile:null,signFile:{name:'签到',url:'https://example.com/a.jpg',filePath:'a'}}];debug.returnPunch={at,longitude:113,latitude:23,staffId:'fixture',userId:'fixture'};}\n window.doc={ticketId:'demo',revision:1,status:'pending_debugging',currentNode:'debugging',state:debug,canEdit:!readonly,fields:{debugMode:params.has('remote')?'remote':'onsite',source:{acceptanceRequirement:'online'},values:{subsystemIds:[]},subsystems:[],surveyAttachments:[]}};\n}\nwindow.posts=[];\nwindow.api=async(method,url,body)=>{\n if(url.includes('subsystem-association'))return {data:{ticketId:'demo',revision:1,canEdit:false,selected:[],items:[],hasMore:false}};\n if(method==='POST'){\n  window.posts.push(body);\n  if(body.action==='save'){if(scene==='acceptance'){window.doc.note=body.note;window.doc.files=body.files;}else window.doc.state.draft=body.draft;window.doc.revision++;}\n  else throw Error('fixture forbids business submission');\n }\n return {data:structuredClone(window.doc)};\n};\nwindow.cache=new QueryClient({defaultOptions:{queries:{retry:false}}});\ncreateRoot(document.getElementById('root')).render(<QueryClientProvider client={window.cache}><main className=\"delivery-mobile work-page\">{scene==='construction'?<Construction ticket={ticket} readOnly={readonly}/>:scene==='debugging'?<Debugging ticketId=\"demo\" readOnly={readonly}/>:<Acceptance ticketId=\"demo\" readOnly={readonly}/>}</main></QueryClientProvider>);\n";
(async () => {
  const result = await build({
    root, configFile:false,logLevel:'error',publicDir:false,
    resolve:{alias:{'@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},
    plugins:[{
      name:'task-node-ui-fixture',enforce:'pre',
      resolveId(name) {
        if(name==='task-node-ui.tsx')return path.join(root,name);
        if(name.endsWith('/useTicketDetail'))return '\0ticket';
        if(/\/(TicketActionBar|DeliveryFieldsPanel|TicketInfoEditor|TicketInfoCards|DebuggingAssistPanel|BriefingPanel|DeliveryExecutionSnapshot|user-display)$/.test(name))return '\0unrelated';
        if(name.startsWith('@lark-apaas/')&&!name.endsWith('.css')||/\/(TicketAttachment|amap-checkin|ui\/image)$/.test(name)||name==='qrcode')return '\0boundary';
      },
      load(id) {
        if(id===path.join(root,'task-node-ui.tsx'))return entry;
        if(id==='\0ticket')return `export const useTicketDetail=()=>({data:{id:'demo',ticketNo:'隔离测试单',ticketType:'delivery',title:'子系统关联隔离验证',status:'pending_subsystem',currentNode:'debugging',createdAt:'2026-12-15T00:00:00.000Z'}});`;
        if(id==='\0unrelated')return 'export default ()=>null;export const UserDisplay=()=>null,DeliveryExecutionSnapshot=()=>null,TicketInfoCards=()=>null;';
        if(id==='\0boundary')return `
          export const axiosForBackend=Object.assign(({method='GET',url,data,params})=>window.api(method,url,data,{params}),
            {get:(url,options)=>window.api('GET',url,null,options),put:(url,body)=>window.api('PUT',url,body),post:(url,body)=>window.api('POST',url,body)});
          export const resolveAppUrl=x=>x,getDataloom=()=>{},getDefaultBucketId=()=>{},TicketAttachment=()=>null,Image=()=>null,locateForCheckin=async()=>({});
          export default ()=>null;
        `;
      },
    }],
    build:{write:false,cssCodeSplit:false,rollupOptions:{input:'task-node-ui.tsx',output:{codeSplitting:false}}},
  });
  const js=result.output.find(f=>f.isEntry).code,css=result.output.find(f=>f.fileName.endsWith('.css')).source;
  const server=http.createServer((req,res)=>{
    if(req.url==='/app.js'){res.setHeader('content-type','application/javascript');res.end(js);}
    else if(req.url==='/styles.css'){res.setHeader('content-type','text/css');res.end(css);}
    else{res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><html lang="zh-CN"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>');}
  });
  server.listen(5198,'127.0.0.1',()=>console.log('子系统PC/H5隔离夹具 http://127.0.0.1:5198'));
})().catch(error=>{console.error(error);process.exitCode=1;});
