import type { ReactNode } from 'react';
import { debuggingState } from '@shared/delivery-source/debugging-execution';
import { contractDeliverySourceSchema, deliveryFieldValuesSchema } from '@shared/delivery-source/delivery-fields';

const persisted = () => {
  try { return JSON.parse(localStorage.getItem('operator-fixture') || 'null'); } catch { return null; }
};
const conflict = () => ({ response: { data: { error: { message: '工单已被其他人修改，请刷新后重试' } } } });
const initial = () => ({
  ticketId: 'isolated-operator',
  revision: persisted()?.revision ?? 4,
  status: 'pending_subsystem',
  currentNode: 'debugging',
  canEdit: true,
  readiness: { ready: false, status: 'pending_subsystem', reasons: ['请先关联子系统'], protected: false, preserved: false },
  fields: {
    ticketId: 'isolated-operator', revision: persisted()?.revision ?? 4, contractId: null, contractNo: null,
    projectId: 'isolated-project', projectName: '运营方隔离联验', projectAddress: null, projectManagerName: null,
    erpOrderNo: null, needConstruction: false, debugMode: 'onsite', surveyTicketNo: null,
    materialRows: [], surveyAttachments: [], subsystems: [],
    values: deliveryFieldValuesSchema.parse({ operatorInfo: persisted()?.operatorInfo ?? '原运营方', debugStaffId: '11111111-1111-4111-8111-111111111111' }),
    source: contractDeliverySourceSchema.parse({ acceptanceRequirement: 'none' }),
    providerStaffNames: {}, constructionTransferState: { canTransfer: false, reason: '隔离展示' }, missingFields: [],
  },
  state: debuggingState.parse({}),
  inspectionContext: { constructionInternal: false, checklistStatus: 'not_applicable', files: [] },
});
let doc = initial();
const fixture = {
  reads: [] as string[],
  writes: (persisted()?.writes ?? []) as unknown[],
  mode: 'success',
  setMode(mode: string) { fixture.mode = mode; },
  reset() { localStorage.removeItem('operator-fixture'); doc = initial(); fixture.mode = 'success'; fixture.writes = []; },
  current: () => structuredClone(doc),
};
(window as unknown as { operatorFixture: typeof fixture }).operatorFixture = fixture;
export const resolveAppUrl = (url: string) => url;
export const UniversalLink = ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>;
export const UserDisplay = () => <span>隔离调试人员</span>;
export const getDefaultBucketId = () => 'isolated';
export const locateForCheckin = async () => { throw Error('隔离验证不提供定位'); };
export const getDataloom = async () => { throw Error('隔离验证不上传附件'); };
export const axiosForBackend = {
  async get(url: string) {
    fixture.reads.push(url);
    if (url.includes('subsystem-association')) return { data: { ticketId: doc.ticketId, revision: doc.revision, canEdit: true, selected: [], items: [], hasMore: false } };
    return { data: structuredClone(doc) };
  },
  async post(_url: string, body: unknown) {
    fixture.writes.push(body);
    throw Error('隔离验证不处理其他调试写入');
  },
  async put(url: string, body: { revision: number; value: string }) {
    fixture.writes.push({ url, ...body });
    localStorage.setItem('operator-fixture', JSON.stringify({ revision: doc.revision, operatorInfo: doc.fields.values.operatorInfo, writes: fixture.writes }));
    if (!url.endsWith('/operator-info')) throw Error('隔离验证不处理关联写入');
    if (fixture.mode === 'stale' && body.revision !== doc.revision) throw conflict();
    if (fixture.mode === 'stale' || fixture.mode === 'failed') throw conflict();
    if (body.revision !== doc.revision) throw conflict();
    doc.fields.values.operatorInfo = body.value.trim();
    doc.revision += 1;
    doc.fields.revision = doc.revision;
    localStorage.setItem('operator-fixture', JSON.stringify({ revision: doc.revision, operatorInfo: doc.fields.values.operatorInfo, writes: fixture.writes }));
    return { data: structuredClone(doc) };
  },
};
