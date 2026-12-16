// Independent checks of real read-only components and the shared submission gate.
// All HTTP, SDK and primitive presentation boundaries are isolated. No live writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const React = require(root + '/node_modules/react');
const { renderToStaticMarkup } = require(root + '/node_modules/react-dom/server');
const cache = new Map();
let queryData;
let stateIndex = 0;
let stateOverrides = [];
const queries = [];
let checks = 0;
const check = (condition, message) => { checks++; assert(condition, message); };
const box = ({children}) => React.createElement('div', null, children);
function resolve(file) {
  for (const candidate of [file, file + '.ts', file + '.tsx', file + '.js', file + '/index.ts'])
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  throw Error('Cannot resolve ' + file);
}
function load(file) {
  file = resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module);
  cache.set(file, m);
  m.paths = Module._nodeModulePaths(root);
  const req = m.require.bind(m);
  m.require = id => {
    if (id === 'react') return {...React,useState:initial=>[stateIndex<stateOverrides.length?stateOverrides[stateIndex++]:typeof initial==='function'?initial():initial,()=>{}]};
    if (id === '@tanstack/react-query') return {
      useQuery: config => {
        queries.push(config);
        if(config.queryKey[0]==='assist-trigger-tickets')return {data:{items:[queryData.ticket],total:1},isFetching:false};
        if(config.queryKey[0]==='assist-trigger')return {data:queryData.assist,error:queryData.assistError,isFetching:false,isLoading:!!queryData.assistLoading};
        if(config.queryKey[0]==='provider-assignment')return {data:queryData.provider,isError:false,isLoading:false};
        if(config.queryKey[0]==='assignment-project-lists')return {data:{items:[]},isError:false,isLoading:false};
        if(config.queryKey[0]==='provider-assignment-details')return {data:undefined,isError:false,isLoading:false};
        if(config.queryKey[0]==='project-association')return {data:queryData.association,isError:false,isLoading:false};
        if(config.queryKey[0]==='association-projects')return {data:{items:[],next:null},isError:false,isLoading:false};
        if(config.queryKey[0]==='association-ticket')return {data:queryData.associationDetail,isError:false,isLoading:false};
        return {data:config.queryKey[0] === 'construction-execution' ? queryData?.construction : queryData?.fields,isError:false};
      },
      useMutation:()=>({isPending:false,isSuccess:false,mutate:()=>{},reset:()=>{}}),
      useQueryClient:()=>({invalidateQueries:async()=>{}}),
    };
    if (id === 'react-router-dom') return {Link: ({to,children}) => React.createElement('a',{href:to},children),useSearchParams:()=>[new URLSearchParams()],useParams:()=>({id:'current-order'})};
    if (id.endsWith('/api.interface')) return {
      DELIVERY_NODE_LABELS:{acceptance:'验收',debugging:'调试',construction:'施工'},
      TICKET_STATUS_LABELS:{pending_debugging:'待调试',pending_acceptance:'待验收'},
      getTicketStatusLabel:value => value,
      CONSTRUCTION_BASE_REQUIREMENTS:[],
    };
    if (id.endsWith('/user-display')) return {UserDisplay: ({value}) => React.createElement('span',null,value?.join('、'))};
    if (id.endsWith('/entity-combobox')) return new Proxy({},{get:()=>box});
    if (id.endsWith('/SubsystemAssociationPanel')) return {__esModule:true,default:()=>null};
    if (id.endsWith('/GridAssociationCreate')) return {GridAssociationCreate:()=>null};
    if (id.includes('/ui/')) return new Proxy({}, {get:() => box});
    if (id.endsWith('/SubsystemParkCodeList')) return {__esModule:true,default:() => React.createElement('span',null,'正式子系统')};
    if (id.endsWith('/TicketAttachment')) return {TicketAttachment:({name,url})=>React.createElement('a',{href:url},name)};
    if (id.endsWith('/utils')) return {formatDateTime:value=>value || '未设置'};
    if (id.includes('/api/delivery-fields')) return {};
    if (id.endsWith('/legacy/api/ticket')) return {getTicket:async()=>queryData.detail,listTickets:async()=>({items:[],total:0})};
    if (id.endsWith('/utils/api-error') || id.endsWith('/lib/api-error')) return {getErrorMessage:(error,fallback)=>error?.message??fallback,getApiErrorMessage:(error)=>error?.message??'读取失败'};
    if (id.startsWith('@lark-apaas/')) return {UniversalLink:({to,children})=>React.createElement('a',{href:to},children),axiosForBackend:{get:async()=>({data:queryData.assist})}};
    if (id.startsWith('@shared/')) return load(path.join(root,'shared',id.slice(8)));
    if (id.startsWith('@client/src/')) return load(path.join(root,'client/src',id.slice(12)));
    if (id.startsWith('@/')) return load(path.join(root,'client/src',id.slice(2)));
    if (id.startsWith('.')) return load(path.resolve(path.dirname(file),id));
    return req(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,
  }}).outputText,file);
  return m.exports;
}
const visibility = load(root + '/shared/delivery-source/requirement-visibility.ts');
const delivery = load(root + '/shared/delivery-source/delivery-fields.ts');
const debugging = load(root + '/shared/delivery-source/debugging-execution.ts');
const Readonly = load(root + '/client/src/delivery/DeliveryReadonlyFields.tsx').default;
const WorkInfo = load(root + '/client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx').default;
const ProviderDetails = load(root + '/client/src/delivery/ProviderAssignmentDetails.tsx').default;
const Media = load(root + '/client/src/delivery/legacy/pages/ticket-detail/TicketMediaGallery.tsx').TicketMediaGallery;
const AssistTrigger = load(root + '/client/src/delivery/DebuggingAssistTriggerPage.tsx').default;
const ProviderPage = load(root + '/client/src/delivery/ProviderAssignmentPage.tsx').default;
const AssociationPage = load(root + '/client/src/delivery/ProjectAssociationPage.tsx').default;
const html = (component, props) => {stateIndex=0;return renderToStaticMarkup(React.createElement(component, props));};
const constructionLabels = ['预期施工开始时间','预期施工结束时间','施工清单','施工交底资料'];
const debugLabels = ['调试交底资料'];
const personnelConstruction = ['施工服务商'];
const personnelDebugging = ['调试服务商','协助调试服务商'];
const has = (markup, label) => markup.includes('>'+label+'<');
function fixture(needConstruction, debugMode, acceptanceRequirement = 'none') {
  const values = delivery.deliveryFieldValuesSchema.parse({
    plannedConstructionStart:'2026-12-17T08:00:00Z',plannedConstructionEnd:'2026-12-17T12:00:00Z',
    constructionChecklistUrl:'https://files.example.test/old-construction-list',
    constructionProjectList:'旧施工交底',constructionProjectListUrl:'https://files.example.test/construction-briefing',
    debugProjectList:'旧调试交底',debugProjectListUrl:'https://files.example.test/debug-briefing',
    acceptanceFiles:[{name:'旧合同验收附件.pdf',url:'https://files.example.test/acceptance',filePath:'delivery-acceptance/id/old.pdf'}],
  });
  const d = {
    ticketId:'id',revision:7,projectId:null,projectName:'验证项目',contractNo:'TEST-CONTRACT',
    needConstruction,debugMode,source:delivery.contractDeliverySourceSchema.parse({acceptanceRequirement}),
    values,materialRows:[],subsystems:[],surveyAttachments:[],providerStaffNames:{
      constructionStaffName:'旧施工人员',debugStaffName:'旧调试人员',assistDebugStaffName:'旧协助人员',
    },
    constructionTransferState:{canTransfer:true,reason:''},
  };
  const info = {
    constructionRequirement:needConstruction===null?null:needConstruction?'需施工':'无需施工',
    debugRequirement:debugMode===null?null:debugMode==='none'?'无需调试':'需调试',
    acceptanceRequirement:acceptanceRequirement==='none'?'无需验收':'线上验收',
    plannedConstructionStart:values.plannedConstructionStart,plannedConstructionEnd:values.plannedConstructionEnd,
    constructionStaffName:'旧施工人员',debugStaffName:'旧调试人员',assistDebugStaffName:'旧协助人员',
    constructionChecklistUrl:values.constructionChecklistUrl,
    constructionProjectList:values.constructionProjectList,constructionProjectListUrl:values.constructionProjectListUrl,
    debugProjectList:values.debugProjectList,debugProjectListUrl:values.debugProjectListUrl,
    records:[],subsystems:[],subsystemDetails:[],
  };
  return {d,info};
}

