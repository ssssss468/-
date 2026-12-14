const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript'),React=require(root+'/node_modules/react'),{renderToStaticMarkup}=require(root+'/node_modules/react-dom/server');
const cache=new Map();
function shared(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);cache.set(file,m);m.paths=Module._nodeModulePaths(root);const req=m.require.bind(m);m.require=id=>id.startsWith('.')?shared(path.resolve(path.dirname(file),id)+'.ts'):req(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const {briefingState}=shared(root+'/shared/delivery-source/briefing.ts'),construction=shared(root+'/shared/delivery-source/construction-execution.ts'),debugging=shared(root+'/shared/delivery-source/debugging-execution.ts'),rules=shared(root+'/shared/delivery-source/task-submit-validation.ts');
const attachment={name:'附件',url:'https://example.com/file',filePath:'debugging/id/file'};
assert(rules.briefingSubmitErrors(briefingState.parse({}),true).length);
assert.deepEqual(rules.briefingSubmitErrors({appointmentAt:'2026-12-10T10:00:00Z',files:[attachment]},true),[]);
const empty=construction.constructionDraftSchema.parse({});
assert(construction.constructionCommandSchema.safeParse({action:'save',revision:0,draft:empty}).success);
assert(rules.constructionSubmitErrors({requirementsReady:true,requirements:[]},empty).includes('隐蔽工程随工记录表'));
const complete={...empty,hiddenRecords:[{part:'部位',item:'项目',spec:'规格',quantity:'1'}],files:{before:[attachment]}};
assert.deepEqual(rules.constructionSubmitErrors({requirementsReady:true,requirements:[{key:'before',label:'现场图',min:1,max:2}]},complete),[]);
assert(rules.constructionSubmitErrors({requirementsReady:false,requirements:[]},complete).length);
assert(debugging.debuggingCommand.safeParse({action:'save',revision:0,draft:{values:{},files:{}}}).success);
assert(debugging.debuggingTaskErrors('inspection',{values:{},files:{}},[]).length);
assert.deepEqual(debugging.debuggingTaskErrors('inspection',{values:{equipmentConsistent:'一致',constructionResult:'合格'},files:{}},[]),[]);
assert(debugging.debuggingTaskErrors('inspection',{values:{equipmentConsistent:'不一致',constructionResult:'合格'},files:{}},[]).includes('不一致说明'));

function render(panel,doc,states,props={}){
 const buttons=[],commands=[],inputs=[];let index=0;
 const file=root+'/client/src/delivery/legacy/'+panel,m=new Module(file,module);m.paths=Module._nodeModulePaths(root);const req=m.require.bind(m);
 const box=p=>React.createElement('div',null,p.children);
 m.require=id=>{
  if(id==='react')return {...React,useEffect:()=>{},useRef:()=>({current:null}),useState:initial=>[index<states.length?states[index++]:typeof initial==='function'?initial():initial,()=>{}]};
  if(id==='@tanstack/react-query')return {useQuery:()=>({data:doc,isLoading:false,isError:false}),useMutation:()=>({isPending:false,mutate:body=>commands.push(body)}),useQueryClient:()=>({})};
  if(id.startsWith('@shared/'))return id.endsWith('/api.interface')?{...construction,getTicketStatusLabel:v=>v}:shared(root+'/shared/'+id.slice(8)+'.ts');
  if(id.includes('/ui/button'))return {Button:p=>{buttons.push(p);return React.createElement('button',{disabled:p.disabled},p.children)}};
  if(id.includes('/ui/input'))return {Input:p=>{inputs.push(p);return React.createElement('input',{disabled:p.disabled,type:p.type})}};
  if(id.includes('/ui/'))return new Proxy({},{get:()=>box});
  if(id.includes('ConstructionCheckinMap'))return {__esModule:true,default:box};if(id.includes('amap-checkin'))return {};if(id.includes('TicketAttachment'))return {TicketAttachment:box};
  if(id.includes('/tickets/format'))return {formatDateTime:v=>v};
  if(id.includes('api-error'))return {getErrorMessage:()=>''};
  if(id==='qrcode')return {};
  if(id==='sonner')return {toast:{}};
  if(id.includes('resolveAppUrl'))return {resolveAppUrl:value=>value};if(id.startsWith('@lark-apaas/'))return {};
  return req(id);
 };
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
 const html=renderToStaticMarkup(React.createElement(m.exports.default,{ticketId:'id',...props}));
 const label=b=>React.Children.toArray(b.children).join('');
 return {html,commands,inputs,button:name=>{const found=buttons.find(b=>label(b)===name);assert(found,panel+' missing '+name);return found;},labels:buttons.map(label)};
}
let result=render('pages/m/components/BriefingPanel.tsx',{revision:0,state:briefingState.parse({}),canTrain:true,canEdit:true,actorStaffId:'a',workerStaffId:'b'},['','',[],false,false,false]);
assert(!result.button('暂存').disabled);assert(result.button('提交').disabled);result.button('暂存').onClick();assert.equal(result.commands[0].action,'save');
result=render('pages/m/components/BriefingPanel.tsx',{revision:0,state:briefingState.parse({appointmentAt:'2026-12-10T10:00:00Z'}),canTrain:true,canEdit:true,actorStaffId:'a',workerStaffId:'b'},['','',[attachment],false,false,false]);
assert(!result.button('提交').disabled);result.button('提交').onClick();assert.equal(result.commands[0].action,'submit');
for(const canEdit of [true,false]){
 result=render('pages/m/components/AcceptanceExecutionPanel.tsx',{canEdit,state:'pending',requirement:'online',files:[],note:''},[[],'',false]);
 assert.equal(!!result.button('暂存').disabled,!canEdit);assert(result.button('提交').disabled);
}
result=render('pages/m/components/AcceptanceExecutionPanel.tsx',{canEdit:true,state:'pending',requirement:'online',files:[],note:''},[[attachment],'',false]);assert(!result.button('提交').disabled);
for(const canEdit of [true,false]){
 result=render('pages/m/components/DebuggingExecutionPanel.tsx',{canEdit,status:'pending_debugging',state:debugging.debuggingState.parse({}),fields:{debugMode:'remote',values:{subsystemIds:[]},subsystems:[],surveyAttachments:[]}},[{values:{},files:{}},false,'service','inspection',false,'','']);
 assert.equal(!!result.button('暂存').disabled,!canEdit);assert(result.button('提交').disabled);
}
result=render('pages/m/components/DebuggingExecutionPanel.tsx',{canEdit:true,status:'pending_debugging',state:debugging.debuggingState.parse({}),fields:{debugMode:'remote',values:{subsystemIds:[]},subsystems:[],surveyAttachments:[]}},[{values:{equipmentConsistent:'一致',constructionResult:'合格'},files:{}},true,'service','inspection',false,'','']);assert(!result.button('提交').disabled);
result=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({signIn:{time:'now',longitude:113,latitude:23,address:''}}),requirementsReady:true,requirements:[]},['finish',empty,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});assert(!result.button('暂存').disabled);assert(result.button('提交').disabled);
result=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({signIn:{time:'now',longitude:113,latitude:23,address:''}}),requirementsReady:true,requirements:[]},['finish',complete,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});assert(!result.button('提交').disabled);
console.log('PASS: all task actions visible; incomplete drafts may save; required fields gate submission; future tasks cannot submit');

