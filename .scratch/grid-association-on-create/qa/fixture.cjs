const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { build } = require('vite');
const root = path.resolve(__dirname, '../../..');
const output = path.join(__dirname, 'build');
const port = 5194;
const source = [
  'client/src/delivery/ProjectAssociationPage.tsx',
  'client/src/delivery/legacy/components/SubsystemAssociationPanel.tsx',
  'client/src/delivery/GridAssociationCreate.tsx',
];
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import {ErrorBoundary} from 'react-error-boundary';
import Association from '@client/src/delivery/ProjectAssociationPage';
import {installBackendErrorHandling} from '@client/src/lib/backend-http-errors';
import '@client/src/index.css';
window.qa={errors:[],async control(value){return (await fetch('/qa/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)})).json()},async state(){return (await fetch('/qa/state')).json()}};
installBackendErrorHandling();
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(<QueryClientProvider client={cache}><BrowserRouter><ErrorBoundary onError={error=>window.qa.errors.push(error.message)} fallbackRender={({error})=><p data-render-error>{error.message}</p>}><Routes><Route path="/delivery/associate/:id" element={<Association/>}/></Routes></ErrorBoundary></BrowserRouter></QueryClientProvider>);
`;
const projects = [
  { id: 'recProjectA', name: '本网格地址唯一项目', address: '上海市杨浦区测试路88号' },
  { id: 'recProjectB', name: '本网格第二个候选项目', address: '上海市杨浦区测试路88号' },
];
const subsystem = {
  id: 'base:recSubsystemA', name: '正式出入口子系统', source: 'base',
  projectId: 'isolated-project', productType: '出入口', systemSoftware: '测试正式软件',
  parkcode: 'QA-PARK-001', sourceParkcode: 'SOURCE-DO-NOT-USE', authorizationTime: null,
  photoCategories: ['0'], missingFields: [], contractId: '', createdAt: '', address: projects[0].address,
};
const original = () => ({
  revision: 0, project: null, selected: [], nextFailure: 0, readFailure: 0,
  mode: 'unique', readOnly: false, requests: [], createCount: 0, createdProjects: [], createdSubsystems: [], creations: {}, loseCreateResponse: false,
});
let state = original();
const json = (response, status, body) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(status >= 400 && body.message ? { error: { message: body.message } } : body));
};
async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}
const association = () => ({
  job: { state: state.project ? 'complete' : 'pending', name: '隔离网格员', card: 'sent', projectRecordId: state.project?.id },
  ticketNo: 'SC-ISOLATED-GRID', contractNo: 'QA-CONTRACT', contractName: '隔离流程合同',
  revision: state.revision, canComplete: !state.project && !state.readOnly, canRetry: true,
  gridAssociation: true, projectRecordId: state.project?.id, projectName: state.project?.name,
  canAssociateSubsystems: !!state.project && !state.readOnly, canCreateProject: !state.project && !state.readOnly,
  canCreateSubsystem: !!state.project && !state.readOnly,
});
const subsystemDocument = (search = '') => ({
  ticketId: 'isolated-grid', revision: state.revision, canEdit: !state.readOnly,
  lockedReason: state.readOnly ? '当前仅可查看子系统关联。' : '',
  selected: state.selected, items: [{ ...subsystem, parkcode: state.mode === 'empty-code' ? null : subsystem.parkcode }, ...state.createdSubsystems]
    .filter(item => item.name.includes(search)),
  hasMore: false,
});
(async () => {
  const bundled = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: { alias: {
      '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src'),
    } },
    plugins: [{
      name: 'grid-association-qa', enforce: 'pre',
      resolveId(name) {
        if (name === 'grid-association-qa.tsx') return path.join(output, name);
        if (name.startsWith('@lark-apaas/') && !name.endsWith('.css')) return '\0qa-sdk';
      },
      load(id) {
        if (id === path.join(output, 'grid-association-qa.tsx')) return entry;
        if (id === '\0qa-sdk') return `
          import React from 'react';
          import axios from 'axios';
          export const axiosForBackend=axios.create();
          export const getAxiosForBackend=()=>axiosForBackend;
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
          export const resolveAppUrl=value=>value;
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'grid-association-qa.tsx', output: { codeSplitting: false } } },
  });
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'app.js'), bundled.output.find(file => file.isEntry).code);
  const css = bundled.output.find(file => file.fileName.endsWith('.css'));
  fs.writeFileSync(path.join(output, 'styles.css'), css?.source ?? '');
  fs.writeFileSync(path.join(output, 'index.html'), '<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  fs.writeFileSync(path.join(__dirname, 'source-manifest.json'), JSON.stringify(source.map(file => ({
    file, sha256: createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex'),
  })), null, 2));
  http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://127.0.0.1:${port}`);
      if (url.pathname === '/qa/state') return json(response, 200, state);
      if (url.pathname === '/qa/control') {
        const control = await readBody(request);
        if (control.reset) state = original();
        for (const key of ['mode', 'nextFailure', 'readFailure', 'readOnly', 'loseCreateResponse']) {
          if (control[key] !== undefined) state[key] = control[key];
        }
        if (control.associated) { state.project = projects[0]; state.revision++; }
        if (control.bumpRevision) state.revision++;
        return json(response, 200, state);
      }
      if (url.pathname.startsWith('/api/')) {
        state.requests.push({ method: request.method, path: url.pathname });
        if (request.method === 'GET' && state.readFailure) {
          const status = state.readFailure;
          state.readFailure = 0;
          return json(response, status, { message: '隔离读取失败，请重试' });
        }
        if (request.method !== 'GET' && state.nextFailure) {
          const status = state.nextFailure;
          state.nextFailure = 0;
          return json(response, status, { message: status === 409 ? '工单已更新，请刷新后重试' : status === 403 ? '当前无办理权限' : '保存失败，请重试' });
        }
        const suffix = url.pathname.split('/isolated-grid')[1] ?? '';
        if (url.pathname.includes('/subsystem-association')) {
          if (request.method === 'PUT') {
            const command = await readBody(request);
            if (state.readOnly) return json(response, 403, { message: '当前无办理权限' });
            if (command.revision !== state.revision) return json(response, 409, { message: '工单已更新，请刷新后重试' });
            state.selected = command.subsystemIds.map(id => state.createdSubsystems.find(item => item.id === id)
              ?? { ...subsystem, id, parkcode: state.mode === 'empty-code' ? null : subsystem.parkcode });
            state.revision++;
          }
          return json(response, 200, subsystemDocument(request.method === 'GET' ? url.searchParams.get('search') ?? '' : ''));
        }
        if (suffix === '/ticket') return json(response, 200, {
          ticketNo: 'SC-ISOLATED-GRID', title: '网格员办理隔离工单', statusLabel: state.project ? '待派单' : '待关联项目',
          currentNode: state.project ? 'construction' : '', contractNo: 'QA-CONTRACT', contractName: '隔离流程合同',
          salesName: '隔离销售', serviceLevel: '标准', constructionText: '需施工', debugText: '需调试',
          acceptanceText: '线上验收', serviceAddress: projects[0].address, projectManager: '隔离网格员',
          parkingContact: '隔离联系人', parkingContactPhone: '未使用真实号码', operatorInfo: '',
          plannedConstructionStart: '', plannedConstructionEnd: '',
        });
        if (suffix === '/projects') {
          const keyword = url.searchParams.get('keyword') ?? '';
          const items = [...projects, ...state.createdProjects].filter(project => project.name.includes(keyword));
          const suggestions = state.mode === 'none' ? [] : state.mode === 'multiple' ? projects : [projects[0]];
          return json(response, 200, { items, next: null, suggestions, uniqueMatch: suggestions.length === 1 ? suggestions[0] : null });
        }
        if (suffix === '/complete') {
          const command = await readBody(request);
          if (state.readOnly) return json(response, 403, { message: '当前无办理权限' });
          if (command.revision !== state.revision) return json(response, 409, { message: '工单已更新，请刷新后重试' });
          state.project = [...projects, ...state.createdProjects].find(project => project.id === command.projectRecordId);
          if (!state.project) return json(response, 403, { message: '仅可关联本人网格项目' });
          state.revision++;
          return json(response, 200, { success: true });
        }
        if (suffix === '/create-options') return json(response, 200, {
          solutionOptions: ['出入口', '车位引导', '人行门禁'], softwareTypeInput: 'text',
          projectFields: ['项目名称', '详细地址', '接单责任归属'], providers: [], staff: [],
        });
        if (suffix === '/create-project' || suffix === '/create-subsystem') {
          const command = await readBody(request);
          if (state.readOnly) return json(response, 403, { message: '当前无办理权限' });
          if (state.creations[command.requestId]) return json(response, 200, state.creations[command.requestId]);
          if (command.revision !== state.revision) return json(response, 409, { message: '工单已更新，请刷新后重试' });
          state.createCount++;
          if (suffix === '/create-project') {
            const saved = { id: 'recCreatedProject', recordId: 'recCreatedProject', name: command.values.项目名称, address: command.values.详细地址 };
            state.createdProjects.push(saved);
            state.creations[command.requestId] = saved;
          } else {
            const saved = { id: 'base:recCreatedSubsystem', recordId: 'recCreatedSubsystem', name: command.name, softwareType: command.softwareType, parkcode: null };
            state.createdSubsystems.push({ ...subsystem, ...saved, systemSoftware: command.softwareType });
            state.creations[command.requestId] = saved;
          }
          if (state.loseCreateResponse) {
            state.loseCreateResponse = false;
            return json(response, 502, { message: '正式档案已创建但回读失败，请重试恢复已创建档案' });
          }
          return json(response, 200, state.creations[command.requestId]);
        }
        if (!suffix) return json(response, 200, association());
        return json(response, 404, { message: `隔离API未配置：${request.method} ${url.pathname}` });
      }
      const filename = url.pathname === '/app.js' ? 'app.js' : url.pathname === '/styles.css' ? 'styles.css' : 'index.html';
      response.setHeader('content-type', filename.endsWith('.js') ? 'application/javascript; charset=utf-8' : filename.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8');
      response.end(fs.readFileSync(path.join(output, filename)));
    } catch (error) {
      json(response, 500, { message: error.message });
    }
  }).listen(port, '127.0.0.1', () => console.log(`Grid association actual-component QA at http://127.0.0.1:${port}`));
})().catch(error => { console.error(error); process.exitCode = 1; });
