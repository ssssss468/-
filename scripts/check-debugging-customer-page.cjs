// Real debugging customer page rendering and evaluation form checks. No production customer action is performed.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
const React=require(root+'/node_modules/react'),{renderToStaticMarkup}=require(root+'/node_modules/react-dom/server');
function render(data,options={}){
  const file=root+'/client/src/delivery/legacy/pages/m/DebuggingAcceptancePage.tsx',m=new Module(file,module);
  m.paths=Module._nodeModulePaths(root);
  m.require=id=>{
    if(id.endsWith('.css'))return {};
    if(id==='react-router-dom')return {useParams:()=>({id:'order-1',token:'fixed-debug-token'})};
    if(id==='@tanstack/react-query')return {
      useQuery:()=>({data,isLoading:false,error:options.error}),
      useMutation:()=>({isPending:!!options.pending,isError:false,mutate:()=>{}}),
    };
    if(id.includes('getAxiosForBackend'))return {axiosForBackend:{}};
    if(id.endsWith('/ui/button'))return {Button:props=>React.createElement('button',{type:props.type??'button',disabled:props.disabled},props.children)};
    if(id.endsWith('/ui/skeleton'))return {Skeleton:props=>React.createElement('div',{'data-skeleton':true,className:props.className})};
    if(id.endsWith('/ui/input'))return {Input:props=>React.createElement('input',props)};
    if(id.endsWith('/ui/textarea'))return {Textarea:props=>React.createElement('textarea',props)};
    if(id.endsWith('/api-error'))return {getErrorMessage:(_error,fallback)=>fallback};
    return require(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
  return renderToStaticMarkup(React.createElement(m.exports.default));
}
const pending=render({ticketNo:'SC-test',projectName:'隔离项目',serviceAddress:'隔离地址',receivedAt:null,ready:false,evaluation:null});
assert(pending.includes('调试客户评价'));
assert(pending.includes('客户联系人 *'));
assert(pending.includes('调试服务评价（可选）'));
assert(pending.includes('评价意见（选填）'));
assert(pending.includes('验收人电子签名 *'));
assert(pending.includes('确认并提交客户评价'));
assert(!pending.includes('当前尚不能提交调试客户评价'));
const sending=render({ticketNo:'SC-test',projectName:'隔离项目',serviceAddress:'隔离地址',receivedAt:null,ready:true,evaluation:null},{pending:true});
assert(sending.includes('正在提交'));
const completed=render({ticketNo:'SC-test',projectName:'隔离项目',serviceAddress:'隔离地址',receivedAt:'2026-12-16T10:00:00Z',ready:true,evaluation:{contactName:'客户联系人',comment:'调试服务满意',additionalComment:''}});
assert(completed.includes('调试客户评价已提交'));
assert(completed.includes('提交时间：'));
assert(completed.includes('评价意见 调试服务满意'));
assert(!completed.includes('确认并提交客户评价'));
const invalid=render(undefined,{error:new Error('403')});
assert(invalid.includes('调试客户评价链接不可用'));
console.log('PASS: debugging customer page renders unrestricted evaluation form, submitting and submitted states');
