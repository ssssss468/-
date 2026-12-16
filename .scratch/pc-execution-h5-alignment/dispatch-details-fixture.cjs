// Isolated real React page fixture. No production requests, accounts or messages.
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');

const root = process.cwd();
const entry = `
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Pc from '@client/src/delivery/legacy/pages/ticket-detail/TicketDetailPage';
import '@client/src/index.css';

const scenario = new URLSearchParams(location.search).get('scenario') || 'ok';
window.fixture = { gets: [], posts: [], failAssistReads: 0, revision: 3 };
window.assist = {
  ticketId: 'fixture-ticket', revision: window.fixture.revision,
  canAssist: scenario === 'ok', canReassignNotify: scenario === 'ok',
  debugStaffId: 'debug-a', debugStaffName: '张调试',
  assistDebugStaffId: '', assistDebugStaffName: null,
  options: [{ id: 'debug-b', name: '李协助' }, { id: 'debug-a', name: '张调试' }],
};
window.transfer = {
  ticketId: 'fixture-ticket', revision: window.fixture.revision,
  canTransfer: scenario === 'ok', internalOptions: [{ id: 'debug-c', name: '王内部' }],
  externalState: '', externalStaffName: null,
};

window.api = async (method, url, body) => {
  if (method === 'POST') window.fixture.posts.push({ url, body });
  else window.fixture.gets.push(url);
  if (url.includes('/assist-debug') && window.fixture.failAssistReads > 0) {
    window.fixture.failAssistReads--;
    throw { response: { status: 503 } };
  }
  if (method === 'POST' && url.includes('/assist-debug')) {
    if (body.revision !== window.assist.revision) throw { response: { status: 409 } };
    if (body.staffId === window.assist.debugStaffId) throw { response: { status: 400, data: { message: '该人员是原调试服务商' } } };
    window.assist.revision++;
    window.assist.assistDebugStaffId = body.staffId;
    window.assist.assistDebugStaffName = window.assist.options.find(person => person.id === body.staffId)?.name ?? '';
    window.transfer.revision = window.assist.revision;
    return { data: structuredClone(window.assist) };
  }
  if (method === 'POST' && url.includes('/reassign-notify')) return { data: { ticketId: 'fixture-ticket', debugStaffId: window.assist.debugStaffId } };
  if (method === 'POST' && url.includes('/transfer/internal')) {
    if (body.revision !== window.transfer.revision) throw { response: { status: 409 } };
    window.transfer.revision++;
    window.assist.debugStaffId = body.staffId;
    window.assist.debugStaffName = window.transfer.internalOptions.find(person => person.id === body.staffId)?.name ?? '';
    window.assist.assistDebugStaffId = '';
    window.assist.assistDebugStaffName = null;
    return { data: { ticketId: 'fixture-ticket', debugStaffId: body.staffId } };
  }
  if (method === 'POST' && url.includes('/transfer/external')) {
    window.transfer.externalState = 'pending';
    return { data: { ticketId: 'fixture-ticket' } };
  }
  if (url.includes('/assist-debug')) return { data: structuredClone(window.assist) };
  if (url.includes('/transfer')) return { data: structuredClone(window.transfer) };
  if (url.includes('delivery-fields')) return { data: { revision: 1, values: { constructionDraft: {} } } };
  throw { response: { status: 404 } };
};

window.cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={window.cache}>
    <MemoryRouter initialEntries={['/delivery/tickets/fixture-ticket']}>
      <Routes><Route path="/delivery/tickets/:id" element={<Pc />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);
`;

(async () => {
  const result = await build({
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
      name: 'dispatch-details-ui-fixture',
      enforce: 'pre',
      resolveId(name) {
        if (name === 'dispatch-details-ui.tsx') return path.join(root, name);
        if (name.endsWith('/useTicketDetail')) return '\0ticket';
        if (/\/(TicketActionBar|DeliveryFieldsPanel|TicketInfoEditor|TicketInfoCards|SubsystemAssociationPanel|BriefingPanel|DeliveryExecutionPanels|ConstructionExecutionPanel|DebuggingExecutionPanel|AcceptanceExecutionPanel|user-display)$/.test(name)) return '\0stub';
        if (name.startsWith('@lark-apaas/') && !name.endsWith('.css') || /\/(TicketAttachment|amap-checkin|ui\/image)$/.test(name) || name === 'qrcode') return '\0boundary';
      },
      load(id) {
        if (id === path.join(root, 'dispatch-details-ui.tsx')) return entry;
        if (id === '\0ticket') {
          return `export const useTicketDetail = () => ({ data: {
            id: 'fixture-ticket', ticketNo: 'SC-LOCAL-001', ticketType: 'delivery', title: '派单面板迁移隔离验证',
            status: 'pending_debugging', currentNode: 'debugging', createdAt: '2026-12-16T01:00:00.000Z', closedAt: null,
            execRecords: [], dispatches: [], logs: [],
          } });`;
        }
        if (id === '\0stub') {
          return `export default () => null;
            export const DeliveryExecutionPanels = () => null;
            export const AcceptanceExecutionPanel = () => null;
            export const UserDisplay = () => null;
            export const DeliveryExecutionSnapshot = () => null;
            export const TicketInfoCards = () => null;`;
        }
        if (id === '\0boundary') {
          return `export const axiosForBackend = Object.assign(
              ({ method = 'GET', url, data }) => window.api(method, url, data),
              {
                get: (url, options) => window.api('GET', url, null, options),
                put: (url, body) => window.api('PUT', url, body),
                post: (url, body) => window.api('POST', url, body),
              },
            );
            export const resolveAppUrl = value => value;
            export const getDataloom = () => ({});
            export const getDefaultBucketId = () => 'fixture-bucket';
            export const TicketAttachment = () => null;
            export const Image = () => null;
            export const locateForCheckin = async () => ({});
            export default () => null;`;
        }
      },
    }],
    build: {
      write: false,
      cssCodeSplit: false,
      rollupOptions: { input: 'dispatch-details-ui.tsx', output: { codeSplitting: false } },
    },
  });
  const js = result.output.find(file => file.isEntry).code;
  const css = result.output.find(file => file.fileName.endsWith('.css')).source;
  const server = http.createServer((request, response) => {
    if (request.url === '/app.js') {
      response.setHeader('content-type', 'application/javascript');
      response.end(js);
    } else if (request.url === '/styles.css') {
      response.setHeader('content-type', 'text/css');
      response.end(css);
    } else {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end('<!doctype html><html lang="zh-CN"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>');
    }
  });
  server.listen(5199, '127.0.0.1', () => console.log('PC派单面板隔离夹具 http://127.0.0.1:5199'));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
