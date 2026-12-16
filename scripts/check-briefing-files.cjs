// node scripts/check-briefing-files.cjs
const assert = require('node:assert/strict');
const ts=require('typescript'),Module=require('module'),resolve=Module._resolveFilename;
Module._resolveFilename=function(id,...args){return resolve.call(this,id.startsWith('@shared/')?process.cwd()+'/shared/'+id.slice(8):id,...args)};
require.extensions['.tsx']=require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(require('fs').readFileSync(f,'utf8'),{fileName:f,compilerOptions:{module:1,target:9,jsx:4,experimentalDecorators:true,esModuleInterop:true}}).outputText,f);

const {
  CONSTRUCTION_BRIEFING_FILES: constructionFiles,
  DEBUG_BRIEFING_FILES: debugFiles,
  briefingFilesFor,
} = require('../server/modules/delivery/briefing-files.config');
const {ProviderAssignmentService} = require('../server/modules/delivery/provider-assignment.service');
const {readDeliveryFieldValues} = require('../shared/delivery-source/delivery-fields');
const [one,two] = constructionFiles.map(f=>({...f,title:f.name}));
const service = Object.create(ProviderAssignmentService.prototype);
service.base = {search:async()=>{throw Error("不得读取飞书基础资料")}};
service.get = async () => ({});
service.job = async () => ({state:'pending'});
service.member = async () => true;
service.refreshCard = async () => {};
service.debugNotifications = {enqueue:async()=>{}, deliver:async()=>{}};
const staffId = 'a33e7b4a-ccf2-4ffd-b67e-c75cd9873529';
const providerId = 'b33e7b4a-ccf2-4ffd-b67e-c75cd9873529';
service.fields = {resolveManager:async()=>({gridId:'fixture-grid',staffId})};
service.eligibleExternalStaff = async () => [{id:staffId,name:'测试人员',providerId}];
service.materializeExternalStaff = async person => ({id:person.id,status:'active',platformUserId:null});
const row = {ticketType:'delivery',needConstruction:true,projectId:'1',currentNode:'construction',
  status:'pending_dispatch',deliveryRevision:1,dispatchMode:'onsite'};
let saved;
service.db = { transaction: async run => {
  const locks = [row, {paramValue:'{}'}];
  await run({
    select: fields => ({from:()=>({where:()=>fields ? [{id:staffId,status:'active'}] : {for:()=>[locks.shift()],then:resolve=>Promise.resolve([{id:staffId,name:'测试网格员',status:'active',platformUserId:'fixture-user'}]).then(resolve)}})}),
    update:()=>({set:values=>({where:()=>{if(values.deliveryFields) saved=readDeliveryFieldValues(values.deliveryFields)}})}),
    insert:()=>({values:async()=>{}}),
  });
}};
const input = {constructionProviderId:providerId, constructionStaffId:staffId,
  debugProviderId:'', debugStaffId:'', revision:1,
  constructionChecklistUrl:'https://example.org/list', constructionProjectList:one.title, debugProjectList:''};