// Exercise the real briefing command: saving must never imply submission/signature.
const serviceFile=root+'/server/modules/delivery/legacy/modules/ticket/briefing.service.ts',serviceModule=new Module(serviceFile,module);
serviceModule.paths=Module._nodeModulePaths(root);
class BusinessError extends Error{}
const decorator=()=>()=>{};
serviceModule.require=id=>{if(id==='zod')return require(root+'/node_modules/zod');if(id==='node:crypto')return require(id);
 if(id==='@nestjs/common')return {Optional:decorator,Inject:decorator,Injectable:decorator,BadRequestException:BusinessError,NotFoundException:BusinessError,ForbiddenException:BusinessError,ConflictException:BusinessError};
 if(id==='./amap-checkin-address')return {resolveCheckinAddress:async()=> '测试定位地址'};if(id==='@lark-apaas/fullstack-nestjs-core')return {};
 if(id==='drizzle-orm')return {and:()=>null,eq:()=>null,sql:()=>null};
 if(id.startsWith('@shared/'))return shared(root+'/shared/'+id.slice(8)+'.ts');
 if(id.endsWith('/schema'))return {staff:{},ticket:{},ticketExecRecord:{}};
 return {};
};
serviceModule._compile(ts.transpileModule(fs.readFileSync(serviceFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,serviceFile);
let acting='trainer',writes=0;const row={currentNode:'construction',status:'pending_construction',deliveryRevision:0,constructionExecution:construction.constructionStateSchema.parse({})};
const db={update:()=>({set:value=>({where:()=>({returning:async()=>{writes++;Object.assign(row,value);return [{id:'id'}]}})})}),insert:()=>({values:async()=>{}})};
const service=new serviceModule.exports.BriefingService(db,{getTicketOrThrow:async()=>row,writeLog:async()=>{},nextExecRecordNo:async()=> 'R'},{});
service.get=async()=>({ticketId:'id',revision:row.deliveryRevision,state:row.constructionExecution.briefing,actorStaffId:acting,canTrain:acting==='trainer',canConfirm:acting==='worker',workerStaffId:'worker'});
const send=body=>service.command('id',{...body,revision:row.deliveryRevision},'user');
(async()=>{
 await send({action:'save',files:[]});assert.equal(row.constructionExecution.briefing.submittedAt,null);
 const before=writes;await assert.rejects(send({action:'submit',files:[]}),/请补齐/);assert.equal(writes,before);
 await send({action:'appointment',appointmentAt:'2026-12-10T10:00:00Z'});
 await send({action:'save',files:[attachment]});acting='worker';
 const signature={...attachment,filePath:'briefing/id/signatures/handwriting.png'};
 await assert.rejects(send({action:'confirm',file:signature}),/提交交底资料后再签字/);
 acting='trainer';await send({action:'submit',files:[attachment]});assert(row.constructionExecution.briefing.submittedAt);assert.equal(row.status,'pending_construction');
 await send({action:'save',files:[attachment]});assert(row.constructionExecution.briefing.submittedAt);
 const edited={...attachment,name:'修改后的交底资料'};await send({action:'save',files:[edited]});assert.equal(row.constructionExecution.briefing.submittedAt,null);
 await send({action:'submit',files:[edited]});acting='worker';await send({action:'confirm',file:signature});assert(row.constructionExecution.briefing.signature);
 console.log('PASS: real briefing save/submit/signature lifecycle; drafts do not advance; incomplete submission rejected without writes');
})().catch(error=>{console.error(error);process.exitCode=1});
const signatureBase={revision:0,state:briefingState.parse({}),canTrain:false,canConfirm:true,canEdit:true,actorStaffId:'worker',workerStaffId:'worker'};
let signatureView=render('pages/m/components/BriefingPanel.tsx',signatureBase,['','',[],false,false,false],{purpose:'signature'});
assert(!signatureView.html.includes('预约交底时间'));assert(!signatureView.html.includes('由调试人员填写'));assert(!signatureView.labels.includes('提交'));
signatureView=render('pages/m/components/BriefingPanel.tsx',{...signatureBase,state:briefingState.parse({appointmentAt:'2026-12-11',submittedAt:'now',files:[attachment]})},['','',[attachment],false,false,false],{purpose:'signature'});
assert(signatureView.labels.includes('提交签字确认'));assert(!signatureView.labels.includes('暂存'));assert(!signatureView.html.includes('type="datetime-local"'));
console.log('PASS: signature view hides trainer fields before submission and only exposes worker confirmation after submission');let freeEdit=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({}),appointmentAt:null,requirementsReady:true,requirements:[]},['execution',empty,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});
assert(!freeEdit.button('暂存').disabled);freeEdit.button('暂存').onClick();assert.equal(freeEdit.commands[0].action,'save');
for(const label of ['1. 预约上门','2. 签到','3. 施工影像','4. 完工影像'])assert(!freeEdit.button(label).disabled);
freeEdit=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({}),appointmentAt:null,requirementsReady:true,requirements:[]},['appointment',empty,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});
const appointmentInput=freeEdit.inputs.find(input=>input.type==='datetime-local');assert(appointmentInput);appointmentInput.onChange({target:{value:'2026-12-11T09:30'}});assert.equal(freeEdit.commands[0].action,'appointment');assert(Number.isFinite(Date.parse(freeEdit.commands[0].appointmentAt)));assert(!freeEdit.labels.includes('保存预约上门时间'));
console.log('PASS: unsigned construction can edit all steps and save; one timestamp input automatically saves appointment');const constructionServiceFile=root+'/server/modules/delivery/legacy/modules/ticket/construction-execution.service.ts',cm=new Module(constructionServiceFile,module);cm.paths=Module._nodeModulePaths(root);cm.require=serviceModule.require;
cm._compile(ts.transpileModule(fs.readFileSync(constructionServiceFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,constructionServiceFile);
const cr={id:'c',ticketType:'delivery',currentNode:'construction',status:'pending_construction',deliveryRevision:0,constructionExecution:construction.constructionStateSchema.parse({}),appointmentAt:null};
const cs=new cm.exports.ConstructionExecutionService({insert:()=>({values:async()=>{}})},{getTicketOrThrow:async()=>cr,nextExecRecordNo:async()=> 'R',writeLog:async()=>{}},{get:async()=>({projectName:'项目'})},{requireWorker:async()=>{}},{});
cs.get=async()=>({ticketId:'c',revision:cr.deliveryRevision,appointmentAt:cr.appointmentAt?.toISOString()??null,state:cr.constructionExecution,requirementsReady:false,requirements:[],needsCustomer:true});
cs.persist=async(_,state,patch)=>{cr.constructionExecution=state;Object.assign(cr,patch);cr.deliveryRevision++};
const constructionSend=body=>cs.command('c',{...body,revision:cr.deliveryRevision},'user');
(async()=>{
 await constructionSend({action:'qr'});const earlyToken=cr.constructionExecution.customerToken;assert(/^[a-f0-9]{64}$/.test(earlyToken));assert.equal(cr.status,'pending_construction');assert.equal(cr.constructionExecution.submittedAt,null);assert.equal((await cs.customerView('c',earlyToken)).ready,false);await constructionSend({action:'qr'});assert.equal(cr.constructionExecution.customerToken,earlyToken);await assert.rejects(cs.confirmCustomer('c',earlyToken),/当前不能确认/);
 await constructionSend({action:'save',draft:empty});assert.equal(cr.status,'pending_construction');assert.equal(cr.constructionExecution.submittedAt,null);
 await assert.rejects(constructionSend({action:'submit',draft:complete}),/提交前请先完成签到/);
 await assert.rejects(constructionSend({action:'sign',longitude:113,latitude:23}),/预约上门时间/);
 await constructionSend({action:'appointment',appointmentAt:'2026-12-11T10:00:00Z'});
 await constructionSend({action:'sign',longitude:113,latitude:23});assert(cr.constructionExecution.signIn);assert.equal(cr.status,'in_progress');await assert.rejects(constructionSend({action:'sign',longitude:113,latitude:23}),/重复签到/);const originalTime='2026-12-10T01:00:00.000Z';cr.constructionExecution.signIn={time:originalTime,longitude:0,latitude:0,address:''};cr.checkinAt=new Date(originalTime);await constructionSend({action:'sign',longitude:113.1,latitude:23.03});assert.equal(cr.constructionExecution.signIn.time,originalTime);assert.equal(cr.constructionExecution.signIn.address,'测试定位地址');assert.equal(cr.checkinAt.toISOString(),originalTime);
 const beforeGet=cs.get;cs.get=async()=>({...await beforeGet(),requirementsReady:true});cs.reviews={requireReviewer:async user=>{if(user!=='reviewer')throw new BusinessError('仅审核群成员')}};
 await constructionSend({action:'submit',draft:complete});assert.equal(cr.status,'pending_internal_acceptance');assert.equal(cr.constructionExecution.review.result,'pending');
 await assert.rejects(cs.review('c',{revision:cr.deliveryRevision,approve:true,reason:''},'other'),/审核群成员/);
 await assert.rejects(cs.review('c',{revision:cr.deliveryRevision,approve:false,reason:''},'reviewer'),/不通过原因/);
 await cs.review('c',{revision:cr.deliveryRevision,approve:false,reason:'影像需补齐'},'reviewer');assert.equal(cr.status,'in_progress');assert.equal(cr.constructionExecution.submittedAt,null);assert.equal(cr.constructionExecution.review.reason,'影像需补齐');assert(cr.constructionExecution.draft.hiddenRecords.length);
 await constructionSend({action:'submit',draft:complete});await cs.review('c',{revision:cr.deliveryRevision,approve:true,reason:''},'reviewer');assert.equal(cr.status,'pending_customer_acceptance');assert.equal(cr.constructionExecution.review.result,'approved');
 await assert.rejects(cs.review('c',{revision:cr.deliveryRevision,approve:true,reason:''},'reviewer'),/没有待审核/);
 console.log('PASS: submitted construction awaits review; unauthorized review and blank rejection denied; reject preserves draft and supports resubmit; approve continues original branch');
 console.log('PASS: real construction saves before sign-in; submit still requires sign-in; saved timestamp enables sign-in');
})().catch(error=>{console.error(error);process.exitCode=1});const acceptanceStates=(qr='')=>['customer',empty,false,'',false,qr,false];
const acceptanceDoc={revision:0,state:construction.constructionStateSchema.parse({}),requirementsReady:true,requirements:[],needsCustomer:true};
let customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',acceptanceDoc,acceptanceStates(),{ticket:{id:'id',currentNode:'construction'}});
assert(!customerView.html.includes('请先在完工影像节点提交资料'));assert(customerView.html.includes('尚未确认'));assert(customerView.labels.includes('重新生成二维码'));assert(customerView.labels.includes('暂存'));assert(customerView.labels.includes('提交'));assert(customerView.labels.includes('5. 验收'));
customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{...acceptanceDoc,state:construction.constructionStateSchema.parse({submittedAt:'2026-12-11T00:00:00Z',customerToken:'token'})},acceptanceStates('data:image/png;base64,test'),{ticket:{id:'id',currentNode:'construction'}});
assert(customerView.html.includes('请客户扫码确认施工验收'));assert(customerView.html.includes('尚未确认'));
customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{...acceptanceDoc,state:construction.constructionStateSchema.parse({submittedAt:'2026-12-11T00:00:00Z',customerReceivedAt:'2026-12-11T01:00:00Z'})},acceptanceStates(),{ticket:{id:'id',currentNode:'construction'}});
assert(customerView.html.includes('客户已确认验收'));assert(customerView.html.includes('客户确认时间'));assert(!customerView.html.includes('尚未确认'));
customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{...acceptanceDoc,needsCustomer:false,state:construction.constructionStateSchema.parse({submittedAt:'now'})},acceptanceStates(),{ticket:{id:'id',currentNode:'debugging'}});
assert(!customerView.labels.includes('5. 验收'));assert(!customerView.html.includes('请客户扫码'));
console.log('PASS: construction customer step before/after submit and confirmation, retained draft/submit actions, unnecessary step hidden');