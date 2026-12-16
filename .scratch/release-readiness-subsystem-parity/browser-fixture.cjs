const path = require('node:path');
const { createServer } = require('node:http');
const { build } = require('vite');
const root = path.resolve(__dirname, '../..');
const fixture = path.join(root, 'subsystem-task-fixture.tsx');
const entry = `
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {GridAssociationCreate} from '@client/src/delivery/GridAssociationCreate';
import {SOFTWARE_SYSTEM_OPTIONS,SOFTWARE_TYPES_BY_SYSTEM,SOLUTION_OPTIONS} from '@shared/subsystem-management';
window.subsystemTest={requests:[],pending:new Map(),options:{
 projects:[{id:'recProject',name:'本单正式项目'}],hasMore:false,softwareSystems:SOFTWARE_SYSTEM_OPTIONS,
 softwareTypes:SOFTWARE_TYPES_BY_SYSTEM,solutions:SOLUTION_OPTIONS,readOnly:false
},finish(index){
 const request=this.pending.get(index);this.pending.delete(index);
 const body=this.requests[index].body,number='SYS-202612-'+String(index+1).padStart(6,'0');
 request.resolve({data:{requestId:body.requestId,number,reused:index>0,record:{
  id:'recFixture'+(index+1),name:number,labels:{所属项目:['本单正式项目']},
  values:{子系统编号:number,软件系统:body.softwareSystem,软件类型:body.softwareType,所属项目:['recProject'],解决方案标签:body.solution?[body.solution]:[]}
 }}});
},fail(index){
 const request=this.pending.get(index);this.pending.delete(index);
 request.reject({response:{status:502,data:{creationMayExist:true,message:'隔离响应丢失，请重试恢复'}}});
}};
function App(){
 const [open,setOpen]=useState(true),[created,setCreated]=useState(null);
 return <main><button id="open-task" onClick={()=>setOpen(true)}>打开任务创建</button>
 {open&&<GridAssociationCreate ticketId="ticket18" revision={2} kind="subsystem" projectRecordId="recProject"
  onCancel={()=>setOpen(false)} onCreated={record=>{setCreated(record);setOpen(false);}}/>}
 <output id="created-record">{created?JSON.stringify(created):''}</output></main>;
}
createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><App/></QueryClientProvider>);
`;
async function main() {
  const bundle = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: { alias: { '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src') } },
    plugins: [{
      name: 'task-subsystem-fixture', enforce: 'pre',
      resolveId(name) {
        if (name === 'subsystem-task-fixture.tsx') return fixture;
        if (name === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return '\0fixture-backend';
      },
      load(id) {
        if (id === fixture) return entry;
        if (id === '\0fixture-backend') return `
          export const axiosForBackend={
            get:async()=>({data:window.subsystemTest.options}),
            post:(url,body)=>new Promise((resolve,reject)=>{
              const index=window.subsystemTest.requests.length;
              window.subsystemTest.requests.push({url,body,index});
              window.subsystemTest.pending.set(index,{resolve,reject});
            })
          };
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'subsystem-task-fixture.tsx', output: { codeSplitting: false } } },
  });
  const javascript = bundle.output.find(file => file.isEntry).code;
  const server = createServer((request, response) => {
    if (request.url === '/app.js') {
      response.setHeader('content-type', 'text/javascript'); response.end(javascript);
    } else {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end('<!doctype html><html><head><meta charset="utf-8"><style>body{font:14px sans-serif} [role=dialog]{position:fixed;inset:40px 15%;background:#fff;border:1px solid #aaa;padding:24px;overflow:auto} [role=listbox]{background:#fff;border:1px solid #aaa;padding:12px;max-height:500px;overflow:auto} button{margin:4px;padding:6px} [role=option]{padding:6px}</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
    }
  });
  server.listen(18876, '127.0.0.1', () => console.log('Subsystem task fixture ready on http://127.0.0.1:18876'));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
