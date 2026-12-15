// node scripts/check-briefing-files.cjs  (optional: pipe Feishu blocks JSON as --stdin)
const assert = require('node:assert/strict');
const ts=require('typescript'),Module=require('module'),resolve=Module._resolveFilename;
Module._resolveFilename=function(id,...args){return resolve.call(this,id.startsWith('@shared/')?process.cwd()+'/shared/'+id.slice(8):id,...args)};
require.extensions['.tsx']=require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(require('fs').readFileSync(f,'utf8'),{fileName:f,compilerOptions:{module:1,target:9,jsx:4,experimentalDecorators:true,esModuleInterop:true}}).outputText,f);

const {DeliveryBaseReader} = require('../server/modules/delivery/base-reader.service');
const {ProviderAssignmentService} = require('../server/modules/delivery/provider-assignment.service');
const {readDeliveryFieldValues} = require('../shared/delivery-source/delivery-fields');
const {Logger,ServiceUnavailableException} = require('@nestjs/common');
const file = (title, token) => ({obj_type:12, title, url:'https://akeparking.feishu.cn/file/'+token});
const mention = mention_doc => ({text:{elements:[{mention_doc}]}});
const one = file('施工.pdf','A'), two = file('调试.pdf','B');
const reader = new DeliveryBaseReader();
reader.token = async () => 'fixture';
const service = Object.create(ProviderAssignmentService.prototype);
service.base = reader;
service.get = async () => ({});
service.job = async () => ({state:'pending'});
service.member = async () => true;
service.refreshCard = async () => {};
service.debugNotifications = {enqueue:async()=>{}, deliver:async()=>{}};
const staffId = 'a33e7b4a-ccf2-4ffd-b67e-c75cd9873529';
const row = {ticketType:'delivery',needConstruction:true,projectId:'1',currentNode:'construction',
  status:'pending_dispatch',deliveryRevision:1,dispatchMode:'onsite'};
let saved;
service.db = { transaction: async run => {
  const locks = [row, {paramValue:'{}'}];
  await run({
    select: fields => ({from:()=>({where:()=>fields ? [{id:staffId,status:'active'}] : {for:()=>[locks.shift()]}})}),
    update:()=>({set:values=>({where:()=>{if(values.deliveryFields) saved=readDeliveryFieldValues(values.deliveryFields)}})}),
    insert:()=>({values:async()=>{}}),
  });
}};
const input = {constructionStaffId:staffId, debugStaffId:staffId, revision:1,
  constructionChecklistUrl:'https://example.org/list', constructionProjectList:one.title, debugProjectList:two.title};
const submit = changes => service.complete('1',{...input,...changes},'user');
const list = () => service.projectListOptions('1','user',[]);
async function check(){
  if(process.argv.includes('--stdin')){
    const data = JSON.parse(require('fs').readFileSync(0,'utf8').replace(/^\uFEFF/,''));
    reader.json = async()=>({data});
    const expected = data.items.flatMap(b=>b.text?.elements??[]).map(e=>e.mention_doc)
      .filter(m=>m?.obj_type===12).map(m=>({id:m.title,name:m.title,url:m.url}));
    assert.ok(expected.length);
    assert.deepEqual((await list()).items,expected);
    console.log('Document matches:',expected.map(f=>f.name));
  }
  reader.json = async path => ({data:path.includes('page_token=next') ?
    {items:[mention(two),mention(one)]} :
    {items:[mention(one),mention({...two,obj_type:2})],has_more:true,page_token:'next'}});
  assert.deepEqual((await list()).items.map(i=>i.url),[one.url,two.url]);
  await assert.rejects(submit({constructionProjectList:'无效'}),{status:400});
  await assert.rejects(submit({debugProjectList:'无效'}),{status:400});
  await assert.rejects(submit({debugProjectList:''}),{status:400});
  await assert.rejects(submit({constructionProjectListUrl:'bad'}),{status:400});
  await submit({constructionProjectListUrl:two.url});
  assert.equal(saved.constructionProjectListUrl,one.url);
  assert.equal(saved.debugProjectListUrl,two.url);
  const complete = saved;
  await submit({debugStaffId:'',debugProjectList:''});
  assert.equal(saved.debugProjectListUrl,'');
  assert.equal(saved.debugProjectList,'');
  reader.json = async()=>({data:{items:[]}});
  assert.deepEqual((await list()).items,[]);
  await assert.rejects(submit({}),{status:400});
  reader.json = async()=>{throw new ServiceUnavailableException('权限不足')};
  await assert.rejects(list(),/管理员/);
  const warn = Logger.warn;
  let warnings = 0;
  Logger.warn = ()=>{warnings++};
  try {await submit({constructionProjectListUrl:two.url})} finally {Logger.warn=warn}
  assert.equal(warnings,1);
  assert.equal(saved.constructionProjectList,one.title);
  assert.equal(saved.constructionProjectListUrl,'');
  console.log('PASS list, submission, validation, fallback, storage');
  checkViews(complete);
}
check().catch(e=>{console.error(e);process.exitCode=1});
function checkViews(complete){
  const {createElement:h, Fragment} = require('react');
  const {renderToStaticMarkup:render} = require('react-dom/server');
  const original = Module._load;
  let queries;
  const wrappers = new Proxy({}, {get:()=>Fragment});
  Module._load = function(id,parent,...args){
    if(id==='@tanstack/react-query')return {useQuery:({queryKey})=>({data:queries[queryKey[0]]}),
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
  for(const values of [complete,readDeliveryFieldValues({constructionProjectList:one.title,debugProjectList:two.title})]){
    const document={values,source:{},materialRows:[],subsystems:[],revision:1};
    queries={'provider-assignment':{...values,needsDebug:true,job:{state:'complete'}},'delivery-fields':document};
    for(const view of [h(page),h(details,{data:{document,people:[]}}),h(panel,{ticket:{id:'1'}}),h(mobile,{work:{info:values}})]){
      const html=render(view);
      for(const f of [one,two]){
        assert.ok(html.includes(f.title),view.type.name);
        assert.equal(html.includes('href="'+f.url+'"'),values===complete,view.type.name);
      }
      if(values===complete)assert.ok(html.includes('target="_blank"'));
    }
  }
  queries={'provider-assignment':{canComplete:true,job:{state:'pending'}},'assignment-project-lists':{items:[]}};
  assert.match(render(h(page)),/暂无文件/);
  queries['assignment-project-lists'].items=[one,two].map(f=>({id:f.title,name:f.title,url:f.url}));
  assert.ok(render(h(page)).includes(two.title));
  console.log('PASS form, completion, details dialog, PC, H5, historical records');
}
