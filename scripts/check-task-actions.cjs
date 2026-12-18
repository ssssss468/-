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
assert.deepEqual(rules.constructionSubmitErrors({requirementsReady:true,requirements:[]},empty),[]);
const complete={...empty,hiddenRecords:[{part:'部位',item:'项目',spec:'规格',quantity:'1'}],files:{before:[attachment]}};
assert.deepEqual(rules.constructionSubmitErrors({requirementsReady:true,requirements:[{key:'before',label:'现场图',min:1,max:2}]},complete),[]);
assert(rules.constructionSubmitErrors({requirementsReady:false,requirements:[]},complete).length);
assert(debugging.debuggingCommand.safeParse({action:'save',revision:0,draft:{values:{},files:{}}}).success);
assert(debugging.debuggingTaskErrors('inspection',{values:{},files:{}},[]).length);
assert.deepEqual(debugging.debuggingTaskErrors('inspection',{values:{equipmentConsistent:'一致',constructionResult:'合格'},files:{}},[]),[]);
assert(debugging.debuggingTaskErrors('inspection',{values:{equipmentConsistent:'不一致',constructionResult:'合格'},files:{}},[]).includes('不一致说明'));

function render(panel,doc,states,props={}){
 if(panel.endsWith("ConstructionExecutionPanel.tsx"))states=[...states.slice(0,5),[],...states.slice(5)];
 if(panel.endsWith('AcceptanceExecutionPanel.tsx')){
  doc={ticketId:'id',revision:0,...doc};
  states=[...states.slice(0,2),doc,...states.slice(2)];
 }
 const buttons=[],commands=[],inputs=[],buttonText=[],appointments=[];let index=0;
 const file=root+'/client/src/delivery/legacy/'+panel,m=new Module(file,module);m.paths=Module._nodeModulePaths(root);const req=m.require.bind(m);
 const box=p=>React.createElement('div',null,p.children);
 m.require=id=>{
  if(id==='react')return {...React,useEffect:()=>{},useRef:()=>({current:null}),useState:initial=>[index<states.length?states[index++]:typeof initial==='function'?initial():initial,()=>{}]};
  if(id==='@tanstack/react-query')return {useQuery:()=>({data:doc,isLoading:false,isError:false}),useMutation:()=>({isPending:false,mutate:body=>commands.push(body),mutateAsync:async body=>{ commands.push(body);return doc; }}),useQueryClient:()=>({})};
  if(id.startsWith('@shared/'))return id.endsWith('/api.interface')?{...construction,getTicketStatusLabel:v=>v}:shared(root+'/shared/'+id.slice(8)+'.ts');
  if(id.includes('/ui/button'))return {Button:p=>{buttons.push(p);buttonText.push(renderToStaticMarkup(React.createElement(React.Fragment,null,p.children)));return React.createElement('button',{disabled:p.disabled},p.children)}};
  if(id.includes('/ui/input'))return {Input:p=>{inputs.push(p);return React.createElement('input',{disabled:p.disabled,type:p.type})}};
  if(id.endsWith('/ui/dialog'))return new Proxy({Dialog:p=>p.open?box(p):null},{get:(target,key)=>target[key]??box});
  if(id.includes('/ui/'))return new Proxy({},{get:()=>box});
  if(id.endsWith('/AppointmentStep'))return {__esModule:true,default:p=>{appointments.push(p);return null;}};
  // This suite isolates execution actions. The association editor has its own
  // browser/API suite and must not issue archive queries from this fixture.
  if(id.endsWith('/SubsystemAssociationPanel'))return {__esModule:true,default:()=>null};
  if(id.endsWith('/subsystem-association-contract'))return shared(root+'/shared/delivery-source/subsystem-association.ts');
  if(id.endsWith('/DebuggingVisitHistory'))return {DebuggingVisitHistory:()=>null};
  if(id.endsWith('/DebuggingOperatorInfo'))return {__esModule:true,default:()=>null};
  if(id.endsWith('/DebuggingReadinessNotice')){
    const source=root+'/client/src/delivery/legacy/pages/m/components/DebuggingReadinessNotice.tsx';
    const component=new Module(source,module);component.require=m.require;
    component._compile(ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,source);
    return component.exports;
  }
  if(id.includes('CheckinAction')||id.includes('ArrivalRecord')||id.endsWith('/NodeCompletionStatus')||id.endsWith('/SubmissionFeedback')||id.endsWith('/ConstructionSaveHistory')){
    const source=root+'/client/src/delivery/legacy/pages/ticket-detail/'+path.basename(id)+'.tsx';
    const component=new Module(source,module);
    component.require=m.require;
    component._compile(ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,source);
    return component.exports;
  }
  if(id.includes('amap-checkin'))return {};if(id.includes('TicketAttachment'))return {TicketAttachment:p=>React.createElement('div',null,p.name)};
  if(id.includes('/tickets/format'))return {formatDateTime:v=>v};
  if(id.includes('api-error'))return {getErrorMessage:()=>''};
  if(id.endsWith('/useExecutionGuard'))return {useExecutionGuard:()=>{}};
  if(id==='qrcode')return {};
  if(id==='sonner')return {toast:{}};
  if(id.includes('resolveAppUrl'))return {resolveAppUrl:value=>value};if(id.startsWith('@lark-apaas/'))return {};
  return req(id);
 };
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
 const html=renderToStaticMarkup(React.createElement(m.exports.default,{ticketId:'id',...props}));
 const label=b=>b['aria-label']??React.Children.toArray(b.children).join('');
 return {html,commands,inputs,buttonText,appointments,button:name=>{const found=buttons.find(b=>label(b)===name);assert(found,panel+' missing '+name);return found;},labels:buttons.map(label)};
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
result=render('pages/m/components/AcceptanceExecutionPanel.tsx',{canEdit:true,canSubmit:false,started:false,state:'pending',requirement:'offline_customer',files:[],note:''},[[attachment],'',false]);
assert(!result.button('暂存').disabled);assert(result.button('提交').disabled);assert.match(result.html,/提前上传、暂存验收附件/);assert.match(result.html,/<input type="file"/);
const debugPanel='pages/m/components/DebuggingExecutionPanel.tsx';
const debugFields={debugMode:'remote',values:{subsystemIds:['a']},subsystems:[],source:{}};
const debugDoc={canEdit:true,status:'pending_debugging',state:debugging.debuggingState.parse({visits:[{
 at:'2026-12-16T00:00:00Z',longitude:113,latitude:23,address:'隔离到访',staffId:'a',userId:'worker',
 departedAt:null,outAt:null,outFile:null,signFile:null,
}]}),fields:debugFields};
const debugDraft={values:{equipmentConsistent:'一致',constructionResult:'合格','subsystem:a':'正常',trainingStart:'2026-12-15T08:00',trainingEnd:'2026-12-15T09:00'},files:{training:[attachment],debugInspection:[attachment]}};
const debugView=(document,task='inspection',draft=debugDraft,step='service',dirty=false,props={})=>
 render(debugPanel,document,[draft,dirty,step,task,false,'','','完成现场核查'],props);
result=debugView(debugDoc,'inspection',{values:{},files:{}});
assert(!result.button('保存进度').disabled);assert(!result.button('完成现场核查').disabled);result.button('完成现场核查').onClick();assert.equal(result.commands.length,0);
result.button('保存进度').onClick();assert.equal(result.commands[0].action,'save');
result=debugView(debugDoc);assert(!result.button('完成现场核查').disabled);
result.button('完成现场核查').onClick();assert.equal(result.commands[0].action,'task');
assert(!debugView({...debugDoc,canEdit:false}).labels.includes('保存进度'));
const constructionStageDoc={...debugDoc,currentNode:'construction',status:'pending_construction',canEdit:false,fields:{...debugFields,debugMode:'onsite',values:{subsystemIds:[]}}};
const prestart=debugView(constructionStageDoc,'inspection',{values:{},files:{}},'checkin');
assert.match(prestart.html,/待施工完成后办理/);
assert.match(prestart.html,/施工环节/);
assert(!prestart.labels.includes('出发打卡'));
assert(!prestart.labels.includes('前往签到后填写资料'));
assert(!prestart.html.includes('请先关联子系统并保存，再填写或提交调试资料'));
result=debugView(debugDoc,'acceptance');
assert(!result.button('提交调试回单').disabled);result.button('提交调试回单').onClick();assert.equal(result.commands.length,0);assert(!result.labels.includes('完成客户评价'));
const doneDoc={...debugDoc,fields:{...debugFields,subsystems:[{id:'a',name:'测试子系统',productType:'停车收费',photoCategories:['0'],missingFields:[],parkcode:'P',systemSoftware:'PMS'}]},state:{...debugDoc.state,appointmentAt:null,done:['inspection','devices','training']}};
const receiptDraft={...debugDraft,files:{...debugDraft.files,...Object.fromEntries(shared(root+'/shared/delivery-source/subsystem-association.ts').subsystemPhotoRules(doneDoc.fields.subsystems[0]).rules.filter(r=>r.required).map(r=>['sub:a:'+r.key,Array.from({length:r.min},()=>attachment)]))}};
result=debugView(doneDoc,'acceptance',receiptDraft);assert(!result.button('提交调试回单').disabled);
result.button('提交调试回单').onClick();result.button('提交调试回单').onClick();assert.equal(result.commands.length,1);assert.equal(result.commands[0].action,'receipt');
result=debugView(doneDoc,'acceptance',debugDraft,'service',true);assert(!result.button('提交调试回单').disabled);result.button('提交调试回单').onClick();assert.equal(result.commands.length,0);
const siteDoc={...doneDoc,fields:{...debugFields,debugMode:'onsite'},state:{...doneDoc.state,visits:[{at:'now',signFile:attachment}]}};
// 暂存签退为全局操作，闭合弹窗不渲染照片输入，不再有checkout业务步骤。
for(const task of ['inspection','devices','training','acceptance'])assert(debugView(siteDoc,task).labels.includes('暂存签退'));
assert(!debugView(siteDoc).inputs.some(input=>input.type==='file'));
assert(!debugView({...siteDoc,canEdit:false}).labels.includes('暂存签退'));
assert(debugView(debugDoc).labels.includes('暂存签退'));
assert(!debugView({...debugDoc,state:{...debugDoc.state,visits:[]}}).labels.includes('暂存签退'));
// The published preparation flow allows saving before the first visit.
// Completing a task and submitting its receipt still require a real check-in.
const preparationDoc={...debugDoc,state:{...debugDoc.state,visits:[]}};
result=debugView(preparationDoc);
assert(!result.labels.includes('前往签到后填写资料'));
assert(!result.button('保存进度').disabled);
assert(result.button('完成现场核查').disabled);
result.button('保存进度').onClick();
assert.equal(result.commands[0].action,'save');
result=debugView({...doneDoc,state:{...doneDoc.state,visits:[]}},'acceptance',receiptDraft);
result.button('提交调试回单').onClick();
assert.equal(result.commands.length,0);
assert(result.labels.includes('前往签到'));
assert(!debugView({...siteDoc,state:{...siteDoc.state,receiptAt:'now'}}).labels.includes('暂存签退'));
assert(debugView({...siteDoc,state:{...siteDoc.state,receiptAt:'now'}},'inspection',debugDraft,'return').labels.includes('回程打卡'));
const tempSignedOut={...siteDoc,state:{...siteDoc.state,visits:[{...siteDoc.state.visits[0],outAt:'now',outFile:attachment}]}};
assert(!debugView(tempSignedOut).labels.includes('暂存签退'));
assert(!debugView(tempSignedOut,'inspection',debugDraft,'return').html.includes('已回到驻点：'));
assert(debugView({...siteDoc,state:{...siteDoc.state,receiptAt:'now',customerAt:'now',visits:[{...siteDoc.state.visits[0],returned:{at:'now',longitude:113,latitude:23,staffId:'a',userId:'b'}}]}},'inspection',debugDraft,'return').html.includes('已回到驻点：'));
assert(!debugView({...siteDoc,status:'pending_internal_acceptance'},'acceptance',debugDraft,'service',false,{readOnly:true}).labels.includes('审核通过'));
result=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,appointmentAt:'2026-12-11T10:00:00Z',state:construction.constructionStateSchema.parse({signIn:{time:'now',longitude:113,latitude:23,address:''}}),requirementsReady:true,requirements:[],budgetItems:[]},['finish',empty,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});assert(!result.button('暂存').disabled);assert(!result.button('提交施工资料').disabled);result.button('提交施工资料').onClick();assert.equal(result.commands.length,1);
result=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,appointmentAt:'2026-12-11T10:00:00Z',state:construction.constructionStateSchema.parse({signIn:{time:'now',longitude:113,latitude:23,address:''}}),requirementsReady:true,requirements:[],budgetItems:[]},['finish',complete,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});assert(!result.button('提交施工资料').disabled);
result.button('提交施工资料').onClick();result.button('提交施工资料').onClick();assert.equal(result.commands.length,1);assert.equal(result.commands[0].action,'submit');
const processRule={key:'row-one',label:'一号设备（第 8 行，合计 2）· 拍摄安装照片',min:1,max:100,stage:'process'};
const constructionView=stage=>render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({progress:[]}),requirementsReady:false,requirements:[...construction.CONSTRUCTION_BASE_REQUIREMENTS,processRule],budgetItems:[]},[stage,empty,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});
for(const stage of ['appointment','sign']){
 const panel=constructionView(stage); assert.equal(panel.labels.filter(label=>label==='暂存').length,1);assert.equal(panel.labels.filter(label=>label==='提交施工资料').length,1);panel.button('提交施工资料').onClick();assert.equal(panel.commands.length,0);
}
assert(constructionView('execution').labels.includes('提交施工资料'));
assert(constructionView('process').labels.includes('提交施工资料'));
const beforeNode=constructionView('execution');
assert(beforeNode.html.includes('施工前现场现状图'));
assert(!beforeNode.labels.some(label=>label.includes('施工材料图')));
const processNode=constructionView('process');
assert(processNode.html.includes('一号设备'));
for(const label of ['隐蔽工程随工记录表','增加记录','进度更新','完成比例','当日进度说明'])assert(!processNode.html.includes(label));
assert(processNode.inputs.every(input=>input.type==='file'));
for(const label of ['施工材料图','施工过程图','接线图（一体机/PMS/道闸）'])assert(!processNode.labels.some(text=>text.includes(label)));
assert(!processNode.labels.some(text=>text.includes('施工前现场现状图')));
const historicalDraft={...empty,files:{before:[attachment],material:[attachment],process:[attachment],wiring:[attachment],'row-one':[attachment]}};
const historicalView=stage=>render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({progress:[]}),requirementsReady:false,requirements:[...construction.CONSTRUCTION_BASE_REQUIREMENTS,processRule]},[stage,historicalDraft,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'}});
assert(historicalView('execution').html.includes(attachment.name));
assert(historicalView('process').html.includes(attachment.name));
const readOnlyHistory=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({progress:[]}),requirementsReady:false,requirements:[...construction.CONSTRUCTION_BASE_REQUIREMENTS,processRule]},['process',historicalDraft,false,'',false,'',false],{ticket:{id:'id',currentNode:'construction'},readOnly:true});
assert(readOnlyHistory.html.includes(attachment.name));
assert(readOnlyHistory.inputs.every(input => input.disabled && input.type !== 'file'));
for(const stage of ['appointment','sign','execution','process','finish']){const view=constructionView(stage);assert.equal(view.labels.filter(label=>label==='暂存').length,1);assert.equal(view.labels.filter(label=>label==='提交施工资料').length,1);assert(!view.labels.some(label=>/前往施工过程影像|前往完工影像/.test(label)));assert.match(view.html,/aria-label=\"施工全局操作\"/);}assert(!readOnlyHistory.labels.includes('暂存'));assert(!readOnlyHistory.labels.includes('提交施工资料'));

const finish=constructionView('finish');assert(!finish.button('提交施工资料').disabled);finish.button('提交施工资料').onClick();assert.equal(finish.commands.length,0);
assert(!finish.html.includes('隐蔽工程随工记录表'));
assert(finish.html.includes('现场全景照'));
assert.deepEqual(rules.constructionMissingItems(construction.CONSTRUCTION_BASE_REQUIREMENTS,empty).map(m=>m.key),['before','panorama','front','angle','route','checklist']);
console.log('PASS: actions only on relevant steps, required fields gate submission, receipt before customer feedback, global checkout outside business steps');

// Exercise the real briefing command: saving must never imply submission/signature.
const serviceFile=root+'/server/modules/delivery/legacy/modules/ticket/briefing.service.ts',serviceModule=new Module(serviceFile,module);
serviceModule.paths=Module._nodeModulePaths(root);
class BusinessError extends Error{}
const decorator=()=>()=>{};
serviceModule.require=id=>{if(id==='zod')return require(root+'/node_modules/zod');if(id==='node:crypto')return require(id);
 if(id==='@nestjs/common')return {Optional:decorator,Inject:decorator,Injectable:decorator,BadRequestException:BusinessError,NotFoundException:BusinessError,ForbiddenException:BusinessError,ConflictException:BusinessError};
 if(id==='./amap-checkin-address')return {resolveCheckinAddress:async()=> '测试定位地址'};if(id==='@lark-apaas/fullstack-nestjs-core')return {};
 if(id==='drizzle-orm')return {and:()=>null,eq:()=>null,inArray:()=>null,sql:()=>null};
 if(id.startsWith('@shared/'))return shared(root+'/shared/'+id.slice(8)+'.ts');
 if(id.endsWith('/schema'))return {staff:{},ticket:{},ticketExecRecord:{},ticketLog:{},sysParam:{}};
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
console.log('PASS: signature view hides trainer fields before submission and only exposes worker confirmation after submission');let freeEdit=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({}),appointmentAt:null,requirementsReady:true,requirements:[],budgetItems:[]},['execution',empty,false,'','',false],{ticket:{id:'id',currentNode:'construction'}});
assert(!freeEdit.button('暂存').disabled);freeEdit.button('暂存').onClick();assert.equal(freeEdit.commands[0].action,'save');
for(const label of ['1. 预约上门','2. 签到','3. 施工前影像','5. 完工影像'])assert(!freeEdit.button(label+'，未完成').disabled);
assert(!freeEdit.button('4. 施工过程影像，已完成').disabled);
freeEdit=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{revision:0,state:construction.constructionStateSchema.parse({}),appointmentAt:null,requirementsReady:true,requirements:[],budgetItems:[]},['appointment',empty,false,'','',false],{ticket:{id:'id',currentNode:'construction'}});
const [appointmentStep]=freeEdit.appointments;
assert.equal(appointmentStep.lockedReason,'');
const appointmentCommand={action:'appointment',revision:0,appointmentAt:'2026-12-11T09:30:00.000Z'};
void appointmentStep.save(appointmentCommand);
assert.deepEqual(freeEdit.commands,[appointmentCommand]);
const debugAppointment=(canEdit,receiptAt=null)=>render('pages/m/components/DebuggingExecutionPanel.tsx',{revision:0,canEdit,status:'pending_debugging',state:debugging.debuggingState.parse({receiptAt}),fields:{debugMode:'remote',source:{acceptanceRequirement:'online'},values:{subsystemIds:[]},subsystems:[],surveyAttachments:[]}},[{values:{},files:{}},false,'appointment','inspection',false,'','']);
assert(debugAppointment(false).appointments[0].lockedReason);
assert(debugAppointment(true,'2026-12-11T10:00:00Z').appointments[0].lockedReason);
const editableDebug=debugAppointment(true);
assert.equal(editableDebug.appointments[0].lockedReason,'');
void editableDebug.appointments[0].save(appointmentCommand);
assert.deepEqual(editableDebug.commands,[appointmentCommand]);
console.log('PASS: unsigned construction can edit all steps and save; construction and debugging use separate appointment commands and respect read-only states');const constructionServiceFile=root+'/server/modules/delivery/legacy/modules/ticket/construction-execution.service.ts',cm=new Module(constructionServiceFile,module);cm.paths=Module._nodeModulePaths(root);cm.require=serviceModule.require;
cm._compile(ts.transpileModule(fs.readFileSync(constructionServiceFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,constructionServiceFile);
const debugFile=root+'/server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts';
const dm=new Module(debugFile,module);
dm.paths=Module._nodeModulePaths(root);
dm.require=serviceModule.require;
dm._compile(ts.transpileModule(fs.readFileSync(debugFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,debugFile);
(async()=>{
 const row={id:'d',currentNode:'debugging',status:'pending_debugging',deliveryRevision:0};
 const service=new dm.exports.DebuggingExecutionService({}, {getTicketOrThrow:async()=>row}, {});
 const doc={revision:0,canEdit:true,fields:{debugMode:'onsite'},state:debugging.debuggingState.parse({draft:{values:{note:'草稿'}}})};
 service.get=async()=>doc;
 service.actor=async()=>({id:'person'});
 service.persist=async(_,state,user,staff,action)=>{
   assert.equal(action,'appointment');
   doc.state=state;
   doc.revision=++row.deliveryRevision;
 };
 const change=(revision=doc.revision)=>service.command('d',{...appointmentCommand,revision},'person');
 await change();
 assert.equal(doc.state.appointmentAt,appointmentCommand.appointmentAt);
 assert.equal(doc.state.draft.values.note,'草稿');
 assert.equal(row.status,'pending_debugging');
 await assert.rejects(change(0),/刷新/);
 doc.canEdit=false;
 await assert.rejects(change(),/调试执行人员/);
 doc.canEdit=true;
 doc.state.receiptAt='2026-12-15T10:00:00Z';
 await assert.rejects(change(),/已提交/);
 assert.equal(doc.revision,1);
 console.log('PASS: debugging appointment preserves draft and status; conflicts, unauthorized edits and post-receipt changes rejected');
})().catch(error=>{console.error(error);process.exitCode=1});
const cr={id:'c',ticketType:'delivery',currentNode:'construction',status:'pending_construction',handlerStaffId:'11111111-1111-4111-8111-111111111111',deliveryRevision:0,constructionExecution:construction.constructionStateSchema.parse({}),appointmentAt:null};
const {parseBudgetGrid}=shared(root+'/server/modules/delivery/construction-budget-workbook.ts');
const grid = [[], [], [], [], []];
grid[3][8] = '勘察预算数量';
grid[3][62] = '安装验收是否拍照';
grid[4][2] = '名称';
grid[4][29] = '合计';
grid[4][58] = '合计';
grid[4][64] = '拍照要求';
for (const index of [9,10,11,12]) {
  const detail = grid[index] = [];
  detail[0] = index - 8;
  detail[2] = '31、32款PMS控制器';
  detail[29] = [0,2,1,''][index - 9];
  detail[58] = 7;
  detail[62] = '是';
}
grid[9][64] = '控制器内部照';
const merged = [{ first: 9, last: 12 }];
const parsedBudget = parseBudgetGrid(grid, merged, 'test');
assert.equal(parsedBudget.error, undefined);
assert.deepEqual(parsedBudget.items.map(item => [item.row,item.quantity,item.photo]), [[11,2,'控制器内部照'],[12,1,'控制器内部照']]);
assert.notEqual(parsedBudget.items[0].key, parsedBudget.items[1].key);
const reorderGrid = structuredClone(grid);
reorderGrid[10][29] = 2;
reorderGrid[11][29] = 5;
const beforeReorder = parseBudgetGrid(reorderGrid, merged, 'reorder-source');
const beforeReorderDraft = structuredClone(complete);
for (const item of beforeReorder.items) beforeReorderDraft.files[item.key] = [attachment];
[reorderGrid[10][29], reorderGrid[11][29]] = [reorderGrid[11][29], reorderGrid[10][29]];
const afterReorder = parseBudgetGrid(reorderGrid, merged, 'reorder-source');
assert.deepEqual(afterReorder.items.map(item => item.quantity), [5,2]);
for (const item of afterReorder.items) {
 assert(!beforeReorder.items.some(previous => previous.key === item.key));
}
const reorderedRequirements = afterReorder.items.map(item => ({
 key: item.key, label: item.name + ' 第 ' + item.row + ' 行 合计 ' + item.quantity,
 min: 1, max: 100, stage: 'process',
}));
assert.equal(rules.constructionSubmitErrors({requirementsReady:true,requirements:reorderedRequirements},beforeReorderDraft).length,2);
const correctedReorderDraft = structuredClone(beforeReorderDraft);
for (const item of afterReorder.items) correctedReorderDraft.files[item.key] = [attachment];
assert.deepEqual(rules.constructionSubmitErrors({requirementsReady:true,requirements:reorderedRequirements},correctedReorderDraft),[]);
const changedSequenceGrid = structuredClone(reorderGrid);
changedSequenceGrid[10][0] = 99;
assert.notEqual(parseBudgetGrid(changedSequenceGrid, merged, 'reorder-source').items[0].key,afterReorder.items[0].key);
assert.deepEqual(beforeReorder.items.map(item => item.quantity),[2,5]);
console.log('PASS: same-name/photo budget rows with swapped quantities invalidate old photo bindings; corrected attachments pass and sequence changes also invalidate identity');
assert(parseBudgetGrid(grid, [], 'test').error);
assert(parseBudgetGrid([], [], 'test').error);
const legacyHeaderGrid = structuredClone(grid);
legacyHeaderGrid[4][64] = '';
assert.deepEqual(parseBudgetGrid(legacyHeaderGrid, merged, 'test'), parsedBudget);
legacyHeaderGrid.forEach(row => { if(row) row[64] = ''; });
assert.match(parseBudgetGrid(legacyHeaderGrid, merged, 'test').error, /缺少拍照要求列/);
const zeroGrid = structuredClone(grid);
zeroGrid[10][29] = zeroGrid[11][29] = 0;
assert.deepEqual(parseBudgetGrid(zeroGrid, merged, 'test'), {items:[],error:undefined});
zeroGrid[10][29] = '#VALUE!';
assert(parseBudgetGrid(zeroGrid, merged, 'test').error);
let budgetResult = {items:[], error:'无权读取施工清单'};
const checklistUrl = 'https://akeparking.feishu.cn/file/test';
const cs = new cm.exports.ConstructionExecutionService(
  {insert:()=>({values:async()=>{}}),select:()=>({from:()=>({where:()=>({limit:async()=>[]})})})},
  {getTicketOrThrow:async()=>cr,nextExecRecordNo:async()=> 'R',writeLog:async()=>{}},
  {get:async()=>({values:{constructionChecklistUrl:checklistUrl},debugMode:'none',source:{acceptanceRequirement:'online'}})},
  {requireWorker:async()=>{}}, {},
  {parse:async url=>{assert.equal(url,checklistUrl);return budgetResult;}},
);
cs.persist=async(_,state,patch)=>{cr.constructionExecution=state;Object.assign(cr,patch);cr.deliveryRevision++};
const constructionSend=body=>cs.command('c',{...body,revision:cr.deliveryRevision},'user');
(async()=>{
 await constructionSend({action:'qr'});const earlyToken=cr.constructionExecution.customerToken;assert(/^[a-f0-9]{64}$/.test(earlyToken));assert.equal(cr.status,'pending_construction');assert.equal(cr.constructionExecution.submittedAt,null);assert.equal((await cs.customerView('c',earlyToken)).ready,false);await constructionSend({action:'qr'});assert.equal(cr.constructionExecution.customerToken,earlyToken);await assert.rejects(cs.confirmCustomer('c',earlyToken),/当前不能确认/);
 await constructionSend({action:'save',draft:empty});assert.equal(cr.status,'pending_construction');assert.equal(cr.constructionExecution.submittedAt,null);
 await assert.rejects(constructionSend({action:'submit',draft:complete}),/提交前请先完成签到/);
 await assert.rejects(constructionSend({action:'sign',longitude:113,latitude:23}),/预约上门时间/);
 await constructionSend({action:'appointment',appointmentAt:'2026-12-11T10:00:00Z'});
 await constructionSend({action:'appointment',appointmentAt:'2026-12-12T10:30:00Z'});
 assert.equal(cr.appointmentAt.toISOString(),'2026-12-12T10:30:00.000Z');
 assert.equal(cr.status,'pending_construction');
 await assert.rejects(cs.command('c',appointmentCommand,'user'),/刷新/);
 await constructionSend({action:'sign',longitude:113,latitude:23});assert(cr.constructionExecution.signIn);
 const signedAt=cr.constructionExecution.signIn.time;
 await constructionSend({action:'appointment',appointmentAt:'2026-12-13T11:00:00Z'});
 assert.equal(cr.appointmentAt.toISOString(),'2026-12-13T11:00:00.000Z');
 assert.equal(cr.constructionExecution.signIn.time,signedAt);
 assert.equal(cr.status,'in_progress');await assert.rejects(constructionSend({action:'sign',longitude:113,latitude:23}),/重复签到/);const originalTime='2026-12-10T01:00:00.000Z';cr.constructionExecution.signIn={time:originalTime,longitude:0,latitude:0,address:''};cr.checkinAt=new Date(originalTime);await constructionSend({action:'sign',longitude:113.1,latitude:23.03});assert.equal(cr.constructionExecution.signIn.time,originalTime);assert.equal(cr.constructionExecution.signIn.address,'测试定位地址');assert.equal(cr.checkinAt.toISOString(),originalTime);
 await assert.rejects(constructionSend({action:'submit',draft:complete}),/无权读取施工清单/);
 budgetResult = parsedBudget;
 const live = await cs.get('c');
 const processView = render('pages/ticket-detail/ConstructionExecutionPanel.tsx',live,
   ['process',empty,false,'',false],{ticket:{id:'c',currentNode:'construction'}});
 assert.equal(processView.inputs.filter(input => input['aria-label']?.includes('控制器内部照')).length,2);
 const filled = structuredClone(complete);
 for (const rule of construction.CONSTRUCTION_BASE_REQUIREMENTS) filled.files[rule.key] = Array(rule.min).fill(rule.key === 'checklist' ? {...attachment,filePath:'construction/c/checklist'} : attachment);
 filled.files[parsedBudget.items[0].key] = [attachment];
 await constructionSend({action:'save',draft:filled});
 assert.equal(cr.status,'in_progress');
 assert.deepEqual((await cs.get('c')).state.draft.files[parsedBudget.items[0].key],[attachment]);
 await assert.rejects(constructionSend({action:'submit',draft:filled}),/第 12 行.*控制器内部照/);
 filled.files[parsedBudget.items[1].key] = [attachment];
 cs.reviews={requireReviewer:async user=>{if(user!=='reviewer')throw new BusinessError('仅审核群成员')}};
 await constructionSend({action:'submit',draft:filled});assert.equal(cr.status,'pending_internal_acceptance');assert.equal(cr.constructionExecution.review.result,'pending');
 assert.equal(cr.constructionExecution.submissions.length,1);
 assert.equal(cr.constructionExecution.submissions[0].sourceUrl,checklistUrl);
 assert.deepEqual(cr.constructionExecution.submissions[0].draft.files[parsedBudget.items[0].key],[attachment]);
 budgetResult = {items:[],error:'原表已不可读'};
 const archived = (await cs.reviewInfo('c','reviewer')).execution;
 assert.deepEqual(archived.budgetItems,parsedBudget.items);
 assert.equal(archived.requirements.length,construction.CONSTRUCTION_BASE_REQUIREMENTS.length + 2);
 budgetResult = parsedBudget;
 console.log('PASS: dispatch budget selection, merged photos, save, submission gate and review snapshot');
 await assert.rejects(cs.review('c',{revision:cr.deliveryRevision,approve:true,reason:''},'other'),/审核群成员/);
 await assert.rejects(cs.review('c',{revision:cr.deliveryRevision,approve:false,reason:''},'reviewer'),/不通过原因/);
 await cs.review('c',{revision:cr.deliveryRevision,approve:false,reason:'影像需补齐'},'reviewer');assert.equal(cr.status,'in_progress');assert.equal(cr.constructionExecution.submittedAt,null);assert.equal(cr.constructionExecution.review.reason,'影像需补齐');assert(cr.constructionExecution.draft.hiddenRecords.length);
 assert.equal(cr.constructionExecution.submissions[0].review.result,'rejected');
 assert.equal(cr.constructionExecution.submissions[0].review.reason,'影像需补齐');
 const firstSubmission = structuredClone(cr.constructionExecution.submissions[0]);
 await constructionSend({action:'submit',draft:filled});await cs.review('c',{revision:cr.deliveryRevision,approve:true,reason:''},'reviewer');assert.equal(cr.status,'pending_customer_acceptance');assert.equal(cr.constructionExecution.review.result,'approved');
 assert.equal(cr.constructionExecution.submissions.length,2);
 assert.deepEqual(cr.constructionExecution.submissions[0],firstSubmission);
 assert.equal(cr.constructionExecution.submissions[1].review.result,'approved');
 const historyView = render('pages/ticket-detail/ConstructionExecutionPanel.tsx',await cs.get('c'),
   ['process',filled,false,'',false],{ticket:{id:'c',currentNode:'construction'},readOnly:true});
 assert.match(historyView.html,/施工提交记录/);
 assert.match(historyView.html,/第 1 次提交/);
 assert.match(historyView.html,/第 2 次提交/);
 assert.match(historyView.html,/影像需补齐/);
const pcHistoryView = render('pages/ticket-detail/ConstructionExecutionPanel.tsx',await cs.get('c'),['process',filled,false,'',false],
  {ticket:{id:'c',ticketType:'delivery',needConstruction:true,currentNode:'construction'},readOnly:true});
 assert.match(pcHistoryView.html,/施工提交记录/);
 assert.match(pcHistoryView.html,/控制器内部照/);
 assert.match(pcHistoryView.html,/影像需补齐/);
 console.log('PASS: strict budget template gate; rejected and approved submission history preserves original photos, rules and review reasons');
 const approvedRevision=cr.deliveryRevision;
 await cs.review('c',{revision:cr.deliveryRevision,approve:true,reason:''},'reviewer');
 assert.equal(cr.deliveryRevision,approvedRevision);
 console.log('PASS: submitted construction awaits review; unauthorized review and blank rejection denied; reject preserves draft and supports resubmit; approve continues original branch');
 console.log('PASS: real construction saves before sign-in; submit still requires sign-in; saved timestamp enables sign-in');
})().catch(error=>{console.error(error);process.exitCode=1});const acceptanceStates=(qr='')=>['customer',empty,false,'',qr,false];
const acceptanceDoc={revision:0,state:construction.constructionStateSchema.parse({}),requirementsReady:true,requirements:[],budgetItems:[],needsCustomer:true};
let customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',acceptanceDoc,acceptanceStates(),{ticket:{id:'id',currentNode:'construction'}});
assert(!customerView.html.includes('请先在完工影像节点提交资料'));assert(customerView.html.includes('尚未提交'));assert(customerView.labels.includes('生成客户评价二维码'));assert(customerView.labels.includes('暂存'));assert(customerView.labels.includes('提交施工资料'));assert(customerView.labels.includes('6. 客户评价，未完成'));
customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{...acceptanceDoc,state:construction.constructionStateSchema.parse({submittedAt:'2026-12-11T00:00:00Z',customerToken:'token'})},acceptanceStates('data:image/png;base64,test'),{ticket:{id:'id',currentNode:'construction'}});
assert(customerView.html.includes('请客户扫码提交施工客户评价'));assert(customerView.html.includes('尚未提交'));assert(!customerView.labels.includes('暂存'));assert(!customerView.labels.includes('提交施工资料'));
customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{...acceptanceDoc,state:construction.constructionStateSchema.parse({submittedAt:'2026-12-11T00:00:00Z',customerReceivedAt:'2026-12-11T01:00:00Z'})},acceptanceStates(),{ticket:{id:'id',currentNode:'construction'}});
assert(customerView.html.includes('客户评价已提交'));assert(customerView.html.includes('客户评价时间'));assert(!customerView.html.includes('尚未提交'));
customerView=render('pages/ticket-detail/ConstructionExecutionPanel.tsx',{...acceptanceDoc,needsCustomer:false,state:construction.constructionStateSchema.parse({submittedAt:'now'})},acceptanceStates(),{ticket:{id:'id',currentNode:'debugging'}});
assert(customerView.labels.some(label=>label.startsWith('6. 客户评价')));assert(customerView.html.includes('历史施工任务未记录客户评价'));
console.log('PASS: construction customer evaluation always visible before/after submit, confirmation and legacy completed history; retained draft/submit actions');
const time='2026-12-10T01:00:00.000Z';
const original={time,longitude:113.12345,latitude:23.12345,address:'工业路 30 号'};
const history=[{recordedAt:time,previous:time,arrivalAt:'2026-12-10T02:00:00.000Z',operatorId:'施工用户',visitIndex:0,changedAt:time}];
function signScreen(state,readOnly=false,appointmentAt=time) {
  return render('pages/ticket-detail/ConstructionExecutionPanel.tsx',
    {revision:1,state:construction.constructionStateSchema.parse(state),appointmentAt,requirements:[],budgetItems:[]},
    ['sign',empty,false,'','',false],{ticket:{id:'id',currentNode:'construction'},readOnly});
}
assert.match(signScreen({},false,null).html,/顶部.*预约上门/);assert(!signScreen({},false,null).labels.includes('去预约'));
const locatingView=signScreen({});
assert(locatingView.button('正在定位…').disabled);
assert(locatingView.labels.indexOf('正在定位…')<locatingView.labels.indexOf('重新定位'));
assert(!signScreen({},true).labels.includes('重新定位'));
for(const readOnly of [false,true]){
  const saved=signScreen({signIn:original,arrivalHistory:history},readOnly);
  assert.match(saved.html,/工业路 30 号/);assert.match(saved.html,/修改历史/);
  assert.equal(saved.buttonText.some(text=>text.includes('修改')),!readOnly);
  assert.doesNotMatch(saved.html,/113.12345|23.12345|经纬度|位置地图|重新定位/);
}
const formalSubsystem={id:'a',name:'测试车场',source:'base',productType:'车场',photoCategories:['0'],missingFields:[]};
const fieldView=(state, readOnly=false, subsystemIds=['a'], subsystems=[formalSubsystem])=>render('pages/m/components/DebuggingExecutionPanel.tsx',
  {revision:2,canEdit:!readOnly,status:'pending_debugging',state:debugging.debuggingState.parse({appointmentAt:time,...state}),
   fields:{source:{},debugMode:'onsite',values:{subsystemIds},subsystems,surveyAttachments:[]}},
  [{values:{},files:{}},false,'checkin','inspection',false,'','',''],{readOnly});
assert(fieldView({}).labels.includes('正在定位…'));assert(fieldView({}).labels.includes('出发打卡'));
assert(!fieldView({}).html.includes("现场签到准备"));
assert.match(fieldView({}).html,/已关联 1 项/);
const associationView=fieldView({},false,[],[]);
assert(associationView.labels.includes('去关联子系统'));
assert(!associationView.labels.includes('出发打卡'));
assert.match(associationView.html,/请先关联本工单的正式子系统/);
const incompleteArchiveView=fieldView({},false,['a'],[{...formalSubsystem,missingFields:['正式 parkcode']}]);
assert(incompleteArchiveView.labels.includes('查看关联子系统'));
assert.match(incompleteArchiveView.html,/正式 parkcode/);
assert(!incompleteArchiveView.labels.includes('出发打卡'));
assert(fieldView({departedAt:time}).labels.includes('正在定位…'));
assert(!fieldView({departedAt:time},true).labels.includes('重新定位'));
const signedView=fieldView({visits:[{...original,at:time,userId:'worker',staffId:'person',signFile:attachment,outAt:null,outFile:null,arrivalHistory:history}]});
assert.match(signedView.html,/工业路 30 号/);
assert.match(signedView.html,/第 1 次到场时间/);
assert(signedView.labels.includes('继续现场核查'));
const revisitView=fieldView({visits:[{...original,at:time,userId:'worker',staffId:'person',signFile:attachment,outAt:'2026-12-10T03:00:00.000Z',outFile:attachment,arrivalHistory:history}]});
assert.match(revisitView.html,/第 2 次到访/);
assert(revisitView.labels.includes('正在定位…'));assert(revisitView.labels.includes('出发打卡'));
assert.match(revisitView.html,/再次到访需重新定位签到/);
assert(!fieldView({},true,[],[]).labels.includes('去关联子系统'));
assert.doesNotMatch(signedView.html,/113.12345|23.12345|经纬度|位置地图|重新定位/);
console.log('PASS: construction and on-site check-in prerequisites, archive guidance, revisit, address-only history and read-only access');