const submit = changes => service.complete('1',{...input,...changes},'user');
const list = purpose => service.projectListOptions('1','user',[],purpose);
async function check(){
  assert.deepEqual((await list('construction')).items,constructionFiles);
  assert.deepEqual((await list('debugging')).items,debugFiles);
  assert.deepEqual(briefingFilesFor('construction'),constructionFiles);
  assert.deepEqual(briefingFilesFor('debugging'),debugFiles);
  assert.equal(constructionFiles.length,4);
  assert.equal(debugFiles.length,6);
  for(const file of debugFiles) assert(!constructionFiles.some(item=>item.url===file.url));
  await submit({debugProviderId:providerId,debugStaffId:staffId,debugProjectList:debugFiles[0].name});
  assert.equal(saved.debugProjectListUrl,debugFiles[0].url);
  await assert.rejects(submit({constructionProjectList:debugFiles[0].name}),/施工交底资料选项无效/);
  await assert.rejects(submit({
    debugProviderId:providerId, debugStaffId:staffId,
    debugProjectList:one.title,
  }),/调试交底资料选项无效/);
  await assert.rejects(submit({debugProviderId:'', debugStaffId:staffId, debugProjectList:''}),/请先选择调试服务商/);
  await assert.rejects(submit({constructionProjectList:'无效'}),{status:400});
  await assert.rejects(submit({debugProjectList:'无效'}),{status:400});
  await assert.rejects(submit({constructionProjectListUrl:'bad'}),{status:400});
  await submit({debugStaffId:'',debugProjectList:''});
  assert.equal(saved.constructionProjectListUrl,one.url);
  assert.equal(saved.debugProjectListUrl,'');
  assert.equal(saved.debugProjectList,'');
  const historicTarget = structuredClone(readDeliveryFieldValues({
    constructionProjectList:one.title,constructionProjectListUrl:one.url,
    debugProjectList:'历史调试资料.pdf',debugProjectListUrl:'https://example.org/historic-debug.pdf',
  }));
  const historic = new Proxy(historicTarget,{set(target,prop,value){
    if(prop==='debugProjectList'||prop==='debugProjectListUrl')console.trace('mutate',prop,value);
    target[prop]=value;return true;
  }});
  await submit({constructionProjectListUrl:two.url});
  assert.equal(saved.constructionProjectListUrl,one.url);
  console.log('PASS purpose sources, cross-source rejection, clearing, submission, storage');
  checkViews(historic);
}
check().catch(e=>{console.error(e);process.exitCode=1});
function checkViews(historic){
  global.window={location:{origin:'https://m9odojouw5.feishuapp.com'}};
  const {createElement:h, Fragment} = require('react');
  const {renderToStaticMarkup:render} = require('react-dom/server');
  const original = Module._load;
  let queries;
  const wrappers = new Proxy({}, {get:()=>Fragment});
  Module._load = function(id,parent,...args){
    if(id==='@tanstack/react-query')return {useQuery:({queryKey})=>({data:typeof queries[queryKey[0]]==='function'?queries[queryKey[0]](queryKey[2]):queries[queryKey[0]]}),
      useQueryClient:()=>({}),useMutation:()=>({}),useInfiniteQuery:()=>({})};
    if(id==='react-router-dom')return {Link:Fragment,useParams:()=>({id:'1'}),useSearchParams:()=>[new URLSearchParams()]};
    if(id.startsWith('@client/')||id.startsWith('@/')||id.startsWith('@lark-apaas/')||
      id==='../utils'||id.endsWith('/user-display'))return wrappers;
    return original.call(this,id,parent,...args);
  };
  const load = path=>require('../client/src/delivery/'+path+'.tsx').default;
  const page=load('ProviderAssignmentPage'), details=load('ProviderAssignmentDetails');
  const panel=load('legacy/pages/ticket-detail/DeliveryFieldsPanel'), mobile=load('legacy/pages/m/components/WorkInfoDetails');
  Module._load = original;
  for(const values of [historic,readDeliveryFieldValues({constructionProjectList:one.title})]){
    const document={values,source:{},materialRows:[],subsystems:[],missingFields:[],revision:1,
      providerStaffNames:{constructionStaffName:null,debugStaffName:null,assistDebugStaffName:null},
      constructionTransferState:{canTransfer:false,reason:'测试'}};
    const pageData={...values,needsDebug:true,job:{state:'complete'}};
    const currentValues=values;
    Object.defineProperty(pageData,'debugProjectList',{get:()=>currentValues===historic?historic.debugProjectList:currentValues.debugProjectList,enumerable:true});
    Object.defineProperty(pageData,'debugProjectListUrl',{get:()=>currentValues===historic?historic.debugProjectListUrl:currentValues.debugProjectListUrl,enumerable:true});
    queries={'provider-assignment':pageData,'delivery-fields':document};
    for(const view of [h(page),h(details,{data:{document,people:[]}}),h(panel,{ticket:{id:'1'}}),h(mobile,{work:{info:values,context:{title:'测试工单',status:'pending_construction',currentNode:'construction'}}})]){
      const html=render(view);
    for(const f of [one]){
      assert.ok(html.includes(f.title),view.type.name);
      assert.equal(html.includes('href="'+f.url+'"'),values===historic,view.type.name);
    }
    if(values===historic&&view.type.name!=='ProviderAssignmentPage'){
      assert.ok(html.includes('历史调试资料.pdf'),view.type.name+' missing debug\n'+html);
      assert.equal(html.includes('href="https://example.org/historic-debug.pdf"'),values===historic,view.type.name);
    }
    if(values===historic)assert.ok(html.includes('target="_blank"'));
    }
  }
  const projectLists = purpose => purpose === 'debugging'
    ? {items:[{id:two.title,name:two.title,url:two.url}]}
    : {items:[{id:one.title,name:one.title,url:one.url}]};
  queries={'provider-assignment':{canComplete:true,needsDebug:true,job:{state:'pending'}},'assignment-project-lists':projectLists};
  const queryMock=(queryKey)=>({data:typeof queries[queryKey[0]]==='function'?queries[queryKey[0]](queryKey[2]):queries[queryKey[0]]});
  Module._load = function(id,parent,...args){
    if(id==='@tanstack/react-query')return {useQuery:({queryKey})=>queryMock(queryKey),
      useQueryClient:()=>({}),useMutation:()=>({}),useInfiniteQuery:()=>({})};
    if(id==='react-router-dom')return {Link:Fragment,useParams:()=>({id:'1'}),useSearchParams:()=>[new URLSearchParams()]};
    if(id.startsWith('@client/')||id.startsWith('@/')||id.startsWith('@lark-apaas/')||
      id==='../utils'||id.endsWith('/user-display'))return wrappers;
    return original.call(this,id,parent,...args);
  };
  queries['assignment-project-lists']=()=>({items:[]});
  assert.match(render(h(page)),/暂无施工交底资料/);
  queries['assignment-project-lists']=projectLists;
  console.log('PASS form, completion, details dialog, PC, H5, historical records');
}
