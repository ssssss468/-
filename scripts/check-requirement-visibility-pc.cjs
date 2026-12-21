// Render the production PC components, replacing only transport and primitive UI boundaries.
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const React = require(root + '/node_modules/react');
const { renderToStaticMarkup } = require(root + '/node_modules/react-dom/server');
let scenario, checks = 0;
const cache = new Map();
const box = p => React.createElement('div', null, p.children);
const ui = new Proxy({}, {get:(_, name) => name === 'Button'
  ? p => React.createElement('button', {disabled:p.disabled}, p.children)
  : box});
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module);
  cache.set(file, m);
  m.paths = Module._nodeModulePaths(root);
  const native = m.require.bind(m);
  m.require = id => {
    if (id === 'react') return {...React, useEffect:()=>{}, useRef:value=>({current:value}),
      useState:value=>[typeof value === 'function' ? value() : value, ()=>{}]};
    if (id === '@tanstack/react-query') return {
      useQuery:options=>({data:options.queryKey[0] === 'delivery-fields' ? scenario.doc : {staffId:'staff-1'}, isLoading:false, isError:false}),
      useQueryClient:()=>({invalidateQueries:async()=>{}}),
      useMutation:options=>({isPending:false, mutate:values=>{ scenario.pending = Promise.resolve(options.mutationFn?.(values)); }}),
    };
    if (id === 'react-router-dom') return {Link:p=>React.createElement('a',{href:p.to},p.children),
      useSearchParams:()=>[new URLSearchParams(),()=>{}]};
    if (id === 'react-hook-form') return {useForm:options=>{
      scenario.formValues = structuredClone(options.defaultValues);
      return {
        control:{}, getValues:key=>key ? scenario.formValues[key] : scenario.formValues,
        watch:key=>scenario.formValues[key], setValue:(key,value)=>{scenario.formValues[key]=value;},
        setError:()=>{}, reset:value=>{scenario.formValues = structuredClone(value);},
        handleSubmit:callback=>{scenario.submit=()=>callback(scenario.formValues);return ()=>{};},
      };
    }};
    if (id === '@hookform/resolvers/zod') return {zodResolver:()=>{}};
    if (id.endsWith('/ui/form')) return new Proxy({Form:box, FormField:p=>p.render({field:{
      name:p.name, value:scenario.formValues[p.name], onChange:value=>{scenario.formValues[p.name]=value;},
    }})},{get:(target,name)=>target[name] ?? ui[name]});
    if (id.includes('/ui/input')) return {Input:p=>React.createElement('input',{name:p.name,value:p.value??'',readOnly:true})};
    if (id.includes('/ui/')) return ui;
    if (id.endsWith('/api/delivery-fields')) return {
      getDeliveryFields:async()=>scenario.doc,
      saveDeliveryFields:async(ticketId,body)=>{scenario.saved={ticketId,...structuredClone(body)};},
    };
    if (id.endsWith('/api-error')) return {getErrorMessage:()=> '测试错误'};
    if (id === 'sonner') return {toast:{success:()=>{},error:()=>{}}};
    if (id.endsWith('/UserDisplay') || id.endsWith('/user-display')) return {UserDisplay:()=>null};
    if (id.endsWith('/SubsystemParkCodeList')) return {__esModule:true,default:()=>React.createElement('span',null,'正式子系统')};
    if (id.endsWith('/DeliveryLocationPicker')) return {__esModule:true,default:()=>null};
    if (id.includes('@lark-apaas/client-toolkit/components/UniversalLink'))
      return {UniversalLink:p=>React.createElement('a',{href:p.to},p.children)};
    if (id.includes('@lark-apaas/client-toolkit/utils/getAxiosForBackend')) return {axiosForBackend:()=>{}};
    if (id.startsWith('@shared/')) {
      const relative = id.endsWith('/api.interface') ? 'delivery-source/delivery-fields' : id.slice(8);
      return load(root+'/shared/'+relative+'.ts');
    }
    if (id.startsWith('.')) {
      const target = path.resolve(path.dirname(file),id);
      for (const ext of ['.tsx','.ts','.js']) if(fs.existsSync(target+ext)) return load(target+ext);
    }
    return native(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,
  }}).outputText,file);
  return m.exports;
}
const fields = load(root+'/shared/delivery-source/delivery-fields.ts');
const Panel = load(root+'/client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx').default;
const Readonly = load(root+'/client/src/delivery/DeliveryReadonlyFields.tsx').default;
const Providers = load(root+'/client/src/delivery/legacy/pages/ticket-detail/DeliveryProviderTransferFields.tsx').default;
const Assignment = load(root+'/client/src/delivery/ProviderAssignmentDetails.tsx').default;
const eq = (actual,expected,message) => { checks++; assert.equal(actual,expected,message); };
const constructionLabels = ['预期施工开始时间','预期施工结束时间','施工清单','施工交底资料'];
const debugLabels = ['调试交底资料'];
function document(needConstruction,debugMode,residual) {
  const values = fields.deliveryFieldValuesSchema.parse({
    serviceAddress:'广东省佛山市测试地址',parkingContact:'联系人',parkingContactPhone:'13800000000',
    constructionStaffId:residual?'11111111-1111-4111-8111-111111111111':'',
    debugStaffId:residual?'22222222-2222-4222-8222-222222222222':'',
    assistDebugStaffId:residual?'33333333-3333-4333-8333-333333333333':'',
    plannedConstructionStart:residual?'2026-12-16T08:00:00Z':'',
    plannedConstructionEnd:residual?'2026-12-16T09:00:00Z':'',
    constructionChecklistUrl:residual?'https://example.test/construction-list':'',
    constructionProjectList:residual?'历史施工交底':'',
    constructionProjectListUrl:residual?'https://example.test/construction-brief':'',
    debugProjectList:residual?'历史调试交底':'',
    debugProjectListUrl:residual?'https://example.test/debug-brief':'',
  });
  return {ticketId:'order-1',revision:7,needConstruction,debugMode,values,
    projectId:null,projectName:null,contractNo:'测试合同',source:fields.contractDeliverySourceSchema.parse({acceptanceRequirement:'none'}),
    providerStaffNames:{constructionStaffName:residual?'历史施工人':null,debugStaffName:residual?'历史调试人':null,assistDebugStaffName:residual?'历史协助人':null},
    constructionTransferState:{canTransfer:true,reason:needConstruction===false?'无需施工':''},
    materialRows:[],subsystems:[],surveyAttachments:[],missingFields:[],
  };
}
(async()=>{
  for (const needConstruction of [true,false]) for (const debugMode of ['onsite','none']) for (const residual of [false,true]) {
    const doc=document(needConstruction,debugMode,residual);
    scenario={doc};
    const readonly = renderToStaticMarkup(React.createElement(Readonly,{document:doc}));
    for (const label of constructionLabels) eq(readonly.includes('data-detail-field="'+label+'"'),needConstruction,label);
    for (const label of debugLabels) eq(readonly.includes('data-detail-field="'+label+'"'),debugMode!=='none',label);
    for (const label of ['施工要求','调试要求','验收要求','关联子系统','现场联系人'])
      eq(readonly.includes('data-detail-field="'+label+'"'),true,label+' must remain visible');
    const provider = renderToStaticMarkup(React.createElement(Providers,{document:doc,refresh:async()=>{}}));
    eq(provider.includes('施工服务商'),needConstruction,'construction provider');
    eq(provider.includes('调试服务商'),debugMode!=='none','debug provider');
    eq(provider.includes('协助调试服务商'),debugMode!=='none','assist provider');
    eq(provider.includes('转派'),needConstruction||debugMode!=='none','transfer visibility');
    eq((provider.match(/>转派<\/button>/g)||[]).length,(needConstruction?1:0)+(debugMode!=='none'?2:0),'transfer actions match applicable roles');
    for (const initiallyEditing of [false,true]) {
      scenario={doc};
      const html=renderToStaticMarkup(React.createElement(Panel,{ticket:{id:'order-1'},initiallyEditing}));
      eq(html.includes('服务商信息'),needConstruction||debugMode!=='none','empty provider card');
      eq(html.includes('施工交底资料'),needConstruction,'panel construction briefing');
      eq(html.includes('调试交底资料'),debugMode!=='none','panel debugging briefing');
      if (needConstruction || debugMode!=='none') {
        eq(html.indexOf('基础信息')<html.indexOf('服务商信息'),true,'PC basic information precedes provider card');
        eq(html.indexOf('服务商信息')<html.indexOf('服务信息'),true,'PC provider card precedes service information');
      } else {
        eq(html.indexOf('基础信息')<html.indexOf('服务信息'),true,'PC layout has no empty provider slot');
      }
      if (initiallyEditing) {
        const before=structuredClone(doc.values);
        scenario.formValues.parkingContact='更正联系人';
        scenario.submit();
        await scenario.pending;
        eq(scenario.saved.ticketId,'order-1','saved ticket');
        eq(scenario.saved.revision,7,'saved revision');
        eq(scenario.saved.values.parkingContact,'更正联系人','edited visible field');
        eq(fields.editableDeliveryFieldValuesSchema.safeParse(scenario.saved.values).success,true,'saved payload passes real shared edit schema');
        checks++; assert.deepEqual(scenario.saved.values,{...before,parkingContact:'更正联系人'},'all stored fields survive presentation-only edit');
        for(const key of ['constructionStaffId','debugStaffId','assistDebugStaffId','plannedConstructionStart','plannedConstructionEnd',
          'constructionChecklistUrl','constructionProjectList','constructionProjectListUrl','debugProjectList','debugProjectListUrl'])
          eq(scenario.saved.values[key],before[key],'hidden value retained '+key);
      }
    }
    const assignment=renderToStaticMarkup(React.createElement(Assignment,{data:{
      document:doc,people:[],ticketNo:'SC-TEST',title:'测试',createdAt:'2026-12-16T08:00:00Z',contractName:'测试合同',
    }}));
    eq(assignment.includes('服务商信息'),needConstruction||debugMode!=='none','assignment provider card');
    eq(assignment.includes('施工服务商'),needConstruction,'assignment construction role');
    eq(assignment.includes('协助调试服务商'),debugMode!=='none','assignment assist role');
    eq(assignment.includes('验收附件'),false,'assignment hides non-applicable acceptance files');
    if (needConstruction || debugMode!=='none') {
      eq(assignment.indexOf('基础信息')<assignment.indexOf('服务商信息'),true,'assignment basic information precedes provider card');
      eq(assignment.indexOf('服务商信息')<assignment.indexOf('服务信息'),true,'assignment provider card precedes service information');
    } else {
      eq(assignment.indexOf('基础信息')<assignment.indexOf('服务信息'),true,'assignment layout has no empty provider slot');
    }
  }
  scenario={doc:document(true,'none',true)};
  scenario.doc.constructionTransferState.canTransfer=false;
  const unauthorized=renderToStaticMarkup(React.createElement(Providers,{document:scenario.doc,refresh:async()=>{}}));
  eq(unauthorized.includes('施工服务商'),true,'applicable readonly provider remains visible');
  eq(unauthorized.includes('转派'),false,'server-denied construction transfer remains hidden');
  for(const debugMode of [null,'unknown']) {
    const doc=document(null,debugMode,true);
    scenario={doc};
    const readonly=renderToStaticMarkup(React.createElement(Readonly,{document:doc}));
    eq(readonly.includes('data-detail-field="施工清单"'),true,'unknown construction is not skipped');
    eq(readonly.includes('data-detail-field="调试交底资料"'),true,'unknown debugging is not skipped');
    const provider=renderToStaticMarkup(React.createElement(Providers,{document:doc,refresh:async()=>{}}));
    eq(provider.includes('施工服务商'),true);
    eq(provider.includes('协助调试服务商'),true);
  }
  console.log('PASS: '+checks+' PC production-component assertions for four requirement combinations, empty/residual values, unknown requirements, edit/save preservation and hidden provider actions');
})().catch(error=>{console.error(error);process.exitCode=1;});
