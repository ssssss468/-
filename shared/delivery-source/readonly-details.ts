import { ACCEPTANCE_REQUIREMENT_LABELS, resolveConstructionBriefingFiles, resolveDebugBriefingFiles, type DeliveryFieldDocument } from './delivery-fields';
import { DELIVERY_NODE_LABELS, TICKET_TYPE_LABELS, getTicketStatusLabel, type DeliveryNode, type TicketType } from './api.interface';
import { debugModeLabel } from './debug-mode';
import { subsystemIdentity } from '../subsystem-display';
import { subsystemChannelVisible } from '../subsystem-management';
import { isDeliveryFieldVisible } from './requirement-visibility';
import { relatedSurveyApprovalDetail, relatedSurveyApprovalItems, type SurveyApprovalResult } from './survey-approvals';

export interface DeliveryDetailSubsystem {
  identity: string;
  software?: string;
  name?: string;
  parkingSpaceCount?: number | null;
  channelCount?: number | null;
  parkcode?: string | null;
  sourceParkcode?: string | null;
}
export interface DeliveryDetailItem { text: string; url?: string; route?: string; subsystem?: DeliveryDetailSubsystem }
export interface DeliveryDetailField {
  key: string;
  label: string;
  value: string;
  items?: DeliveryDetailItem[];
}
export interface DeliveryMaterialRow {
  /** 物料编码 */
  serviceMaterialCode: string;
  /** 物料名称 */
  materialList: string;
  productType?: string;
  specification?: string;
  quantity?: number | null;
}
export interface DeliveryReadonlyDetails {
  version: 1;
  sections: { key: string; title: string; fields: DeliveryDetailField[] }[];
  materialRows: DeliveryMaterialRow[];
}
export interface DeliveryDetailSummary {
  ticketNo?: string; ticketType?: string; title?: string; createdAt?: string | Date | null;
  closedAt?: string | Date | null;
  status?: string; currentNode?: string | null;
  /** 后端统一投影后的展示状态；存在时优先于 status/currentNode 推导 */
  displayStatus?: { code: string; label: string } | null;
  contractName?: string | null;
  salesName?: string | null;
  /** 工单快照缺失时，从关联合同行快照兜底展示的销售员电话。 */
  salesPhone?: string | null;
}
export interface DeliveryDetailSurveyOptions {
  surveyApproval?: SurveyApprovalResult | null;
}
export function detailDate(value?: string | Date | null): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}
/** Only web links are ever rendered as clickable document references. */
export function detailLink(value?: string | null): string | undefined {
  if (!value) return undefined;
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined; }
  catch { return undefined; }
}
export function detailRoute(value?: string | null): string | undefined {
  return value && /^\/delivery\/projects\/[A-Za-z0-9:-]+$/.test(value) ? value : undefined;
}
export function buildDeliveryReadonlyDetails(d: DeliveryFieldDocument, summary: DeliveryDetailSummary = {}, surveyOptions: DeliveryDetailSurveyOptions = {}): DeliveryReadonlyDetails {
  const v = d.values;
  const field = (key: string, label: string, value?: string | null): DeliveryDetailField =>
    ({ key, label, value: value?.trim() || '—' });
  const file = (key: string, label: string, name: string, url: string, empty = '—'): DeliveryDetailField => {
    const href = detailLink(url);
    return { key, label, value: name || (href ? '点击查看文档' : empty),
      ...(href ? { items: [{ text: name || '点击查看文档', url: href }] } : {}) };
  };
  const files = (key: string, label: string, list: { name: string; url: string }[], empty = '—'): DeliveryDetailField => {
    const items = list.flatMap((item) => {
      const href = detailLink(item.url);
      return href ? [{ text: item.name || '点击查看文档', url: href }] : [];
    });
    const names = list.map((item) => item.name).filter(Boolean);
    const value = names.length ? names.join('、') : items.length ? '点击查看文档' : empty;
    return { key, label, value, ...(items.length ? { items } : {}) };
  };
  const providers = d.providerStaffNames;
  return {
    version: 1,
    sections: [
      { key: 'summary', title: '工单摘要', fields: [
        field('ticketNo', '工单号', summary.ticketNo),
        field('ticketType', '工单类型', summary.ticketType
          ? (TICKET_TYPE_LABELS[summary.ticketType as TicketType] ?? summary.ticketType) : null),
        field('title', '工单标题', summary.title),
        field('createdAt', '创建时间', detailDate(summary.createdAt)),
        ...(summary.closedAt ? [field('closedAt', '闭环时间', detailDate(summary.closedAt))] : []),
        field('status', '工单状态', summary.displayStatus?.label ?? (summary.status ? getTicketStatusLabel(summary.status, 'delivery', summary.currentNode as DeliveryNode | null) : null)),
        field('currentNode', '当前节点', summary.currentNode ? DELIVERY_NODE_LABELS[summary.currentNode as DeliveryNode] : null),
      ] },
      { key: 'base', title: '基础信息', fields: [
        { ...field('projectName', '项目名称', d.projectId ? d.projectName : '尚未关联项目'),
          ...(d.projectId && detailRoute('/delivery/projects/' + d.projectId) ? {
            items: [{ text: d.projectName || '—', route: '/delivery/projects/' + d.projectId }],
          } : {}) },
        field('contractNo', '销售合同', d.contractNo),
        field('contractName', '合同名称', summary.contractName),
        field('salesName', '销售员', d.source.salesName || summary.salesName),
        field('salesPhone', '销售员联系方式', d.source.salesPhone || summary.salesPhone),
        field('serviceLevel', '服务等级', v.serviceLevel || d.source.serviceLevel),
        field('constructionRequirement', '施工要求', d.needConstruction === null ? null : d.needConstruction ? '需施工' : '无需施工'),
        field('debugRequirement', '调试要求', debugModeLabel(d.debugMode)),
        field('acceptanceRequirement', '验收要求', d.source.acceptanceRequirement ? ACCEPTANCE_REQUIREMENT_LABELS[d.source.acceptanceRequirement] : null),
        ...(surveyOptions.surveyApproval === undefined ? [] : [{
          key: 'relatedSurvey',
          label: '关联勘察单',
          value: relatedSurveyApprovalDetail(surveyOptions.surveyApproval),
          ...(relatedSurveyApprovalItems(surveyOptions.surveyApproval).length ? {
            items: relatedSurveyApprovalItems(surveyOptions.surveyApproval),
          } : {}),
        }]),
        field('plannedConstructionStart', '预期施工开始时间', detailDate(v.plannedConstructionStart)),
        field('plannedConstructionEnd', '预期施工结束时间', detailDate(v.plannedConstructionEnd)),
      ] },
      { key: 'providers', title: '服务商信息', fields: [
        field('constructionStaffName', '施工服务商', providers?.constructionStaffName),
        field('constructionTeamName', '施工队', providers?.constructionTeamName),
        field('constructionContactPhone', '施工服务商联系方式', providers?.constructionContactPhone),
        field('debugStaffName', '调试服务商', providers?.debugStaffName),
        ...(providers?.debugExternal ? [
          field('debugTeamName', '调试队', providers?.debugTeamName),
          field('debugContactPhone', '调试服务商联系方式', providers?.debugContactPhone),
        ] : []),
        field('assistDebugStaffName', '协助调试服务商', providers?.assistDebugStaffName),
      ] },
      { key: 'service', title: '服务信息', fields: [
        field('serviceAddress', '服务地址', v.serviceAddress),
        field('projectManagerName', '项目负责人', d.projectManagerName),
        field('operatorInfo', '运营/使用方', v.operatorInfo),
        field('parkingContact', '现场联系人', v.parkingContact),
        field('parkingContactPhone', '现场联系人联系方式', v.parkingContactPhone),
      ] },
      { key: 'documents', title: '资料与子系统', fields: [
        { key: 'subsystems', label: '关联子系统', value: d.subsystems.length ? '' : '—',
          items: d.subsystems.map(s => ({
            text: `${subsystemIdentity(s)}${s.softwareSystem || s.systemSoftware ? '\n' + [s.softwareSystem, s.systemSoftware].filter(Boolean).join(' · ') : ''}${s.name && s.name !== s.number ? '\n子系统名称：' + s.name : ''}${s.parkingSpaceCount ? '\n车位数：' + s.parkingSpaceCount : ''}${subsystemChannelVisible(s.softwareSystem || s.productType) && s.channelCount ? '\n通道数：' + s.channelCount : ''}\n正式ParkCode：${s.parkcode || '未取得'}${s.sourceParkcode ? '\n来源ParkCode（待核实）：' + s.sourceParkcode : ''}`,
            subsystem: {
              identity: subsystemIdentity(s),
              software: [s.softwareSystem, s.systemSoftware].filter(Boolean).join(' · ') || undefined,
              name: s.name && s.name !== s.number ? s.name : undefined,
              parkingSpaceCount: s.parkingSpaceCount ?? null,
              channelCount: subsystemChannelVisible(s.softwareSystem || s.productType) ? s.channelCount ?? null : null,
              parkcode: s.parkcode ?? null,
              sourceParkcode: s.sourceParkcode ?? null,
            },
          })) },
        file('constructionChecklist', '施工清单', '', v.constructionChecklistUrl),
        files('constructionBriefing', '施工交底资料', resolveConstructionBriefingFiles(v), d.needConstruction === false ? '无需施工' : '—'),
        files('debugBriefing', '调试交底资料', resolveDebugBriefingFiles(v), d.debugMode === 'none' ? '无需调试' : '—'),
      ] },
    ].map(section => ({ ...section, fields: section.fields.filter(item => isDeliveryFieldVisible(item.label, d)) }))
      .filter(section => section.fields.length > 0)
      .sort((left, right) => ['base', 'providers', 'summary', 'service', 'documents'].indexOf(left.key) -
      ['base', 'providers', 'summary', 'service', 'documents'].indexOf(right.key)),
    materialRows: d.materialRows.map(({ serviceMaterialCode, materialList, productType, specification, quantity }) => ({
      serviceMaterialCode, materialList, productType: productType ?? '',
      specification: specification ?? '', quantity: quantity ?? null,
    })),
  };
}
