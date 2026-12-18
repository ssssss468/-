import { logger } from '@lark-apaas/client-toolkit/logger';
// Isolated real React fixture. No production requests, accounts, notifications or writes.
// node client/ui-tests/shared-execution-fixture.mjs
import path from 'node:path';
import http from 'node:http';
import { build } from 'vite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const root = path.resolve(__dirname, '../..');
const port = Number(process.env.SHARED_EXECUTION_PORT || 5200);
const entry = `
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TicketTimeline } from '@client/src/delivery/legacy/pages/ticket-detail/TicketTimeline';
import { CONSTRUCTION_BASE_REQUIREMENTS } from '@shared/delivery-source/construction-execution';
import '@client/src/index.css';

const scene = new URLSearchParams(location.search).get('scene') || 'construction-submitted';
const file = (name) => ({ name, url: 'https://fixture.local/' + encodeURIComponent(name), filePath: 'fixture/' + name });
const briefingState = {
  appointmentAt: '2026-12-16T01:00:00.000Z',
  checkin: null,
  files: [file('项目交底资料.pdf')],
  submittedAt: '2026-12-16T01:20:00.000Z',
  submittedBy: 'fixture-trainer',
  signature: { file: file('施工人员交底签字.png'), signedAt: '2026-12-16T01:30:00.000Z', staffId: 'staff-worker', userId: 'worker', revision: 1 },
};
const hiddenRecord = { part: '弱电井', item: '线缆敷设', spec: 'CAT6', quantity: '12' };
const constructionDraft = {
  files: { panorama: [file('现场全景照.png')], checklist: [file('施工检查清单.pdf')] },
  hiddenRecords: [hiddenRecord],
  progressPct: '80',
  progressNote: '当日完成主设备安装',
  abnormalReason: '',
};
const constructionState = {
  review: { result: 'approved', reason: '', reviewer: null, at: '2026-12-16T03:00:00.000Z' },
  briefing: briefingState,
  draft: constructionDraft,
  arrivalHistory: [{ previous: '2026-12-16T01:00:00.000Z', arrivalAt: '2026-12-16T01:05:00.000Z', operatorId: 'staff-worker', changedAt: '2026-12-16T01:10:00.000Z' }],
  submissions: [
    { submittedAt: '2026-12-16T02:00:00.000Z', sourceUrl: 'https://fixture.local/checklist-1', budget: [], draft: constructionDraft, review: { result: 'rejected', reason: '完工照片缺少设备角度', reviewer: null, at: '2026-12-16T02:30:00.000Z' } },
    { submittedAt: '2026-12-16T03:00:00.000Z', sourceUrl: 'https://fixture.local/checklist-2', budget: [], draft: constructionDraft, review: { result: 'approved', reason: '', reviewer: null, at: '2026-12-16T03:10:00.000Z' } },
  ],
  signIn: { time: '2026-12-16T01:00:00.000Z', longitude: 113.1, latitude: 23, address: '隔离签到地址' },
  submittedAt: '2026-12-16T03:00:00.000Z',
  completedAt: null,
  customerToken: null,
  customerReceivedAt: null,
  progress: [{ time: '2026-12-16T02:30:00.000Z', pct: 80, note: '当日完成主设备安装', reason: '' }],
};
const debuggingState = {
  draft: { values: { equipmentConsistent: '一致', constructionResult: '合格' }, files: { debugInspection: [file('调试检查清单.pdf')] } },
  done: ['inspection', 'devices', 'training', 'acceptance'],
  appointmentAt: '2026-12-16T04:00:00.000Z',
  departedAt: '2026-12-16T04:10:00.000Z',
  returnPunch: { at: '2026-12-16T05:30:00.000Z', longitude: 113.1, latitude: 23, staffId: 'staff-debug', userId: 'debug' },
  visits: [
    { arrivalHistory: [], departedAt: '2026-12-16T04:20:00.000Z', at: '2026-12-16T04:00:00.000Z', longitude: 113.1, latitude: 23, address: '调试第一次到访', staffId: 'staff-debug', userId: 'debug', outAt: '2026-12-16T04:20:00.000Z', outFile: file('第一次签退照片.png'), signFile: file('第一次签到照片.png') },
    { arrivalHistory: [], departedAt: null, at: '2026-12-16T04:50:00.000Z', longitude: 113.1, latitude: 23, address: '调试第二次到访', staffId: 'staff-debug', userId: 'debug', outAt: null, outFile: null, signFile: file('第二次签到照片.png') },
  ],
  receiptAt: '2026-12-16T05:00:00.000Z',
  customerAt: '2026-12-16T05:10:00.000Z',
  reviewRequired: false,
  reviewResult: null,
  reviewNote: '',
};
const emptyConstruction = { ...constructionState, submittedAt: null, signIn: null, arrivalHistory: [], submissions: [], progress: [], review: null, briefing: { ...briefingState, submittedAt: null, signature: null } };
const emptyDebugging = { ...debuggingState, done: [], appointmentAt: null, departedAt: null, returnPunch: null, visits: [], receiptAt: null, customerAt: null, reviewResult: null };
const fieldFile = (name) => ({ name, url: 'https://fixture.local/' + encodeURIComponent(name), filePath: 'delivery-acceptance/fixture-ticket/' + name });
const acceptanceDoc = (state) => ({
  ticketId: 'fixture-ticket', ticketNo: 'FIX-001', projectName: '隔离验证项目', requirement: 'online',
  assigneeName: '隔离验收人员', revision: 1, state, started: scene === 'acceptance-pending' ? false : true,
  canEdit: false, submittedAt: state === 'complete' ? '2026-12-16T06:00:00.000Z' : undefined,
  files: state === 'complete' ? [fieldFile('验收附件.pdf')] : [fieldFile('已有验收附件.pdf')], note: state === 'complete' ? '验收完成' : '待提交备注',
});
const fieldsDoc = (requirement) => ({
  ticketId: 'fixture-ticket', revision: 1, projectName: '隔离验证项目', projectAddress: '隔离地址',
  debugMode: 'onsite', source: { acceptanceRequirement: requirement }, values: { subsystemIds: [] }, subsystems: [], missingFields: [], materialRows: [],
  surveyAttachments: [],
});
const ticket = {
  id: 'fixture-ticket', ticketNo: 'FIX-001', ticketType: 'delivery', title: '共用执行展示隔离验证',
  createdAt: '2026-12-15T00:00:00.000Z', status: 'in_progress', currentNode: 'construction',
  needConstruction: true, dispatchMode: 'onsite', checkinAt: '2026-12-16T01:00:00.000Z',
  logs: [], execRecords: [], dispatches: [],
};
if (scene === 'debugging-completed') {
  ticket.execRecords = [
    {id:'assist-new', deliveryNode:'debugging', recordType:'procedure', procedureName:'协助调试执行工时', actionName:'填写协助执行工时', staffName:'协助人员', happenedAt:'2026-12-17T01:00:00.000Z', workMinutes:90, executionPayload:{assistWorkHours:{date:'2026-12-17',startTime:'09:00',endTime:'10:30'}}},
    {id:'debug-record', deliveryNode:'debugging', recordType:'procedure', procedureName:'调试执行快照', actionName:'保存调试草稿', staffName:'调试人员', happenedAt:'2026-12-16T03:00:00.000Z', workMinutes:null, executionPayload:{debugging:{}}},
  ];
}
if (scene === 'construction-skipped') { ticket.needConstruction = false; ticket.currentNode = 'debugging'; }
if (scene === 'construction-not-started') { ticket.checkinAt = null; }
if (scene.startsWith('debugging')) { ticket.currentNode = scene === 'debugging-not-started' ? 'construction' : 'debugging'; }
if (scene === 'debugging-skipped') { ticket.dispatchMode = 'none'; ticket.currentNode = 'debugging'; }
if (scene.startsWith('acceptance')) { ticket.currentNode = 'acceptance'; ticket.status = scene === 'acceptance-pending' ? 'pending_acceptance' : 'completed'; }

window.gets = [];
window.posts = [];
window.puts = [];
window.storageCalls = 0;
window.checkinMounts = 0;
window.qrCalls = 0;
window.mode = 'ok';
window.api = async (method, url, body) => {
  if (method !== 'GET') {
    (method === 'POST' ? window.posts : window.puts).push({ url, body });
    throw Error('fixture blocks business writes');
  }
  window.gets.push(url);
  if (url.includes('/fields')) {
    if (scene === 'acceptance-error') throw { response: { status: 503, data: { message: '来源信息读取失败' } } };
    if (scene === 'acceptance-none') return { data: fieldsDoc('none') };
    if (scene === 'acceptance-offline-ours') return { data: fieldsDoc('offline_ours') };
    return { data: fieldsDoc('online') };
  }
  if (url.includes('/briefing/')) {
    if (scene === 'construction-error') throw { response: { status: 403, data: { message: '无权限' } } };
    return { data: { ticketId: ticket.id, revision: 1, state: emptyConstruction.briefing, canTrain: false, canEdit: false, canConfirm: false, canConstruct: false, actorStaffId: null, trainerStaffId: null, workerStaffId: null } };
  }
  if (url.includes('/construction/tickets/')) {
    if (scene === 'construction-error') throw { response: { status: 403, data: { message: '无权限' } } };
    if (scene === 'construction-skipped' || scene === 'construction-not-started') return { data: { ticketId: ticket.id, revision: 1, appointmentAt: null, state: emptyConstruction, needsCustomer: false, requirementsReady: true, requirements: CONSTRUCTION_BASE_REQUIREMENTS, budgetItems: [] } };
    if (scene === 'construction-in-progress') return { data: { ticketId: ticket.id, revision: 1, appointmentAt: '2026-12-16T01:00:00.000Z', state: { ...constructionState, submittedAt: null, submissions: [], review: null, completedAt: null }, needsCustomer: false, requirementsReady: true, requirements: CONSTRUCTION_BASE_REQUIREMENTS, budgetItems: [] } };
    return { data: { ticketId: ticket.id, revision: 1, appointmentAt: '2026-12-16T01:00:00.000Z', state: constructionState, needsCustomer: false, requirementsReady: true, requirements: CONSTRUCTION_BASE_REQUIREMENTS, budgetItems: [] } };
  }
  if (url.includes('/debugging/')) {
    const state = structuredClone(scene === 'debugging-returned' ? { ...emptyDebugging, reviewResult: 'returned', reviewNote: '现场核查资料不合格' } : emptyDebugging);
    if (scene === 'debugging-completed') return { data: { ticketId: ticket.id, revision: 1, status: 'completed', currentNode: 'acceptance', state: debuggingState, canEdit: false, inspectionContext: { constructionInternal: true, checklistStatus: 'available', files: [file('施工检查清单.pdf')] }, fields: fieldsDoc('online') } };
    return { data: { ticketId: ticket.id, revision: 1, status: 'pending_debugging', currentNode: ticket.currentNode, state, canEdit: false, inspectionContext: { constructionInternal: true, checklistStatus: 'available', files: [file('施工检查清单.pdf')] }, fields: fieldsDoc('online') } };
  }
  if (url.includes('/acceptance/manager/')) {
    if (scene === 'acceptance-denied') throw { response: { status: 403, data: { message: '无权限' } } };
    return { data: acceptanceDoc(scene === 'acceptance-complete' ? 'complete' : 'pending') };
  }
  return { data: {} };
};
window.cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={window.cache}>
    <TicketTimeline ticket={ticket} />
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
      name: 'shared-execution-fixture',
      enforce: 'pre',
      resolveId(name) {
        if (name === 'shared-execution-ui.tsx') return path.join(root, name);
        if (name.endsWith('/useTicketDetail')) return '\0ticket-hook';
        if (/\/(TicketActionBar|DeliveryFieldsPanel|TicketInfoEditor|TicketInfoCards|DebuggingAssistPanel|user-display)$/.test(name)) return '\0unrelated';
        if (name.startsWith('@lark-apaas/') && !name.endsWith('.css') || name === 'qrcode' || /\/(CheckinAction|amap-checkin|ui\/image)$/.test(name)) return '\0boundary';
      },
      load(id) {
        if (id === path.join(root, 'shared-execution-ui.tsx')) return entry;
        if (id === '\0ticket-hook') return `export const useTicketDetail=()=>({data:null});`;
        if (id === '\0unrelated') return `export default ()=>null;export const UserDisplay=()=>null;`;
        if (id === '\0boundary') return `
          const client=(options)=>window.api(options.method||'GET',options.url,options.data,{params:options.params});
          const mockedBackend=Object.assign(client,{get:(url)=>window.api('GET',url),post:(url,data)=>window.api('POST',url,data),put:(url,data)=>window.api('PUT',url,data),defaults:{headers:{}}});
          export const axiosForBackend=mockedBackend,getAxiosForBackend=()=>mockedBackend,resolveAppUrl=(value)=>value,
            UniversalLink=({children})=>children,getDataloom=async()=>{window.storageCalls++;throw Error('fixture blocks storage access')},
            getDefaultBucketId=()=>'fixture-bucket',locateForCheckin=async()=>{window.storageCalls++;throw Error('fixture blocks location')};
          export const CheckinAction=()=>{window.checkinMounts++;return null;};
          export const Image=()=>null;
          export const toast={success:()=>{},error:()=>{}};
          const toDataURL=async()=>{window.qrCalls++;return 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';};
          export default {toDataURL};
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'shared-execution-ui.tsx', output: { codeSplitting: false } } },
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
      response.end(`<!doctype html><html lang="zh-CN"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script>window.__errors=[];window.addEventListener('error',event=>window.__errors.push(event.message+(event.error&&event.error.stack?String.fromCharCode(10)+event.error.stack:'')));window.addEventListener('unhandledrejection',event=>window.__errors.push('rejection: '+event.reason));</script><script type="module" src="/app.js"></script></body></html>`);
    }
  });
  server.listen(port, '127.0.0.1', () => logger.info('PC/H5共用执行区隔离夹具 http://127.0.0.1:' + port));
})().catch(error => {
  logger.error(error);
  process.exitCode = 1;
});
