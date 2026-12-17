const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const root = path.resolve(__dirname, '..');
let values, stateIndex, mutation, requests;
const info = {revision: 7, canTransfer: true, internalOptions: [{id:'new-person',name:'新调试人'}], externalState:null};
function load(relative) {
 const file=path.join(root,relative), m=new Module(file,module);m.paths=module.paths;
 m.require=name=>{
  if(name.endsWith('.css'))return {};
  if(name==='react')return {...React,useState:()=>[values[stateIndex++],()=>{}]};
  if(name==='@tanstack/react-query')return {useQuery:()=>({data:info}),useMutation:options=>{mutation=options;return {mutate:value=>requests.push(value),isPending:false};},useQueryClient:()=>({})};
  if(name.includes('getAxiosForBackend'))return {axiosForBackend:{post:async(...args)=>requests.push(args)}};
  if(name==='sonner')return {toast:{}};
  if(name.includes('components/ui/'))return new Proxy({}, {get:(_,key)=>({children,...props})=>React.createElement(key==='Button'?'button':'div',key==='Button'?{disabled:props.disabled}:null,children)});
  if(name.includes('requirement-visibility'))return {};
  if(name.endsWith('api-error'))return {};
  return require(name);
 };
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,file);
 return m.exports;
}
const pc=load('client/src/delivery/legacy/pages/ticket-detail/DeliveryProviderTransferFields.tsx').DebugTransferDialog;
const mobile=load('client/src/delivery/legacy/pages/m/components/DebuggingTransferActions.tsx').default;
function nodes(tree,result=[]){if(!tree||typeof tree!=='object')return result;if(Array.isArray(tree)){tree.forEach(x=>nodes(x,result));return result;}result.push(tree);nodes(tree.props?.children,result);return result;}
for(const [name,Component] of [['PC',pc],['手机',mobile]])test(name+'先单选再填写，统一提交按方向发送且外部不携带人员',async()=>{
 for(const direction of ['', 'internal','external']){
  values=['',direction];stateIndex=0;requests=[];
  const tree=Component({document:{ticketId:'order',revision:7},ticketId:'order',refresh:async()=>{}});
  const html=renderToStaticMarkup(tree);
  assert.match(html,/是否转派给内部调试服务商/);
  assert.equal((html.match(/type="radio"/g)||[]).length,2);
  assert.equal(html.includes('新的内部调试服务商'),direction==='internal');
  const submit=nodes(tree).find(x=>x.props?.children==='确认并推送');
  assert(submit);assert.equal(!!submit.props.disabled,direction!=='external');
  if(direction==='external'){submit.props.onClick();assert.deepEqual(requests,['external']);requests=[];await mutation.mutationFn('external');assert.deepEqual(requests, [['/api/delivery-migrated/debugging/tickets/order/transfer/external',{revision:7}]]);}
 }
 values=['new-person','internal'];stateIndex=0;requests=[];
 const tree=Component({document:{ticketId:'order',revision:7},ticketId:'order',refresh:async()=>{}});
 const submit=nodes(tree).find(x=>x.props?.children==='确认并推送');assert.equal(submit.props.disabled,false);
 submit.props.onClick();assert.deepEqual(requests,['internal']);requests=[];await mutation.mutationFn('internal');
 assert.deepEqual(requests,[['/api/delivery-migrated/debugging/tickets/order/transfer/internal',{revision:7,staffId:'new-person'}]]);
});
