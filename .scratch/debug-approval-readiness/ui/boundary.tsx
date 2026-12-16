import type { ReactNode } from 'react';
import { debuggingState } from '@shared/delivery-source/debugging-execution';
import { contractDeliverySourceSchema, deliveryFieldValuesSchema } from '@shared/delivery-source/delivery-fields';

const subsystems = ['A', 'B'].map((name, index) => ({
  id: 'base:recREADINESS' + name,
  source: 'base' as const,
  name: '隔离子系统' + name,
  parkcode: 'ISOLATED-' + name,
  sourceParkcode: null,
  projectId: 'isolated-project',
  contractId: '',
  createdAt: '',
  productType: '停车收费',
  photoCategories: ['0'],
  missingFields: [],
  systemSoftware: '隔离软件',
  authorizationTime: null,
  carparkCount: null,
  channelCount: null,
  address: null,
}));
const initial = () => ({
  ticketId: 'isolated-readiness',
  revision: 1,
  status: 'pending_debug_approval',
  currentNode: 'debugging',
  canEdit: true,
  readiness: { ready: false, reasons: ['隔离子系统A：软件授权尚未审批通过'], preserved: false },
  fields: {
    ticketId: 'isolated-readiness', revision: 1, contractId: null, contractNo: null,
    projectId: 'isolated-project', projectName: '隔离调试准备验证', projectAddress: null, projectManagerName: null,
    erpOrderNo: null, needConstruction: false, debugMode: 'onsite', surveyTicketNo: null,
    materialRows: [], surveyAttachments: [], subsystems: structuredClone(subsystems),
    values: deliveryFieldValuesSchema.parse({ subsystemIds: subsystems.map(item => item.id) }),
    source: contractDeliverySourceSchema.parse({ acceptanceRequirement: 'none' }),
    providerStaffNames: {}, constructionTransferState: { canTransfer: false, reason: '隔离展示' }, missingFields: [],
  },
  state: debuggingState.parse({ appointmentAt: '2026-12-17T09:00:00Z' }),
  inspectionContext: { constructionInternal: false, checklistStatus: 'not_applicable', files: [] },
});
let doc = initial();
const fixture = {
  reads: [] as string[],
  writes: [] as unknown[],
  get: () => structuredClone(doc),
  setScenario(name: string) {
    doc = initial();
    if (name === 'failed') doc.readiness.reasons = ['隔离子系统A：正式ParkCode回填失败，请重试'];
    if (name === 'partial') doc.readiness.reasons = ['隔离子系统B：审批已通过，正式ParkCode仍未回填'];
    if (name === 'ready') { doc.status = 'pending_debugging'; doc.readiness = { ready: true, reasons: [], preserved: false }; }
    if (name === 'construction') { doc.status = 'in_progress'; doc.currentNode = 'construction'; doc.canEdit = false; doc.fields.needConstruction = true; doc.readiness.reasons = ['施工尚未完成']; }
    if (name === 'legacy') {
      doc.status = 'in_progress';
      doc.readiness = { ready: false, reasons: ['隔离历史已开始，保留现场事实'], preserved: true };
      doc.state = debuggingState.parse({ appointmentAt: '2026-12-17T09:00:00Z', visits: [{
        id: 'isolated-history', at: '2026-12-17T09:10:00Z', longitude: 113, latitude: 23,
        address: '隔离历史记录，非生产定位', staffId: 'isolated-worker', userId: 'isolated',
        outAt: null, outFile: null, signFile: null,
      }] });
    }
    if (name === 'unlinked') { doc.status = 'pending_subsystem'; doc.fields.values.subsystemIds = []; doc.fields.subsystems = []; doc.readiness.reasons = ['请先关联子系统']; }
    window.dispatchEvent(new Event('readiness-fixture-change'));
    return structuredClone(doc);
  },
};
(window as unknown as { readinessFixture: typeof fixture }).readinessFixture = fixture;
export const resolveAppUrl = (url: string) => url;
export const UniversalLink = ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>;
export const UserDisplay = () => <span>隔离人员</span>;
export const getDefaultBucketId = () => 'isolated';
export const locateForCheckin = async () => { throw Error('隔离展示验证不提供定位，不得代替真实签到'); };
export const getDataloom = async () => { throw Error('隔离展示验证不上传生产附件'); };
export const axiosForBackend = {
  async get(url: string) {
    fixture.reads.push(url);
    if (url.includes('subsystem-association')) return { data: { ticketId: doc.ticketId, revision: doc.revision, canEdit: true, selected: doc.fields.subsystems, items: doc.fields.subsystems, hasMore: false } };
    return { data: structuredClone(doc) };
  },
  async post(_url: string, body: unknown) {
    fixture.writes.push(body);
    throw Error('隔离展示不处理真实调试写入');
  },
  async put(_url: string, body: unknown) {
    fixture.writes.push(body);
    throw Error('隔离展示不处理真实关联写入');
  },
};
