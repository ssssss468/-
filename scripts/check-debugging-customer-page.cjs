// Real debugging customer page rendering and evaluation form checks. No production customer action is performed.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
const React=require(root+'/node_modules/react'),{renderToStaticMarkup}=require(root+'/node_modules/react-dom/server');
function render(data,options={}){
  const file=root+'/client/src/delivery/legacy/pages/m/DebuggingAcceptancePage.tsx',m=new Module(file,module);
  m.paths=Module._nodeModulePaths(root);
  m.require=id=>{
    if(id.endsWith('.css'))return {};
    if(id==='react-router-dom')return {useParams:()=>({id:'order-1',token:'fixed-debug-token'}),useNavigate:()=>()=>{}};
    if(id==='@tanstack/react-query')return {
      useQuery:()=>({data,isLoading:false,error:options.error}),
      useMutation:()=>({isPending:!!options.pending,isError:false,mutate:()=>{}}),
    };
    if(id.includes('getAxiosForBackend'))return {axiosForBackend:{}};
    if(id.endsWith('/ui/button'))return {Button:props=>React.createElement('button',{type:props.type??'button',disabled:props.disabled},props.children)};
    if(id.endsWith('/ui/dialog'))return {
      Dialog:({open,children})=>open?React.createElement(React.Fragment,null,children):null,
      DialogContent:props=>React.createElement('div',null,props.children),
      DialogHeader:props=>React.createElement('div',null,props.children),
      DialogTitle:props=>React.createElement('h2',null,props.children),
    };
    if(id.endsWith('/ui/skeleton'))return {Skeleton:props=>React.createElement('div',{'data-skeleton':true,className:props.className})};
    if(id.endsWith('/ui/input'))return {Input:props=>React.createElement('input',props)};
    if(id.endsWith('/ui/textarea'))return {Textarea:props=>React.createElement('textarea',props)};
    if(id.endsWith('/api-error'))return {getErrorMessage:(_error,fallback)=>fallback};
    return require(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
  return renderToStaticMarkup(React.createElement(m.exports.default));
}
const pending=render({ticketNo:'SC-test',projectName:'隔离项目',createdAt:'2026-12-16T02:00:00Z',resolvedAt:'2026-12-16T09:00:00Z',receivedAt:null,ready:true,evaluation:null});
assert(pending.includes('服务评价'));
assert(pending.includes('工单号'));
assert(pending.includes('提单时间'));
assert(pending.includes('解决时间'));
assert(pending.includes('项目名称'));
assert(pending.includes('是否已解决'));
assert(pending.includes('已解决'));
assert(pending.includes('未解决'));
assert(pending.includes('服务态度'));
assert(pending.includes('服务及时'));
assert(pending.includes('技术水平'));
assert(pending.includes('表达清晰'));
assert(pending.includes('评价说明'));
assert(pending.includes('请输入评价说明'));
assert(pending.includes('签名'));
assert(pending.includes('点击签名'));
assert(pending.includes('提交'));
assert(!pending.includes('确认并提交客户评价'));
const sending=render({ticketNo:'SC-test',projectName:'隔离项目',receivedAt:null,ready:true,evaluation:null},{pending:true});
assert(sending.includes('正在提交'));
const completed=render({ticketNo:'SC-test',projectName:'隔离项目',createdAt:'2026-12-16T02:00:00Z',resolvedAt:'2026-12-16T09:00:00Z',receivedAt:'2026-12-16T10:00:00Z',ready:true,evaluation:{resolved:'已解决',serviceAttitudeRating:4,serviceTimelinessRating:5,technicalLevelRating:3,clarityRating:2,comment:'调试服务满意',signatureData:'data:image/png;base64,fixture',submitterAccount:'微信用户',submitterPhone:'13800000000',submitterLoginProvider:'wechat'}});
assert(completed.includes('评价已提交'));
assert(completed.includes('提交时间：'));
assert(completed.includes('是否已解决：已解决'));
assert(completed.includes('服务态度：4 星'));
assert(completed.includes('评价说明：调试服务满意'));
assert(completed.includes('提交账户：微信用户'));
assert(completed.includes('提交手机号：13800000000'));
assert(completed.includes('登录来源：wechat'));
assert(!completed.includes('点击签名'));
const invalid=render(undefined,{error:new Error('403')});
assert(invalid.includes('调试客户评价链接不可用'));
console.log('PASS: debugging customer page renders service evaluation form, submitting and submitted states');
