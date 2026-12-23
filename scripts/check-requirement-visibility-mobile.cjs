const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const React = require(root + '/node_modules/react');
const {renderToStaticMarkup} = require(root + '/node_modules/react-dom/server');
const cache = new Map();
let checks = 0;
const eq = (a, b, message) => { assert.equal(a, b, message); checks++; };

function shared(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const item = new Module(file, module);
  cache.set(file, item);
  item.paths = Module._nodeModulePaths(root);
  const ordinary = item.require.bind(item);
  item.require = id => id.startsWith('.') ? shared(path.resolve(path.dirname(file), id) + '.ts') : ordinary(id);
  item._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, esModuleInterop:true},
  }).outputText, file);
  return item.exports;
}
const visibility = shared(root + '/shared/delivery-source/requirement-visibility.ts');
const constructionLabels = ['预期施工开始时间', '预期施工结束时间', '施工服务商', '施工清单', '施工交底资料'];
const debuggingLabels = ['调试服务商', '协助调试服务商', '调试交底资料'];
const retainedLabels = ['施工要求', '调试要求', '验收要求', '服务地址', '现场联系人'];
const attachment = {name:'历史签字.pdf', url:'https://example.test/history.pdf'};
function mobileInfo(construction, debugging, populated) {
  const value = key => populated ? '历史值-' + key : null;
  return {
    constructionRequirement: construction === null ? null : construction ? '需施工' : '无需施工',
    debugRequirement: debugging === null ? null : debugging ? '需调试' : '无需调试',
    acceptanceRequirement:'无需验收',
    plannedConstructionStart:populated ? '2026-12-16T03:00:00Z' : null,
    plannedConstructionEnd:populated ? '2026-12-16T04:00:00Z' : null,
    constructionStaffName:value('施工服务商'), debugStaffName:value('调试服务商'), assistDebugStaffName:value('协助调试服务商'),
    constructionChecklistUrl:populated ? 'https://example.test/checklist.pdf' : null,
    constructionProjectList:value('施工交底资料'), debugProjectList:value('调试交底资料'),
    parkingContact:'现场联系人原值', parkingContactPhone:'123456789', serviceLevel:'SLA-1',
    projectManagerName:'负责人', subsystems:[], records:[{label:'历史施工记录', submittedAt:'2026-12-16T02:00:00Z', files:[attachment]}],
  };
}
const box = props => React.createElement('div', null, props.children);
function loadComponent(relative, work, listing = false) {
  const filename = root + '/client/src/delivery/legacy/pages/m/' + relative;
  const item = new Module(filename, module);
  item.paths = Module._nodeModulePaths(root);
  const ordinary = item.require.bind(item);
  let queryIndex = 0;
  item.require = id => {
    if (id === 'react') return {...React, useEffect:()=>{}, useState:value=>[typeof value === 'function' ? value() : value, ()=>{}]};
    if (id === 'react-router-dom') return {
      Link:p=>React.createElement('a', {href:p.to}, p.children), useNavigate:()=>()=>{},
      useParams:()=>listing ? {} : {id:'test-order'}, useSearchParams:()=>[new URLSearchParams(listing ? '' : 'view=info'), ()=>{}],
    };
    if (id === '@tanstack/react-query') return {
      useQuery:()=>queryIndex++ === 0
        ? {isSuccess:true,isFetchedAfterMount:true,isFetching:false,data:{userId:'worker'}}
        : {isSuccess:true,isLoading:false,isError:false,data:listing ? [work] : work},
      useQueryClient:()=>({}),
    };
    if (id.startsWith('@shared/')) {
      if (id.endsWith('/api.interface')) return {DELIVERY_NODE_LABELS:{acceptance:'验收'}, getTicketStatusLabel:()=> '待验收'};
      return shared(root + '/shared/' + id.slice(8) + '.ts');
    }
    if (id.endsWith('/WorkInfoDetails')) return loadComponent('components/WorkInfoDetails.tsx', work).exports;
    if (id.endsWith('/BriefingFile')) return {briefingFile:(name, url)=>url ? React.createElement('a', {href:url}, name) : name};
    if (id.endsWith('/TicketAttachment')) return {TicketAttachment:p=>React.createElement('a', {href:p.url}, p.name)};
    if (id.endsWith('/SubsystemParkCodeList')) return {__esModule:true, default:()=>React.createElement('span', null, '子系统保持')};
    if (id === '../../tickets/format') return shared(path.resolve(path.dirname(filename), id) + '.ts');
    if (id.endsWith('/user-display')) return {UserDisplay:({value})=>React.createElement('span',null,(value ?? []).join('、'))};
    if (id.endsWith('/utils')) return {formatDateTime:value=>value};
    if (id.endsWith('/api-error')) return {getErrorMessage:()=>''};
    if (id === 'sonner') return {toast:{}};
    if (id === 'lucide-react') return new Proxy({}, {get:()=>box});
    if (id.endsWith('.css') || id.startsWith('@lark-apaas/')) return {};
    if (id.includes('/ui/')) return new Proxy({}, {get:()=>box});
    if (/Panel$/.test(id)) return {__esModule:true, default:()=>null};
    return ordinary(id);
  };
  item._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
  }).outputText, filename);
  return item;
}
function renderInfo(info, compact = false) {
  const work = {id:'test-order', ticketNo:'SC-TEST', projectName:'项目', serviceAddress:'服务地址原值', context:{title:'任务', status:'pending_acceptance',displayStatus:{code:'pending_acceptance',label:'待验收'},currentNode:'acceptance'}, info};
  const component = loadComponent('components/WorkInfoDetails.tsx', work).exports.default;
  return renderToStaticMarkup(React.createElement(component, {work, compact}));
}
for (const construction of [true, false]) for (const debugging of [true, false]) for (const populated of [true, false]) {
  const info = mobileInfo(construction, debugging, populated);
  const before = JSON.stringify(info);
  for (const compact of [true, false]) {
    const html = renderInfo(info, compact);
    for (const label of constructionLabels) eq(html.includes('<dt class="text-muted-foreground">' + label + '</dt>'), construction && populated && !(compact && label === '预期施工开始时间'), label);
    for (const label of debuggingLabels) eq(html.includes('<dt class="text-muted-foreground">' + label + '</dt>'), debugging && populated, label);
    for (const label of retainedLabels) eq(html.includes(label), !(compact && label === '服务地址'), label + ' follows existing compact summary');
    eq(html.includes('历史施工记录'), true, 'historical records retained');
    eq(html.includes('历史签字.pdf'), true, 'historical files retained');
    eq(html, renderInfo(JSON.parse(JSON.stringify(info)), compact), 'read-only reload is stable');
  }
  eq(JSON.stringify(info), before, 'hidden values were not cleared');
  const work = {
    id:'test-order', ticketNo:'SC-TEST', projectName:'项目', serviceAddress:'地址',
    createdAt:'2026-12-16T01:00:00Z', tasks:[{id:'acceptance',label:'验收任务',complete:false}], context:{}, info,
  };
  const component = loadComponent('MyWorkPage.tsx', work, true).exports.default;
  const summary = renderToStaticMarkup(React.createElement(component));
  eq(summary.includes('计划施工'), false, 'summary no longer shows planned construction');
}
const unknown = renderInfo(mobileInfo(null, null, true));
for (const label of [...constructionLabels, ...debuggingLabels]) eq(unknown.includes(label), true, 'unknown is not a negative requirement');
const unknownEmpty = renderInfo(mobileInfo(null, null, false));
eq(unknownEmpty.includes('<dt class="text-muted-foreground">施工要求</dt><dd class="break-words">—</dd>'), true, 'unknown requirement retains the shared missing-value marker');
for (const label of [...constructionLabels, ...debuggingLabels]) eq(unknownEmpty.includes('<dt class="text-muted-foreground">' + label + '</dt>'), false, 'unknown optional empty field follows current mobile cleanup');

