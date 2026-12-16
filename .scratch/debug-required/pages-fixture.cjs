// Isolated actual React panel. This fixture never makes production requests.
// DOM verification uses stored visit fixtures and never claims real location success.
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');
const root = process.cwd();
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import Details from '@client/src/delivery/ProviderAssignmentDetails';
import {debuggingState} from '@shared/delivery-source/debugging-execution';
import '@client/src/index.css';
import '@client/src/delivery/legacy/pages/m/mobile.css';
const params=new URLSearchParams(location.search),mode=params.get('mode')||'remote';
const at='2026-12-16T01:00:00Z',readonly=params.has('readonly'),key='debug-required:'+location.search;
const subsystem={id:'base:recOne',name:'隔离车场',productType:'车场',photoCategories:['0'],missingFields:[],parkcode:'TEST',systemSoftware:'PMS',source:'base'};
const state=debuggingState.parse({});
state.appointmentAt=at;
if(params.has('signed'))state.visits.push({departedAt:null,at,longitude:113,latitude:23,address:'隔离历史到访资料',staffId:'fixture',userId:'fixture',outAt:null,outFile:null,signFile:null});
if(params.has('submitted')){state.receiptAt=at;state.done=['inspection','devices','training'];}
const initial={ticketId:'demo',revision:1,status:params.has('submitted')?'pending_customer_acceptance':'pending_debugging',currentNode:'debugging',canEdit:!readonly,state,
 inspectionContext:{constructionInternal:false,checklistStatus:'not_applicable',files:[]},
 fields:{debugMode:mode,source:{acceptanceRequirement:'offline_customer'},values:{subsystemIds:[subsystem.id]},subsystems:[subsystem],surveyAttachments:[]}};
const load=()=>JSON.parse(sessionStorage.getItem(key)||JSON.stringify(initial));
const save=doc=>sessionStorage.setItem(key,JSON.stringify(doc));
window.posts=[];
window.fixture={load,save,reset(){sessionStorage.removeItem(key);location.reload();}};
window.api=async(method,url,body)=>{
 if(url.includes('subsystem-association'))return {data:{ticketId:'demo',revision:load().revision,canEdit:false,selected:[subsystem],items:[],hasMore:false}};
 const doc=load();
 if(method==='POST'){
  window.posts.push(structuredClone(body));
  if(body.revision!==doc.revision)throw Error('隔离版本冲突');
  if(body.action==='appointment')doc.state.appointmentAt=body.appointmentAt;
  else if(body.action==='save')doc.state.draft=body.draft;
  else if(body.action==='temporary'){doc.state.draft=body.draft;doc.state.visits.at(-1).outAt=at;doc.state.visits.at(-1).outFile=body.file;}
  else throw Error('本夹具不执行真实业务提交或定位');
  doc.revision++;save(doc);
 }
 return {data:structuredClone(doc)};
};
const provider={ticketNo:'隔离测试单',title:'需调试页面验收',createdAt:at,people:[],document:{...initial.fields,contractNo:'隔离合同',projectName:'隔离项目',
 needConstruction:false,values:{...initial.fields.values,serviceLevel:'',debugStaffId:'fixture',constructionStaffId:''}}};
createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><main className="delivery-mobile mx-auto max-w-md p-3">{params.has('details')?<Details data={provider}/>:<Debugging ticketId="demo" readOnly={readonly}/>}</main></QueryClientProvider>);
`;

(async () => {
  const result = await build({
    root, configFile: false, publicDir: false, logLevel: 'error',
    resolve: { alias: {
      '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src'),
    } },
    plugins: [{
      name: 'debug-required-isolated', enforce: 'pre',
      resolveId(name) {
        if (name === 'debug-required-ui.tsx') return path.join(root, name);
        if (name.endsWith('/SubsystemAssociationPanel')) return '\0association';
        if (name.startsWith('@lark-apaas/') && !name.endsWith('.css') ||
          /\/(TicketAttachment|amap-checkin|ui\/image|business-ui\/user-display)$/.test(name) || name === 'qrcode') return '\0boundary';
      },
      load(id) {
        if (id === path.join(root, 'debug-required-ui.tsx')) return entry;
        if (id === '\0association') return 'export default ()=>null;';
        if (id === '\0boundary') return `
          export const axiosForBackend=Object.assign(({method='GET',url,data})=>window.api(method,url,data),{
            get:url=>window.api('GET',url),post:(url,body)=>window.api('POST',url,body)});
          export const resolveAppUrl=x=>x,getDefaultBucketId=()=> 'isolated',TicketAttachment=()=>null,Image=()=>null,UserDisplay=()=>null;
          export const UniversalLink=({children})=>children;
          export const locateForCheckin=async()=>{throw Error('本夹具不执行真实定位');};
          export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file,opts)=>({error:null,data:{download_url:'https://example.test/isolated',file_path:opts.filePath}})})}});
          export default {toDataURL:async()=>''};
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'debug-required-ui.tsx', output: { codeSplitting: false } } },
  });
  const js = result.output.find(file => file.isEntry).code;
  const css = result.output.find(file => file.fileName.endsWith('.css'))?.source || '';
  http.createServer((req, res) => {
    if (req.url === '/app.js') { res.setHeader('content-type', 'application/javascript'); res.end(js); }
    else if (req.url === '/styles.css') { res.setHeader('content-type', 'text/css'); res.end(css); }
    else { res.setHeader('content-type', 'text/html;charset=utf-8'); res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><div id="root"></div><script type="module" src="/app.js"></script>'); }
  }).listen(5202, '127.0.0.1', () => console.log('debug-required UI fixture ready http://127.0.0.1:5202'));
})().catch(error => { console.error(error); process.exitCode = 1; });
