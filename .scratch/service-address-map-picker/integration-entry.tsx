import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DeliveryCreateDialog from '../../client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog';
import DeliveryFieldsPanel from '../../client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel';
import TicketInfoEditor from '../../client/src/delivery/legacy/pages/ticket-detail/TicketInfoEditor';
import { readDeliveryFieldValues, readContractDeliverySource } from '../../shared/delivery-source/delivery-fields';

const w = window as any;
const contractId = '11111111-1111-4111-8111-111111111111';
const ticketId = '22222222-2222-4222-8222-222222222222';
const oldStaff = '33333333-3333-4333-8333-333333333333';
const newStaff = '44444444-4444-4444-8444-444444444444';
const locations = [
  { longitude: 113.220148, latitude: 22.867626, province: '广东省', city: '佛山市', district: '顺德区', town: '伦教街道', serviceAddress: '广东省佛山市顺德区伦教街道办事处' },
  { longitude: 113.118, latitude: 23.026, province: '广东省', city: '佛山市', district: '禅城区', town: '祖庙街道', serviceAddress: '广东省佛山市禅城区祖庙街道普澜二街' },
];
w.testState = { requests: [], submissions: [], pendingGeocodes: [], geocodeDelay: false, geoError: false, reverseError: false };
const state = w.testState;
const source = { ...readContractDeliverySource({}), salesName: '测试销售员', salesUserId: 'test-sales', serviceLevel: 'SLA-A', acceptanceRequirement: 'none' };
const values = readDeliveryFieldValues({
  ...locations[1], parkingContact: '测试联系人', parkingContactPhone: '13800000000',
  operatorInfo: '现有运营方信息', projectManagerStaffId: oldStaff,
});
const document: any = {
  ticketId, revision: 1, contractId, contractNo: 'DOC-MAP-ISOLATED', projectId: null,
  projectName: null, projectAddress: null, projectManagerName: '原负责人', erpOrderNo: null,
  needConstruction: false, debugMode: 'none', surveyTicketNo: null, materialRows: [],
  surveyAttachments: [], source, values, subsystems: [], missingFields: [],
};
const ticket: any = {
  id: ticketId, ticketNo: 'SC-MAP-ISOLATED', title: '地图选址隔离工单', ticketType: 'delivery',
  status: 'pending_project', contactName: '测试联系人', contactPhone: '13800000000',
  ...locations[1], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
};
w.fixtureRequest = async (c: any) => {
  const url = c.url || '', params = c.params || {};
  state.requests.push({ url, method: c.method || 'GET', params, data: c.data });
  if (new URLSearchParams(location.search).has('realmap') &&
      (/\/maps\/(search|reverse)$/.test(url) || url.endsWith('/map-config'))) {
    const suffix = url.replace('/api/delivery-migrated', '');
    const response = await fetch('/real-api' + suffix + '?' + new URLSearchParams(params));
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || '地图请求失败');
    return data;
  }
  if (url.endsWith('/delivery/erp-contracts')) return {
    items: [{ recordId: contractId, docNo: 'DOC-MAP-ISOLATED', title: '地图选址测试合同', customerName: '测试客户', approvalStatus: '已审核', owner: '测试销售员' }],
    total: 1, page: 1, pageSize: 30, hasMore: false,
  };
  if (url.endsWith('/erp-contracts/ensure')) return { contractId, created: false };
  if (url.endsWith('/create-context')) return { contractId, contractNo: 'DOC-MAP-ISOLATED', projectId: null,
    orderNo: null, needConstruction: false, debugMode: 'none', source };
  if (url.endsWith('/project-manager')) return { gridId: ticketId,
    staffId: params.district === '顺德区' ? newStaff : oldStaff,
    staffName: params.district === '顺德区' ? '地图新负责人' : '原负责人' };
  if (url.endsWith('/maps/search')) return { items: locations.map((p, i) => ({ ...p, id: 'poi-'+i, name: i ? '祖庙地点' : '伦教街道办事处', address: p.serviceAddress })) };
  if (url.endsWith('/maps/reverse')) {
    if (state.reverseError) throw new Error('测试逆解析失败');
    return { ...locations[params.longitude > 113.2 ? 0 : 1], longitude: Number(params.longitude), latitude: Number(params.latitude) };
  }
  if (url.endsWith('/maps/geocode')) {
    if (state.geocodeDelay) return new Promise(resolve => state.pendingGeocodes.push(() => resolve({ ...locations[1] })));
    return { ...locations[1] };
  }
  if (url.endsWith('/map-config')) return { key: 'fixture-only', securityJsCode: null, serviceHost: null };
  if (/\/delivery\/tickets\/.+\/fields$/.test(url) || /\/delivery\/tickets\/.+\/fields/.test(url) || url.includes('/delivery-fields')) {
    if (c.method === 'POST' || c.method === 'PUT') {
      if (state.saveFail) throw new Error('隔离保存失败');
      state.submissions.push(c.data);
      document.values = { ...c.data.values };
      document.projectManagerName = c.data.values.district === '顺德区' ? '地图新负责人' : '原负责人';
      document.values.projectManagerStaffId = c.data.values.district === '顺德区' ? newStaff : oldStaff;
      document.revision++;
    }
    return structuredClone(document);
  }
  if (url.endsWith('/tickets/delivery')) {
    state.submissions.push(c.data);
    return { ...ticket, ...c.data.values };
  }
  if (url.endsWith('/info')) {
    state.submissions.push(c.data); Object.assign(ticket, c.data); return structuredClone(ticket);
  }
  if (url.includes('/fields')) return structuredClone(document);
  if (url.includes('/subsystems')) return [];
  return { items: [], total: 0 };
};
class FakeMap {
  events: Record<string, any> = {};
  constructor(element: HTMLElement) { element.textContent = '隔离地图：事件由测试协议驱动'; w.fixtureMap = this; }
  on(name: string, cb: any) { this.events[name] = cb; }
  add() {}
  setZoomAndCenter() {}
  destroy() {}
}
class FakeMarker {
  events: Record<string, any> = {};
  constructor() { w.fixtureMarker = this; }
  on(name: string, cb: any) { this.events[name] = cb; }
  setPosition() {}
}
if (!new URLSearchParams(location.search).has('realmap')) w.AMap = {
  Map: FakeMap, Marker: FakeMarker, plugin: (_: any, cb: any) => cb(),
  Geolocation: class {
    getCurrentPosition(cb: any) {
      if (state.geoError) cb('error', {});
      else cb('complete', { position: { getLng: () => locations[0].longitude, getLat: () => locations[0].latitude } });
    }
  },
};
w.fixturePick = (i = 0, drag = false) => {
  const p = locations[i];
  const event = { lnglat: { getLng: () => p.longitude, getLat: () => p.latitude } };
  (drag ? w.fixtureMarker.events.dragend : w.fixtureMap.events.click)(event);
};
w.fixtureDocument = document;
w.fixtureTicket = ticket;
function App() {
  const [mode, setMode] = useState('create');
  const [open, setOpen] = useState(true);
  return <><nav>{['create', 'edit', 'survey', 'aftersales'].map(m => <button key={m} onClick={() => { setMode(m); setOpen(true); }}>{m}</button>)}</nav>
    {mode === 'create' && <DeliveryCreateDialog key={mode} open={open} onOpenChange={setOpen} />}
    {mode === 'edit' && <DeliveryFieldsPanel key={mode} ticket={ticket} initiallyEditing />}
    {['survey', 'aftersales'].includes(mode) && <TicketInfoEditor key={mode} ticket={{ ...ticket, ticketType: mode }} initiallyOpen />}
    <pre id="submissions">{/* read via testState, no credentials */}</pre>
  </>;
}
const cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
createRoot(documentGlobal()).render(<QueryClientProvider client={cache}><MemoryRouter><App /></MemoryRouter></QueryClientProvider>);
function documentGlobal() { return window.document.getElementById('root')!; }
