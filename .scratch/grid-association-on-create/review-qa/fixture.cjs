const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');
const root = path.resolve(__dirname, '../../..');
const requests = [];
let selected = [], failOnce = true;
const entry = `
import {useState} from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Panel from '@client/src/delivery/legacy/components/SubsystemAssociationPanel';
import {GridAssociationCreate} from '@client/src/delivery/GridAssociationCreate';
import '@client/src/index.css';
function Review(){const [reference,setReference]=useState();const [open,setOpen]=useState(false);return <main>
<button id="offpage" onClick={()=>setReference('base:recOffPage')}>模拟创建其他页子系统</button>
<Panel ticketId="review" prepareMode createdReference={reference} createdName="新建不在当前页"/>
<button id="open-create" onClick={()=>setOpen(true)}>打开创建</button>
{open&&<GridAssociationCreate ticketId="review" revision={1} kind="subsystem" projectRecordId="recProject" onCreated={record=>{window.reviewCreated=record;setOpen(false)}} onCancel={()=>setOpen(false)}/>}
</main>}
createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><Review/></QueryClientProvider>);
`;
const json = (response,status,body) => {response.writeHead(status,{'content-type':'application/json'});response.end(JSON.stringify(body));};
(async()=>{
const output=await build({
root,configFile:false,publicDir:false,logLevel:'error',resolve:{alias:{'@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},
plugins:[{name:'review-qa',enforce:'pre',resolveId(name){if(name==='review-qa.tsx')return path.join(__dirname,name);if(name.startsWith('@lark-apaas/')&&!name.endsWith('.css'))return '\0review-sdk';},load(id){if(id===path.join(__dirname,'review-qa.tsx'))return entry;if(id==='\0review-sdk')return "import axios from 'axios';export const axiosForBackend=axios.create();";}}],
build:{write:false,cssCodeSplit:false,rollupOptions:{input:'review-qa.tsx',output:{codeSplitting:false}}}});
const javascript=output.output.find(file=>file.isEntry).code,css=output.output.find(file=>file.fileName.endsWith('.css')).source;
http.createServer(async(request,response)=>{
const url=new URL(request.url,'http://127.0.0.1');
if(url.pathname==='/app.js'){response.writeHead(200,{'content-type':'text/javascript'});return response.end(javascript)}
if(url.pathname==='/styles.css'){response.writeHead(200,{'content-type':'text/css'});return response.end(css)}
if(url.pathname==='/qa/state')return json(response,200,{requests,selected});
if(url.pathname.endsWith('/create-options'))return json(response,200,{solutionOptions:['出入口'],softwareTypeInput:'text',projectFields:[],providers:[],staff:[]});
if(request.method==='POST'&&url.pathname.endsWith('/create-subsystem')){
const parts=[];for await(const part of request)parts.push(part);const body=JSON.parse(Buffer.concat(parts));requests.push(body);
if(failOnce){failOnce=false;return json(response,502,{error:{message:'上游已成功写入，读取结果暂不可用',creationMayExist:true}})}
return json(response,200,{id:'base:recCreated',recordId:'recCreated',name:body.name,parkcode:null});
}
if(url.pathname.endsWith('/subsystem-association')){
if(request.method==='PUT'){const parts=[];for await(const part of request)parts.push(part);const body=JSON.parse(Buffer.concat(parts));requests.push(body);selected=body.subsystemIds.map(id=>({id,name:'新建不在当前页'}))}
return json(response,200,{ticketId:'review',revision:1,canEdit:true,lockedReason:'',selected,items:[],hasMore:false});
}
response.writeHead(200,{'content-type':'text/html'});response.end('<html><head><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
}).listen(5398,'127.0.0.1',()=>console.log('review QA listening 5398'));
})();
