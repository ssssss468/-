// Real customer page rendering and submit boundary. No production customer action is performed.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
const React=require(root+'/node_modules/react'),{renderToStaticMarkup}=require(root+'/node_modules/react-dom/server');
let count=0;
function render(data,options={}){
  let submit;
  const file=root+'/client/src/delivery/legacy/pages/m/DebuggingAcceptancePage.tsx',m=new Module(file,module);
  m.paths=Module._nodeModulePaths(root);
  m.require=id=>{
    if(id.endsWith('.css'))return {};
    if(id==='react-router-dom')return {useParams:()=>({id:'order-1',token:'fixed-debug-token'})};
    if(id==='@tanstack/react-query')return {
      useQuery:()=>({data,isLoading:false,error:options.error}),
      useQueryClient:()=>({invalidateQueries:()=>{}}),
      useMutation:()=>({isPending:!!options.pending,isError:false,mutate:()=>{count++;}}),
    };
    if(id.includes('getAxiosForBackend'))return {axiosForBackend:{}};
    if(id.endsWith('/ui/button'))return {Button:props=>{submit=props.onClick;return React.createElement('button',{disabled:props.disabled},props.children);}};
    if(id.endsWith('/api-error'))return {getErrorMessage:(_error,fallback)=>fallback};
    return require(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
  return {html:renderToStaticMarkup(React.createElement(m.exports.default)),submit};
}
const pending=render({ticketNo:'SC-test',receivedAt:null,ready:false});
assert(pending.html.includes('调试客户评价'));
assert(pending.html.includes('当前尚不能提交调试客户评价'));
assert.equal(pending.submit,undefined);
const ready=render({ticketNo:'SC-test',receivedAt:null,ready:true});
assert(ready.html.includes('确认调试服务并提交评价'));
ready.submit();
assert.equal(count,1);
const sending=render({ticketNo:'SC-test',receivedAt:null,ready:true},{pending:true});
assert(sending.html.includes('disabled=""'));
assert(sending.html.includes('正在提交'));
const completed=render({ticketNo:'SC-test',receivedAt:'2026-12-16T10:00:00Z',ready:false});
assert(completed.html.includes('调试客户评价已提交'));
assert(completed.html.includes('2026-12-16T10:00:00Z'));
assert.equal(completed.submit,undefined);
const invalid=render(undefined,{error:new Error('403')});
assert(invalid.html.includes('调试客户评价链接不可用'));
assert.equal(invalid.submit,undefined);
console.log('PASS: 13 real customer page checks for waiting, ready, submitting, received and invalid-link states');
