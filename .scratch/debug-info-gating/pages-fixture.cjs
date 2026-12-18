const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');

const root = path.resolve(__dirname, '../..');
const output = path.join(__dirname, 'pages-build');
const port = 5257;

const subsystem = {
  id: 'base:recSubsystemA',
  number: 'SYS-202612-000001',
  name: '',
  projectId: 'recProject',
  contractId: '',
  productType: '出入口',
  softwareSystem: '出入口系统',
  systemSoftware: '出入口软件',
  parkcode: 'PARK-001',
  sourceParkcode: '',
  source: 'base',
  photoCategories: ['0'],
  missingFields: [],
  createdAt: '2026-12-17T00:00:00.000Z',
  authorizationTime: null,
  carparkCount: null,
  channelCount: null,
  address: null,
};

let state;
const reset = scene => {
  state = {
    scene,
    revision: 8,
    jobState: scene === 'detail-readonly' ? 'complete' : 'pending',
    projectAssociated: scene !== 'association-debug-missing' && scene !== 'association-no-debug-missing',
    operator: scene === 'detail-readonly' || scene === 'association-debug-subsystem' ? '隔离运营方' : '',
    requests: [],
  };
};

const ticketDetail = () => ({
  id: 'fixture', ticketNo: 'SC-ISOLATED-001', title: '页面对齐隔离工单', ticketType: 'delivery',
  source: null, status: state.scene === 'detail-readonly' ? 'pending_project' : 'pending_subsystem',
  priority: 'medium', projectId: null, projectName: null, customerId: null, customerName: null,
  contactName: null, contactPhone: null, handlerStaffId: null, handlerStaffName: null,
  providerId: null, providerName: null, currentNode: 'debugging', expectAt: null,
  appointmentAt: null, inWarranty: null, closedAt: null, createdAt: '2026-12-17T00:00:00.000Z',
  contractId: null, contractNo: null, surveyTicketId: null, surveyTicketNo: null,
  deviceIds: null, contactId: null, assistantStaffIds: null, problemTypes: null,
  description: null, faultPhotos: null, province: null, city: null, district: null,
  serviceAddress: '隔离服务地址', dispatchMode: 'onsite', gridId: null, needConstruction: false,
  firstResponseAt: null, firstResponseOvertime: null, respondNote: null, checkinAt: null,
  checkoutAt: null, actualStart: null, actualEnd: null, workMinutes: null,
  effectiveMinutes: null, isDirect: null, faultReason: null, solution: null,
  chargeAmount: null, customerSignUrl: null, reportUrl: null, rating: null,
  surveyConclusion: null, surveyReport: null, quoteAmount: null, difficulty: null,
  riskNote: null, acceptMode: null, acceptAt: null, dispatches: [], execRecords: [], logs: [],
});

const fieldDocument = () => ({
  ticketId: 'fixture', revision: state.revision, contractId: null, contractNo: null,
  projectId: null, projectName: null, projectAddress: null, projectManagerName: null,
  erpOrderNo: null, needConstruction: false, debugMode: state.scene === 'detail-no-debug' ? 'none' : 'onsite',
  surveyTicketNo: null, materialRows: [], surveyAttachments: [],
  source: {
    salesUserId: '', salesName: '', serviceLevel: '', surveyTicketNo: '', acceptanceRequirement: 'none',
    materialList: '', materialOrderNo: '', materialRows: [], surveyAttachmentNo: '', surveyAttachments: [],
  },
  values: {
    serviceLevel: '', orderNo: '', projectManagerStaffId: '', province: '', city: '', district: '',
    town: '', serviceAddress: '隔离服务地址', longitude: 113, latitude: 23,
    operatorInfo: '', operatorPhone: '', parkingContact: '', parkingContactPhone: '',
    plannedConstructionStart: '', plannedConstructionEnd: '', constructionStaffId: '',
    debugStaffId: '', constructionProjectList: '', constructionProjectListUrl: '',
    debugProjectList: '', debugProjectListUrl: '', assistDebugStaffId: '',
    constructionChecklistUrl: '', serviceMaterialCode: '', subsystemIds: [],
    subsystemCounts: [], acceptanceFiles: [],
  },
  providerStaffNames: { constructionStaffName: null, debugStaffName: null, assistDebugStaffName: null },
  constructionTransferState: { canTransfer: false, reason: '' },
  subsystems: [], missingFields: [],
});