for (const needConstruction of [true,false]) for (const debugMode of ['onsite','none']) {
  const {d,info} = fixture(needConstruction,debugMode);
  const before = JSON.stringify(d);
  const readonly = html(Readonly,{document:d});
  const work = html(WorkInfo,{work:{ticketNo:'SC-TEST',projectName:'验证项目',serviceAddress:'测试地址',info,context:{title:'验证',status:'pending_acceptance',currentNode:'acceptance'}}});
  const provider = html(ProviderDetails,{data:{document:d,ticketNo:'SC-TEST',title:'验证',createdAt:'2026-12-16',people:[],contractName:'验证合同'}});
  for (const rendered of [readonly,work,provider]) {
    for (const label of constructionLabels) check(has(rendered,label)===needConstruction,`${label} applicability ${needConstruction}/${debugMode}`);
    for (const label of debugLabels) check(has(rendered,label)===(debugMode!=='none'),`${label} applicability ${needConstruction}/${debugMode}`);
    for (const label of ['施工要求','调试要求','验收要求']) check(has(rendered,label),`requirement itself remains visible ${label}`);
  }
  for (const rendered of [work,provider]) {
    for (const label of personnelConstruction) check(has(rendered,label)===needConstruction,`construction personnel ${needConstruction}/${debugMode}`);
    for (const label of personnelDebugging) check(has(rendered,label)===(debugMode!=='none'),`debug personnel ${needConstruction}/${debugMode}`);
  }
  check(!has(provider,'验收附件'),'no contract acceptance hides current attachment field even with old files');
  check(!provider.includes('旧合同验收附件.pdf'),'old current contract attachment hidden');
  check(JSON.stringify(d)===before,'rendering preserves historical values');
}
{
  const {d,info}=fixture(null,null);
  const readonly=html(Readonly,{document:d});
  const work=html(WorkInfo,{work:{ticketNo:'SC-UNKNOWN',projectName:'未知',serviceAddress:null,info,context:{title:'未知',status:'pending_project',currentNode:null}}});
  for (const rendered of [readonly,work]) for (const label of [...constructionLabels,...debugLabels])
    check(has(rendered,label),`unknown requirement preserves field ${label}`);
  check(visibility.deliveryRequirementVisibility({}).construction,'missing construction stays visible');
  check(visibility.deliveryRequirementVisibility({}).debugging,'missing debugging stays visible');
  check(visibility.deliveryRequirementVisibility({}).acceptance,'missing acceptance stays visible');
}
{
  const {d}=fixture(false,'none','online');
  check(has(html(ProviderDetails,{data:{document:d,ticketNo:'SC',title:'验证',createdAt:'',people:[]}}),'验收附件'),'applicable contract acceptance remains visible');
  const oldRecord={id:'history',procedureName:'历史现场记录',photos:['https://files.example.test/history']};
  queryData={fields:fixture(false,'none','none').d};
  const media=html(Media,{ticket:{id:'id',ticketType:'delivery',needConstruction:false,execRecords:[oldRecord],faultPhotos:[]}});
  check(!media.includes('旧合同验收附件.pdf'),'media current acceptance group hidden when not applicable');
  check(media.includes('历史现场记录'),'historical audit/media record preserved');
  const storedFiles={state:{draft:{files:{checklist:[{name:'旧施工附件.pdf',url:'https://files.example.test/construction',filePath:'construction/id/old.pdf'}]}}},requirements:[{key:'checklist',label:'施工检查清单'}]};
  queryData={fields:fixture(false,'none','none').d,construction:storedFiles};
  check(!html(Media,{ticket:{id:'id',ticketType:'delivery',needConstruction:false,execRecords:[],faultPhotos:[]}}).includes('旧施工附件.pdf'),'disabled construction query cache cannot leak current construction files');
  queryData={fields:fixture(null,null,null).d,construction:storedFiles};
  check(html(Media,{ticket:{id:'id',ticketType:'delivery',needConstruction:false,execRecords:[],faultPhotos:[]}}).includes('旧施工附件.pdf'),'unknown fresh fields do not inherit stale no-construction flag from ticket summary');
  queryData={fields:fixture(true,'onsite','online').d,construction:storedFiles};
  const applicableMedia=html(Media,{ticket:{id:'id',ticketType:'delivery',needConstruction:true,execRecords:[],faultPhotos:[]}});
  check(applicableMedia.includes('旧施工附件.pdf'),'applicable current construction attachment retained');
  check(applicableMedia.includes('旧合同验收附件.pdf'),'applicable current acceptance attachment retained');
}
{
  const absent={constructionInternal:false,checklistStatus:'not_applicable',files:[]};
  const inspection={values:{equipmentConsistent:'一致'},files:{}};
  check(debugging.debuggingTaskErrors('inspection',inspection,[],null,absent).length===0,'unneeded construction result not required for inspection');
  const supplied={constructionInternal:false,checklistStatus:'legacy',files:[]};
  check(debugging.debuggingTaskErrors('inspection',inspection,[],null,supplied).includes('施工结果'),'applicable construction still requires result');
  const preserved={values:{equipmentConsistent:'一致',constructionResult:'旧异常选项',abnormalNote:'旧记录'},files:{}};
  check(debugging.debuggingTaskErrors('inspection',preserved,[],null,absent).length===0,'hidden historical result must not block completion');
}
for (const needConstruction of [false,true,null,undefined]) for(const jobState of ['pending','complete']){
  queryData={provider:{
    ticketNo:'SC-LEGACY',projectName:'旧任务项目',revision:8,needConstruction,
    job:{state:jobState},canComplete:true,selectedStaff:[{id:'old-worker',name:'旧施工人员'}],
    constructionStaffId:'old-worker',constructionChecklistUrl:'https://files.example.test/legacy-provider-list',
    constructionProjectList:'旧派单施工交底',
  }};
  stateOverrides=[];
  const before=JSON.stringify(queryData.provider);
  const markup=html(ProviderPage,{});
  if(needConstruction===false){
    check(markup.includes('本工单无需施工，无需办理施工派单。'),'legacy provider task explains no-construction '+jobState);
    check(!/<form\b/.test(markup),'legacy provider task hides assignment form '+jobState);
    check(!markup.includes('旧施工人员'),'legacy provider completion hides old construction staff '+jobState);
    check(!markup.includes('legacy-provider-list'),'legacy provider completion hides old construction list '+jobState);
    check(!markup.includes('旧派单施工交底'),'legacy provider completion hides old briefing '+jobState);
    check(!markup.includes('服务商已确认并回填工单'),'no-construction does not show applicable completion fields '+jobState);
  }else{
    check(!markup.includes('本工单无需施工，无需办理施工派单。'),'applicable or unknown provider task keeps original state '+jobState);
    check(/<form\b/.test(markup)===(jobState==='pending'),'applicable or unknown provider task keeps original form '+jobState);
    if(jobState==='complete'){
      check(markup.includes('旧施工人员'),'applicable or unknown provider completion retains staff');
      check(markup.includes('legacy-provider-list'),'applicable or unknown provider completion retains list');
    }
  }
  check(markup.includes('查看工单'),'legacy provider task retains whole-order entry');
  check(before===JSON.stringify(queryData.provider),'provider render never clears historical task data');
}
for(const constructionText of ['无需施工','需施工','',null])for(const jobState of ['pending','complete']){
  const needConstruction = constructionText === '无需施工' ? false : constructionText === '需施工' ? true : null;
  const { d } = fixture(needConstruction, 'none', 'none');
  Object.assign(d.values, { serviceAddress: '验证地址', parkingContact: '联系人' });
  d.projectManagerName = '负责人';
  queryData={
    association:{ticketNo:'SC-ASSOC',revision:8,job:{state:jobState,name:'办理人'},contractNo:'TEST',canComplete:jobState==='pending',gridAssociation:false},
    associationDetail:{
      document:d,createdAt:'2026-12-16T00:00:00Z',
      ticketNo:'SC-ASSOC',title:'关联验证',statusLabel:'待关联项目',currentNode:'acceptance',
      contractNo:'TEST',constructionText,debugText:'无需调试',acceptanceText:'无需验收',
      plannedConstructionStart:'2026-12-17T08:00:00Z',plannedConstructionEnd:'2026-12-17T12:00:00Z',
      serviceAddress:'验证地址',parkingContact:'联系人',projectManager:'负责人',
    },
  };
  stateOverrides=[];
  const before=JSON.stringify(queryData.associationDetail);
  const markup=html(AssociationPage,{});
  for (const label of ['预期施工开始时间','预期施工结束时间'])
    check(has(markup,label)===(constructionText!=='无需施工'),'association plan follows construction requirement '+jobState+'/'+constructionText+'/'+label);
  const startText=load(root+'/client/src/delivery/legacy/pages/tickets/format.ts').formatDateTime(d.values.plannedConstructionStart);
  check(markup.includes(startText)===(constructionText!=='无需施工'),'association no-construction hides old start time '+jobState+'/'+constructionText);
  check(has(markup,'施工要求'),'association keeps requirement basis '+jobState+'/'+constructionText);
  check(before===JSON.stringify(queryData.associationDetail),'association render preserves old stored dates');
}
(async()=>{
  const ticket={id:'current-order',ticketNo:'SC-CURRENT',title:'当前工单',currentNode:'debugging',status:'pending_debugging',projectId:'project'};
  const renderAssist=(debugMode,error)=>{
    queryData={ticket,detail:{...ticket,dispatchMode:debugMode},assist:{revision:1,debugMode,canAssist:false,debugStaffName:'保留调试人',assistDebugStaffName:'保留协助人',options:[]},assistError:error};
    stateOverrides=['',{ticketNo:'',page:1},ticket];
    return html(AssistTrigger,{});
  };
  let rendered=renderAssist('none');
  check(rendered.includes('本工单无需调试，无需办理协助调试派单'),'dedicated trigger explains explicit no-debug');
  check(!rendered.includes('调试服务商　'),'dedicated trigger hides inapplicable debugging staff row');
  check(!rendered.includes('当前协助人　'),'dedicated trigger hides inapplicable assistant staff row');
  check((rendered.match(/<form\b/g)||[]).length===1,'dedicated trigger hides assignment form and retains search');
  for(const mode of ['onsite',null,undefined]){
    rendered=renderAssist(mode);
    check(rendered.includes('调试服务商　'),'applicable or unknown requirement retains debugging staff row');
    check(rendered.includes('当前协助人　'),'applicable or unknown requirement retains assistant staff row');
    check((rendered.match(/<form\b/g)||[]).length===2,'applicable or unknown requirement retains disabled assignment form');
    check(!rendered.includes('本工单无需调试，无需办理协助调试派单'),'unknown requirement never rendered as no-debug');
  }
  rendered=renderAssist('none',new Error('本单详情读取失败'));
  check(rendered.includes('本单详情读取失败'),'fresh detail failure shows error');
  check(!rendered.includes('本工单无需调试，无需办理协助调试派单'),'cached no-debug data not interpreted when query fails');
  check(!rendered.includes('保留调试人'),'failed query never displays cached previous staff');
  const query=queries.filter(query=>query.queryKey[0]==='assist-trigger').at(-1);
  check(query.queryKey[1]==='current-order','assignment request key scopes data to the selected order');
  queryData.assistError=undefined;
  queryData.detail={...ticket,dispatchMode:null};
  check((await query.queryFn()).debugMode===null,'query projects current unknown requirement without previous-mode fallback');
  stateOverrides=[];
  console.log(`PASS: ${checks} independent applicability checks across real readonly, task, provider page/details, association, media and dedicated trigger views plus the submission gate`);
})().catch(error=>{console.error(error);process.exitCode=1;});
