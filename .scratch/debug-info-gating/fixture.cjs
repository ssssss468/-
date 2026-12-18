const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { build } = require('vite');

const root = path.resolve(__dirname, '../..');
const output = path.join(__dirname, 'build');
const port = 5246;
const source = [
  'client/src/delivery/ProjectAssociationPage.tsx',
  'client/src/delivery/legacy/components/SubsystemAssociationPanel.tsx',
  'client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx',
];
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import {ErrorBoundary} from 'react-error-boundary';
import Association from '@client/src/delivery/ProjectAssociationPage';
import DebuggingExecutionPanel from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import '@client/src/index.css';
window.qa={errors:[],async control(value){return (await fetch('/qa/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)})).json()},async state(){return (await fetch('/qa/state')).json()}};
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <ErrorBoundary onError={error=>window.qa.errors.push(error.message)} fallbackRender={({error})=><p data-render-error>{error.message}</p>}>
        <Routes>
          <Route path="/debug" element={<DebuggingExecutionPanel ticketId="fixture" />} />
          <Route path="/delivery/associate/:id" element={<Association/>} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  </QueryClientProvider>
);
`;

let state;
const reset = () => {
  state = {
    scenario: 'debug-missing',
    revision: 12,
    project: null,
    operator: '',
    requests: [],
    operatorConflict: false,
  };
};
reset();

const subsystem = {
  id: 'base:recSubsystemA',
  number: 'SYS-202612-000001',
  name: '',
  source: 'base',
  projectId: 'recProject',
  productType: '出入口',
  softwareSystem: '出入口系统',
  systemSoftware: '出入口软件',
  parkcode: 'QA-PARK-001',
  sourceParkcode: '',
  authorizationTime: null,
  photoCategories: ['0'],
  missingFields: [],
  contractId: '',
  createdAt: '2026-12-17T00:00:00.000Z',
  address: '隔离服务地址',
};
const debuggingDocument = () => {
  const missing = state.scenario === 'debug-missing';
  return {
    ticketId: 'fixture',
    revision: state.revision,
    status: 'in_progress',
    currentNode: 'debugging',
    canEdit: true,
    state: {
      draft: { values: {}, files: {} },
      done: [],
      appointmentAt: '2026-12-17T09:00:00.000Z',
      departedAt: null,
      visits: state.scenario === 'debug-complete' ? [{
        id: 'visit-1',
        at: '2026-12-17T09:30:00.000Z',
        longitude: 113,
        latitude: 23,
        address: '隔离地址',
        staffId: 'fixture-staff',
        userId: 'fixture-user',
        outAt: null,
        outFile: null,
        signFile: null,
      }] : [],
      receiptAt: null,
      customerToken: null,
      customerAt: null,
      reviewRequired: null,
      reviewResult: null,
      reviewNote: '',
      returnPunch: null,
    },
    fields: {
      ticketId: 'fixture',
      revision: state.revision,
      projectId: missing ? '' : 'recProject',
      projectName: missing ? '' : '隔离项目',
      projectAddress: null,
      projectManagerName: null,
      contractId: '',
      contractNo: '',
      erpOrderNo: '',
      needConstruction: false,
      debugMode: 'onsite',
      surveyTicketNo: '',
      materialRows: [],
      surveyAttachments: [],
      subsystems: missing ? [] : [subsystem],
      missingFields: [],
      source: { acceptanceRequirement: 'none', salesName: '', salesUserId: '', serviceLevel: '', surveyTicketNo: '' },
      values: {
        subsystemIds: missing ? [] : [subsystem.id],
        operatorInfo: missing ? '' : '隔离运营方',
        debugStaffId: '',
      },
      providerStaffNames: {},
      constructionTransferState: { canTransfer: false, reason: '' },
    },
    inspectionContext: { constructionInternal: false, checklistStatus: 'not_applicable', files: [] },
  };
};
const association = () => {
  const pending = state.scenario === 'association-pending';
  return {
    job: {
      state: pending ? 'pending' : 'complete',
      name: '隔离项目经理',
      card: 'sent',
      projectRecordId: pending ? undefined : 'recProject',
    },
    ticketNo: 'SC-ISOLATED-001',
    contractNo: 'QA-CONTRACT',
    contractName: '隔离合同',
    revision: state.revision,
    canComplete: pending,
    canRetry: true,
    gridAssociation: true,
    projectRecordId: pending ? undefined : 'recProject',
    projectName: pending ? undefined : '隔离项目',
    canAssociateSubsystems: !pending,
    canCreateProject: pending,
    canCreateSubsystem: !pending,
    operatorRequired: true,
    operatorInfo: state.operator,
    canEditOperator: state.scenario === 'association-editable',
    externalDebugProviderMode: true,
  };
};
const ticket = () => ({
  ticketNo: 'SC-ISOLATED-001',
  title: '隔离调试准备工单',
  readonlyDetails: { sections: [], materialRows: [] },
  statusLabel: '待关联项目',
  currentNode: '',
  contractNo: 'QA-CONTRACT',
  contractName: '隔离合同',
  salesName: '隔离销售',
  serviceLevel: '标准',
  constructionText: '无需施工',
  debugText: '需调试',
  acceptanceText: '线上验收',
  orderNo: '',
  serviceAddress: '隔离服务地址',
  parkingContact: '隔离联系人',
  parkingContactPhone: '',
  operatorInfo: state.operator,
  plannedConstructionStart: '',
  plannedConstructionEnd: '',
  projectManager: '隔离项目经理',
});

(async () => {
  const bundled = await build({
    root,
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    resolve: {
      alias: {
        '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
        '@client': path.join(root, 'client'),
        '@shared': path.join(root, 'shared'),
        '@': path.join(root, 'client/src'),
      },
    },
    plugins: [{
      name: 'debug-info-gating-qa',
      enforce: 'pre',
      resolveId(name) {
        if (name === 'debug-info-gating-entry.tsx') return path.join(output, name);
        if (name === '@client/src/employee-auth/employee-upload') return '\0upload';
        if (name === '@client/src/employee-auth/employee-links') return '\0links';
        if (name.endsWith('/amap-checkin')) return '\0location';
        if (name.startsWith('@lark-apaas/') && !name.endsWith('.css')) return '\0sdk';
      },
      load(id) {
        if (id === path.join(output, 'debug-info-gating-entry.tsx')) return entry;
        const normalizedId = id.replaceAll('\\', '/');
        if (normalizedId.endsWith('/employee-auth/employee-upload.ts')) return 'export const uploadEmployeeAwareFile=async()=>({error:null,data:{download_url:"/qa-file",file_path:"qa/file"}});';
        if (normalizedId.endsWith('/employee-auth/employee-links.ts')) return 'export const customerPageUrl=value=>value;';
        if (id === '\0upload') return 'export const uploadEmployeeAwareFile=async()=>({error:null,data:{download_url:"/qa-file",file_path:"qa/file"}});';
        if (id === '\0links') return 'export const customerPageUrl=value=>value;';
        if (id === '\0location') return 'export const locateForCheckin=async()=>({longitude:113,latitude:23});';
        if (id === '\0sdk') return `
          import React from 'react';
          import axios from 'axios';
          export const axiosForBackend=axios.create();
          export const getAxiosForBackend=()=>axiosForBackend;
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
        `;
      },
    }],
    build: {
      write: false,
      cssCodeSplit: false,
      rollupOptions: { input: 'debug-info-gating-entry.tsx', output: { codeSplitting: false } },
    },
  });
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'app.js'), bundled.output.find(file => file.isEntry).code);
  const css = bundled.output.find(file => file.fileName.endsWith('.css'));
  fs.writeFileSync(path.join(output, 'styles.css'), css?.source ?? '');
  fs.writeFileSync(path.join(output, 'index.html'), '<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  fs.writeFileSync(path.join(__dirname, 'source-manifest.json'), JSON.stringify(source.map(file => ({
    file,
    sha256: createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex'),
  })), null, 2));

  http.createServer(async (request, response) => {
    const json = (body, status = 200) => {
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(status >= 400 ? { error: { message: body.message ?? '隔离请求失败' } } : body));
    };
    const readBody = async () => {
      let data = '';
      for await (const chunk of request) data += chunk;
      return data ? JSON.parse(data) : {};
    };
    try {
      const url = new URL(request.url, `http://127.0.0.1:${port}`);
      if (url.pathname === '/qa/state') return json(state);
      if (url.pathname === '/qa/control') {
        const control = await readBody();
        if (control.reset) reset();
        for (const key of ['scenario', 'operator', 'operatorConflict']) {
          if (control[key] !== undefined) state[key] = control[key];
        }
        if (control.bumpRevision) state.revision++;
        return json(state);
      }
      if (url.pathname.startsWith('/api/')) {
        state.requests.push({ method: request.method, path: url.pathname, query: Object.fromEntries(url.searchParams) });
        if (url.pathname === '/api/delivery-migrated/debugging/tickets/fixture') {
          return request.method === 'GET' ? json(debuggingDocument()) : json({ success: true });
        }
        if (url.pathname === '/api/delivery-migrated/project-association/fixture') return json(association());
        if (url.pathname === '/api/delivery-migrated/project-association/fixture/ticket') return json(ticket());
        if (url.pathname === '/api/delivery-migrated/project-association/fixture/projects') {
          return json({
            items: [{ id: 'recProject', name: '隔离项目', address: '隔离服务地址' }],
            next: null,
            suggestions: state.scenario === 'association-pending' ? [{ id: 'recProject', name: '隔离项目', address: '隔离服务地址' }] : [],
            uniqueMatch: state.scenario === 'association-pending' ? { id: 'recProject', name: '隔离项目', address: '隔离服务地址' } : null,
          });
        }
        if (url.pathname === '/api/delivery-migrated/project-association/fixture/subsystem-association' || url.pathname === '/api/delivery-migrated/delivery/tickets/fixture/subsystem-association') {
          return json({
            ticketId: 'fixture', revision: state.revision, canEdit: false, lockedReason: '隔离资料只读。',
            selected: state.project ? [subsystem] : [], items: [], hasMore: false,
          });
        }
        if (url.pathname === '/api/delivery-migrated/project-association/fixture/complete') {
          const command = await readBody();
          if (typeof command.operatorInfo !== 'string' || !command.operatorInfo.trim()) {
            return json({ message: '运营方/管理方必填' }, 400);
          }
          state.project = { id: command.projectRecordId, name: '隔离项目' };
          state.operator = command.operatorInfo;
          state.revision++;
          state.scenario = 'association-readonly';
          return json({ success: true });
        }
        if (url.pathname === '/api/delivery-migrated/project-association/fixture/operator-info') {
          const command = await readBody();
          if (command.revision !== state.revision) return json({ message: '工单已更新，请刷新后重试' }, 409);
          state.operator = command.operatorInfo;
          state.revision++;
          return json({ success: true, revision: state.revision, operatorInfo: command.operatorInfo });
        }
        return json({ message: `隔离API未配置：${request.method} ${url.pathname}` }, 404);
      }
      const filename = url.pathname === '/app.js' ? 'app.js' : url.pathname === '/styles.css' ? 'styles.css' : 'index.html';
      response.setHeader('content-type', filename.endsWith('.js') ? 'application/javascript; charset=utf-8' : filename.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8');
      response.end(fs.readFileSync(path.join(output, filename)));
    } catch (error) {
      json({ message: error.message }, 500);
    }
  }).listen(port, '127.0.0.1', () => console.log(`Debug info gating actual-component fixture at http://127.0.0.1:${port}`));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
