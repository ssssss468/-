import React from 'react';
import {deliveryFieldValuesSchema, contractDeliverySourceSchema} from '@shared/delivery-source/delivery-fields';
const root = '/api/delivery-migrated/software-licenses/';
const states = ['completed', 'missing', 'conflict', 'blocked', 'partial', 'pending'];
const state = (status: string, id: string) => status === 'pending' ? null : {
  version: 1, instanceCode: 'instance-' + id, approvalStatus: 'APPROVED', status,
  attempts: 1, lastAttemptAt: '2026-12-16T08:00:00Z',
  completedAt: status === 'completed' ? '2026-12-16T08:00:00Z' : null,
  message: status === 'completed' ? '正式子系统已回填' : '当前结果待核对',
  results: [
    {targetId: 'rec' + id, source: 'main', rowIndex: null, submittedCode: 'SUBMIT-OLD',
      approvedCode: status === 'missing' ? '' : 'NEW-' + id, previousOfficialCode: '', officialCode: status === 'completed' ? 'NEW-' + id : '',
      status: status === 'completed' ? 'completed' : status === 'missing' ? 'missing' : status === 'blocked' ? 'invalid_target' : 'conflict',
      message: status === 'completed' ? '正式子系统已回填并回读' : '待补充或核实后重试',
      updatedAt: '2026-12-16T08:00:00Z', evidence: {instanceCode: 'instance-' + id, widgetId: 'widget-main'}},
    {targetId: 'recExtension' + id, source: 'extension', rowIndex: 0, submittedCode: 'EXT-OLD',
      approvedCode: 'EXT-NEW', previousOfficialCode: '', officialCode: 'EXT-NEW', status: 'completed',
      message: '延期子系统已回填', updatedAt: '2026-12-16T08:00:00Z',
      evidence: {instanceCode: 'instance-' + id, widgetId: 'widget-extension'}},
  ],
};
const initial = states.map(id => ({
  id, project_name: '子系统-' + id, apply_type: '常规软件授权', apply_user: '实际测试用户',
  apply_time: '2026-12-16 10:00', remark: '', apply_status: id === 'pending' ? '审批中' : '审批通过待授权',
  license_code: 'AUTH-' + id, apply_status_code: 1, audit_status: id === 'pending' ? 0 : 3,
  feishu_status: id === 'pending' ? 'PENDING' : 'APPROVED', feishu_flow_id: 'instance-' + id,
  handel_license_status: true, apply_type_code: 0, software_type_code: 0,
  park_code: id === 'completed' ? 'NEW-' + id : '',
  parkcode_backfill: state(id, id),
}));
let rows = structuredClone(initial);
const initialPcDocument = {ticketId: 'pc-fixture', revision: 1, contractId: 'contract', contractNo: 'CONTRACT-PC',
  projectId: 'project', projectName: 'PC回填隔离项目', projectAddress: null, projectManagerName: '项目负责人',
  erpOrderNo: null, needConstruction: true, debugMode: 'onsite', surveyTicketNo: null, materialRows: [],
  surveyAttachments: [], source: contractDeliverySourceSchema.parse({salesName: '销售甲', acceptanceRequirement: 'none'}),
  values: deliveryFieldValuesSchema.parse({province: '广东省', city: '深圳市', district: '南山区',
    serviceAddress: 'PC隔离服务地址', operatorInfo: '项目运营单位'}),
  subsystems: [
    {id: 'base:recMain', name: '主子系统', parkcode: 'MAIN-PC-01', sourceParkcode: null, systemSoftware: 'ACMS'},
    {id: 'base:recSecond', name: '第二子系统', parkcode: null, sourceParkcode: 'SOURCE-PC-02', systemSoftware: '智泊云'},
  ], missingFields: []};
const pcLoad = () => JSON.parse(localStorage.getItem('parkcode-pc-ui-document') || JSON.stringify(initialPcDocument));
const pcSave = (document: any) => localStorage.setItem('parkcode-pc-ui-document', JSON.stringify(document));
(window as any).fixture = { calls: [], pcLoad, pcSave, pcReset: () => pcSave(initialPcDocument) };
export const resolveAppUrl = (value: string) => value;
export const UniversalLink = ({to, children, ...props}: any) => <a href={to} {...props}>{children}</a>;
export const getDefaultBucketId = () => 'isolated';
export const getUserInfo = async () => ({});
export const UserDisplay = () => <span>销售甲</span>;
export const logger = {debug() {}, info() {}, warn() {}, error() {}};
export default function Placeholder() { return <p>本夹具未操作授权申请或授权结果表单</p>; }
const backend: any = {
  async get(url: string) {
    (window as any).fixture.calls.push({url, method: 'GET'});
    if (url.endsWith('/fields')) return {data: pcLoad()};
    if (url.endsWith('/details')) return {data: {document: pcLoad(), ticketNo: 'SC-PC-TEST', title: 'PC回填隔离工单',
      createdAt: '2026-12-16T08:00:00Z', contractName: 'PC隔离合同', salesName: '销售甲', people: []}};
    if (url.includes('/provider-assignment/')) return {data: {selectedStaff: [], ticketNo: 'SC-PC-TEST',
      projectName: 'PC回填隔离项目', revision: 1, needsDebug: true, constructionStaffId: '', debugStaffId: '',
      constructionChecklistUrl: '', constructionProjectList: '', debugProjectList: '', canComplete: false,
      job: {state: 'pending', card: 'sent', name: '确认群'}}};
    if (url === root + 'configuration') return {data: {readConfigured: true, writesEnabled: true, message: '隔离接口验证'}};
    if (url === root + 'approval-fields') return {data: {approvalName: '隔离审批定义', fields: [], warnings: []}};
    return {data: []};
  },
  async post(url: string, body: any) {
    (window as any).fixture.calls.push({url, body});
    if (url === root + 'list') return {data: {data: {items: structuredClone(rows), total: rows.length}}};
    const row = rows.find(item => item.id === body.id);
    if (!row) throw Error('夹具申请不存在');
    if (url === root + 'detail') return {data: {data: {license_data: {
      ...structuredClone(row), pro_name: row.project_name,
      submitted_park_code: 'SUBMIT-OLD', examine_opinion_list: [],
    }}}};
    if (url === root + 'retry-parkcode') {
      await new Promise(resolve => setTimeout(resolve, 300));
      if ((window as any).fixture.failRetry) {
        (window as any).fixture.failRetry = false;
        throw {response: {data: {error: {message: '隔离重试失败，请稍后重试'}}}};
      }
      row.park_code = 'NEW-' + row.id;
      row.parkcode_backfill = state('completed', row.id);
      return {data: {code: 0, data: {parkcode: structuredClone(row.parkcode_backfill)}}};
    }
    return {data: {code: 0}};
  },
};
export const axiosForBackend: any = Object.assign((options: any) => {
  if (options.method === 'GET') return backend.get(options.url);
  if (options.method === 'POST') return backend.post(options.url, options.data);
  throw Error('PC只读夹具禁止写入');
}, backend);
