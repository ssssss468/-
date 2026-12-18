import { logger } from '@lark-apaas/client-toolkit/logger';
// Isolated real React page fixture. No production requests, accounts or messages.
// node client/ui-tests/subsystem-association-fixture.mjs
import path from 'node:path';
import http from 'node:http';
import { build } from 'vite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const entry = `
import { createRoot } from 'react-dom/client';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter,Routes,Route } from 'react-router-dom';
import Pc from '@client/src/delivery/legacy/pages/ticket-detail/TicketDetailPage';
import Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import { TicketTimeline } from '@client/src/delivery/legacy/pages/ticket-detail/TicketTimeline';
import { debuggingState } from '@shared/delivery-source/debugging-execution';
import '@client/src/index.css';
const scene=new URLSearchParams(location.search).get('scene')||'pc';
const storageKey=scene+':'+new URLSearchParams(location.search).get('run');
const item=(id,name,extra={})=>({id:'base:rec'+id,name,projectId:'recProject',contractId:'',productType:'出入口、人行门禁',
  systemSoftware:'ACMS',parkcode:'正式-'+id,sourceParkcode:'来源-'+id,source:'base',photoCategories:['0','3'],
  missingFields:[],createdAt:'',authorizationTime:null,carparkCount:null,channelCount:null,address:null,...extra});
const a=item('A','出入口甲'),b=item('B','门禁乙'),bad=item('Bad','资料不全',{photoCategories:[],missingFields:['执行分类未映射：其他']});
const legacy=item('Legacy','历史系统',{id:'12345678-1234-1234-1234-123456789012',source:'legacy'});
window.items=[a,b,bad];
window.puts=[];window.posts=[];window.gets=[];window.mode='ok';
window.doc=JSON.parse(sessionStorage.getItem(storageKey)||'null')||{ticketId:'demo',revision:1,canEdit:!['readonly','construction','review'].includes(scene),
  lockedReason:scene==='construction'?'施工节点仅可查看':'',selected:scene==='legacy'?[legacy]:scene==='unknown'?[bad]:[],items:[a,bad],hasMore:true,nextCursor:'p2'};
const state=debuggingState.parse({});
state.appointmentAt='2026-12-16T01:00:00.000Z';
state.departedAt='2026-12-16T02:00:00.000Z';
window.execution={ticketId:'demo',revision:window.doc.revision,status:'pending_subsystem',canEdit:scene!=='readonly',
  state,fields:{debugMode:scene==='onsite'?'onsite':'remote',source:{acceptanceRequirement:'online'},values:{subsystemIds:window.doc.selected.map(s=>s.id)},
  subsystems:window.doc.selected,surveyAttachments:[]}};
window.api=async(method,url,body,options)=>{
  if(url.includes('subsystem-association')){
    if(method==='PUT'){
      window.puts.push(body);
      await new Promise(resolve=>setTimeout(resolve,50));
      if(window.mode==='fail')throw {response:{status:500}};
      if(window.mode==='conflict'||body.revision!==window.doc.revision){window.doc.revision++;throw {response:{status:409}};}
      window.doc.selected=body.subsystemIds.map(id=>[...window.items,legacy].find(s=>s.id===id));
      window.doc.revision++;window.execution.revision=window.doc.revision;
      window.execution.status='pending_debugging';
      window.execution.fields.values.subsystemIds=body.subsystemIds;
      window.execution.fields.subsystems=structuredClone(window.doc.selected);
      sessionStorage.setItem(storageKey,JSON.stringify(window.doc));
      if(window.mode==='refresh-fail')window.failReads=true;
      return {data:structuredClone(window.doc)};
    }
    window.gets.push(url);
    if(window.failReads||window.mode==='query-fail')throw {response:{status:503}};
    const params=options?.params||{},page=params.cursor?[b]:[a,bad],items=params.search?window.items.filter(s=>s.name.includes(params.search)||s.parkcode.includes(params.search)):page;
    return {data:{...structuredClone(window.doc),items,hasMore:!params.cursor&&!params.search,nextCursor:'p2'}};
  }
  if(method==='POST'){window.posts.push(body);throw Error('fixture blocks business writes');}
  window.gets.push(url);
  return {data:structuredClone(window.execution)};
};
window.cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
const logContent=scene==='logs-malformed'?'{旧日志不合法':JSON.stringify({before:[],after:['base:recInternalSecret'],revision:2,summary:'已关联出入口甲、门禁乙'});
const logTicket={id:'demo',ticketType:'delivery',logs:[{id:'log1',action:scene==='logs-other'?'edit':'subsystem_association',content:logContent,createdAt:'2026-12-15T00:00:00.000Z',operatorId:null,operatorName:'验证人员'}]};
createRoot(document.getElementById('root')).render(<QueryClientProvider client={window.cache}>
  {scene.startsWith('logs')?<TicketTimeline ticket={logTicket} view="operations"/>:scene==='pc'?<MemoryRouter initialEntries={['/delivery/tickets/demo']}><Routes><Route path="/delivery/tickets/:id" element={<Pc/>}/></Routes></MemoryRouter>
  :<Debugging ticketId="demo" readOnly={scene==='readonly'} reviewAccess={scene==='review'}/>}
</QueryClientProvider>);
`;
(async () => {
  const result = await build({
    root, configFile:false,logLevel:'error',publicDir:false,
    resolve:{alias:{'@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},
    plugins:[{
      name:'subsystem-ui-fixture',enforce:'pre',
      resolveId(name) {
        if(name==='subsystem-ui.tsx')return path.join(root,name);
        if(name.endsWith('/useTicketDetail'))return '\0ticket';
        if(/\/(TicketActionBar|DeliveryFieldsPanel|TicketInfoEditor|TicketInfoCards|DebuggingAssistPanel|BriefingPanel|DeliveryExecutionSnapshot|user-display)$/.test(name))return '\0unrelated';
        if(name.startsWith('@lark-apaas/')&&!name.endsWith('.css')||/\/(TicketAttachment|amap-checkin|ui\/image)$/.test(name)||name==='qrcode')return '\0boundary';
      },
      load(id) {
        if(id===path.join(root,'subsystem-ui.tsx'))return entry;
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
    build:{write:false,cssCodeSplit:false,rollupOptions:{input:'subsystem-ui.tsx',output:{codeSplitting:false}}},
  });
  const js=result.output.find(f=>f.isEntry).code,css=result.output.find(f=>f.fileName.endsWith('.css')).source;
  const server=http.createServer((req,res)=>{
    if(req.url==='/app.js'){res.setHeader('content-type','application/javascript');res.end(js);}
    else if(req.url==='/styles.css'){res.setHeader('content-type','text/css');res.end(css);}
    else{res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><html lang="zh-CN"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>');}
  });
  server.listen(5197,'127.0.0.1',()=>logger.info('子系统PC/H5隔离夹具 http://127.0.0.1:5197'));
})().catch(error=>{logger.error(error);process.exitCode=1;});