const association = () => {
  const debug = state.scene !== 'association-no-debug-missing';
  const missing = state.scene === 'association-debug-subsystem'
    ? ['关联子系统']
    : debug
      ? ['关联项目', '关联子系统', '运营方/管理方']
      : ['关联项目'];
  return {
    job: {
      state: state.jobState, name: '隔离项目经理', card: 'sent',
      projectRecordId: state.projectAssociated ? 'recProject' : undefined,
    },
    ticketNo: 'SC-ISOLATED-001', contractNo: 'QA-CONTRACT', contractName: '隔离合同',
    revision: state.revision, canComplete: state.jobState === 'pending', canRetry: true,
    gridAssociation: true, gridPreparation: true, gridStaffId: 'recGrid',
    serviceAddress: '隔离服务地址', projectRecordId: state.projectAssociated ? 'recProject' : null,
    projectName: state.projectAssociated ? '隔离项目' : null,
    canAssociateSubsystems: state.projectAssociated,
    subsystemLockedReason: state.projectAssociated ? '' : '先关联项目',
    canCreateProject: state.jobState === 'pending', canCreateSubsystem: state.projectAssociated,
    missingFields, operatorRequired: debug, operatorInfo: state.operator,
    canEditOperator: false, externalDebugProviderMode: false,
  };
};

const associationTicket = () => ({
  ticketNo: 'SC-ISOLATED-001', title: '页面对齐隔离工单',
  readonlyDetails: { sections: [], materialRows: [] },
  status: state.jobState === 'complete' ? 'pending_subsystem' : 'pending_project',
  statusLabel: state.jobState === 'complete' ? '待关联子系统' : '待关联项目',
  currentNode: state.jobState === 'complete' ? 'debugging' : '',
  contractNo: 'QA-CONTRACT', contractName: '隔离合同', salesName: '隔离销售',
  serviceLevel: '标准', constructionText: '无需施工', debugText: '现场调试',
  acceptanceText: '线上验收', orderNo: '', serviceAddress: '隔离服务地址',
  parkingContact: '', parkingContactPhone: '', operatorInfo: state.operator,
  plannedConstructionStart: '', plannedConstructionEnd: '', projectManager: '隔离项目经理',
});