const htmlSource = fs.readFileSync(root + '/client/public/mobile-delivery-home.html', 'utf8');
function sourceFunction(name) {
  const marker = 'function ' + name + '(';
  const start = htmlSource.indexOf(marker);
  assert(start >= 0, 'missing ' + marker);
  const tail = htmlSource.slice(start);
  const parsed = ts.createSourceFile('standalone.js', tail, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const declaration = parsed.statements.find(ts.isFunctionDeclaration);
  assert(declaration, 'missing declaration for ' + name);
  return tail.slice(declaration.pos, declaration.end);
}
const nodes = new Map();
const node = id => {
  if (!nodes.has(id)) nodes.set(id, {textContent:'', innerHTML:'', className:'', value:'', hidden:false});
  return nodes.get(id);
};
const browser = vm.createContext({
  $:node, statusLabel:()=> '待验收', badgeClass:()=> 'badge',
  formatDate:value=>value ?? '', escapeHtml:value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;'),
});
vm.runInContext(['normalizeDebugRequirement', 'isDetailRequirementFieldVisible', 'renderTicketDetail'].map(sourceFunction).join('\n'), browser);
for (const construction of [true, false, null]) for (const debugging of [true, false, null]) for (const populated of [true, false]) {
  const info = mobileInfo(construction, debugging, populated);
  const doc = {
    needConstruction:construction, debugMode:debugging === null ? null : debugging ? 'onsite' : 'none',
    source:{acceptanceRequirement:'none'}, projectName:'项目', values:{
      plannedConstructionStart:info.plannedConstructionStart, plannedConstructionEnd:info.plannedConstructionEnd,
      constructionChecklistUrl:info.constructionChecklistUrl, constructionProjectList:info.constructionProjectList,
      debugProjectList:info.debugProjectList, parkingContact:info.parkingContact,
    }, providerStaffNames:info,
  };
  const before = JSON.stringify(doc);
  browser.doc = doc;
  vm.runInContext("renderTicketDetail({ticketNo:'SC-TEST',createdAt:'2026-12-16T01:00:00Z'},doc)", browser);
  const rendered = node('dtBody').innerHTML;
  for (const label of [...constructionLabels, ...debuggingLabels, ...retainedLabels, '验收附件']) {
    const has = rendered.includes('<div class="dt-k">' + label + '</div>');
    const expected = label === '验收附件' ? false : visibility.isDeliveryFieldVisible(label, {needConstruction:construction,debugMode:doc.debugMode,acceptanceRequirement:'none'});
    eq(has, expected, 'standalone parity ' + label);
  }
  eq(JSON.stringify(doc), before, 'standalone did not mutate historical values');
  vm.runInContext("renderTicketDetail({ticketNo:'SC-TEST',createdAt:'2026-12-16T01:00:00Z'},doc)", browser);
  eq(node('dtBody').innerHTML, rendered, 'standalone reload has same field applicability');
  if (construction === null) eq(rendered.includes('<div class="dt-k">施工要求</div><div class="dt-v">—</div>'), true, 'unknown construction label remains unknown');
}

// Exercise actual create request assembly. The only boundary is the HTTP response.
let requestConstruction = false;
let posted;
Object.assign(browser, {
  IS_MIAODA_ORIGIN:true, MIAODA_APP_BASE:'https://app.example.test', window:{},
  state:{contract:{salesName:'销售员'}},
  miaodaCsrfToken:()=> 'isolated-token',
  readContractResponse:async response=>response.data,
  fetch:async (url, options) => url.includes('/create-context')
    ? {data:{needConstruction:requestConstruction,debugMode:'none',source:{salesUserId:'sales-id',acceptanceRequirement:'none'}}}
    : (posted = JSON.parse(options.body), {ok:true,json:async()=>({ticketNo:'SC-TEST'})}),
});
vm.runInContext(sourceFunction('submitTicketToApi'), browser);
(async () => {
  const payload = {erpContractId:'contract-id',latlng:'113,23',province:'广东省',city:'佛山市',district:'禅城区',address:'地址',contact:'联系人',contactPhone:'123'};
  browser.payload = payload;
  requestConstruction = false;
  await vm.runInContext('submitTicketToApi(payload)', browser);
  eq(posted.needConstruction, false, 'no construction can submit without hidden dates');
  eq(posted.values.plannedConstructionStart, '', 'request shape remains compatible');
  requestConstruction = true;
  posted = null;
  const result = await vm.runInContext('submitTicketToApi(payload)', browser);
  eq(posted, null, 'applicable dates still gate create');
  eq(result.ok, false, 'missing applicable dates report failure');
  eq(result.error.includes('预期施工'), true, 'missing applicable dates report actionable error');
  console.log(`PASS ${checks} mobile field applicability assertions against actual React components and standalone HTML functions`);
})().catch(error=>{console.error(error);process.exitCode=1;});