const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {ErrorBoundary} from 'react-error-boundary';
import TicketDetailPage from '@client/src/delivery/legacy/pages/ticket-detail/TicketDetailPage';
import ProjectAssociationPage from '@client/src/delivery/ProjectAssociationPage';
import '@client/src/index.css';
window.cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
const scene=window.__pagesScene;
const element=scene.startsWith('detail')
  ? <MemoryRouter initialEntries={['/delivery/tickets/fixture']}><Routes><Route path="/delivery/tickets/:id" element={<TicketDetailPage/>}/></Routes></MemoryRouter>
  : <MemoryRouter initialEntries={['/delivery/associate/fixture']}><Routes><Route path="/delivery/associate/:id" element={<ProjectAssociationPage/>}/></Routes></MemoryRouter>;
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={window.cache}>
    <ErrorBoundary onError={error=>{window.__pagesQa.error=error.message;}} fallbackRender={({error})=><p data-render-error>{error.message}</p>}>
      {element}
    </ErrorBoundary>
  </QueryClientProvider>
);
`;

(async () => {
  const bundled = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: {
      alias: {
        '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
        '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src'),
      },
    },
    plugins: [{
      name: 'debug-info-pages-fixture', enforce: 'pre',
      resolveId(name) {
        if (name === 'debug-info-pages-entry.tsx') return path.join(output, name);
        if (/\/(useTicketDetail|TicketActionBar|TicketInfoEditor|TicketInfoCards|TicketTimeline|DeliveryProviderTransferFields|DeliveryLocationPicker|GridAssociationCreate|user-display)$/.test(name)) return '\0stub';
        if (name.startsWith('@lark-apaas/') && !name.endsWith('.css')) return '\0sdk';
      },
      load(id) {
        if (id === path.join(output, 'debug-info-pages-entry.tsx')) return entry;
        if (id === '\0stub') return 'export default ()=>null;export const GridAssociationCreate=()=>null;export const UserDisplay=()=>null;export const useTicketDetail=()=>({data:window.__ticket(),isLoading:false,isError:false,error:null,refetch:async()=>({})});export const TicketInfoCards=()=>null;export const TicketTimeline=()=>null;';
        if (id === '\0sdk') return `
          import axios from 'axios';
          export const axiosForBackend=Object.assign(async({method='GET',url,data})=>window.__apiCall(method,url,data),{
            get:(url,options)=>window.__apiCall('GET',options?.url||url,null,options),
            put:(url,body)=>window.__apiCall('PUT',url,body),
            post:(url,body)=>window.__apiCall('POST',url,body),
          });
          export const getAxiosForBackend=()=>axiosForBackend;
          export const logger={info(){},warn(){},error(){}};
          export const getEnv=()=>'production';
          export const getAssetsUrl=value=>value;
          export class UserProfileService{}
          export const UniversalLink=({to,children,...props})=>null;
          export default ()=>null;
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'debug-info-pages-entry.tsx', output: { codeSplitting: false } } },
  });
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'app.js'), bundled.output.find(file => file.isEntry).code);
  const css = bundled.output.find(file => file.fileName.endsWith('.css'));
  fs.writeFileSync(path.join(output, 'styles.css'), css?.source ?? '');

  reset('detail-readonly');
  const json = (body, status = 200) => {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(status >= 400 ? { error: { message: body.message ?? '隔离请求失败' } } : body));
  };
  let response;
  http.createServer(async (request, response1) => {
    response = response1;
    let data = '';
    for await (const chunk of request) data += chunk;
    try {
      const url = new URL(request.url, `http://127.0.0.1:${port}`);
      if (url.pathname.startsWith('/api/')) state.requests.push({ method: request.method, path: url.pathname });
      if (url.pathname === '/api/delivery-migrated/delivery/tickets/fixture') return json(ticketDetail());
      if (url.pathname === '/api/delivery-migrated/delivery/tickets/fixture/fields') return json(fieldDocument());
      if (url.pathname === '/api/delivery-migrated/project-association/fixture') return json(association());
      if (url.pathname === '/api/delivery-migrated/project-association/fixture/ticket') return json(associationTicket());
      if (url.pathname === '/api/delivery-migrated/project-association/fixture/projects') {
        const project = { id: 'recProject', name: '隔离项目', address: '隔离服务地址' };
        return json({
          items: [project], next: null, suggestions: state.projectAssociated ? [] : [project],
          uniqueMatch: state.projectAssociated ? null : project,
        });
      }
      const associationPath = '/api/delivery-migrated/project-association/fixture';
      const subsystemPath = '/api/delivery-migrated/delivery/tickets/fixture/subsystem-association';
      if (url.pathname === associationPath + '/complete') {
        const command = JSON.parse(data);
        if (!command.operatorInfo?.trim()) return json({ message: '请填写运营方/管理方' }, 400);
        state.jobState = 'complete'; state.projectAssociated = true; state.operator = command.operatorInfo.trim();
        state.revision += 1;
        return json({ success: true });
      }
      if (url.pathname === subsystemPath) {
        return json({
          ticketId: 'fixture', revision: state.revision,
          canEdit: state.projectAssociated && state.scene !== 'detail-readonly',
          lockedReason: state.scene === 'detail-readonly' ? '当前仅可查看子系统关联。' : '',
          selected: state.projectAssociated ? [subsystem] : [],
          items: state.projectAssociated && state.scene !== 'detail-readonly' ? [subsystem] : [],
          hasMore: false,
        });
      }
      if (url.pathname.startsWith('/api/')) return json({ message: `隔离API未配置：${request.method} ${url.pathname}` }, 404);
      const file = url.pathname === '/app.js' ? 'app.js' : url.pathname === '/styles.css' ? 'styles.css' : 'index.html';
      const type = file.endsWith('.js') ? 'application/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8';
      response1.setHeader('content-type', type);
      if (file === 'index.html') {
        response1.end(`<!doctype html><html lang="zh-CN"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script>window.__pagesScene=${JSON.stringify(state.scene)};window.__ticket=${ticketDetail.toString()};window.__api=${association.toString()};window.__apiCall=(method,path,body)=>{window.__pagesQa.requests.push({method,path});if(method!=='GET')throw new Error('fixture blocked unexpected write');return Promise.resolve({data:association()(path,body)});};</script><script type="module" src="/app.js"></script></body></html>`);
        return;
      }
      response1.end(fs.readFileSync(path.join(output, file)));
    } catch (error) {
      json({ message: error.message }, 500);
    }
  }).listen(port, '127.0.0.1', () => console.log(`Debug info pages fixture at http://127.0.0.1:${port}`));
})().catch(error => { console.error(error); process.exitCode = 1; });
