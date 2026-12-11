import type { ProviderAssignmentDetails as Details } from '@shared/provider-assignment';
import { ACCEPTANCE_REQUIREMENT_LABELS } from '@shared/delivery-source/delivery-fields';
import { UserDisplay } from './legacy/components/business-ui/user-display';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { SurveyApprovalLinks } from './SurveyApprovalField';

export default function ProviderAssignmentDetails({ data }: { data: Details }) {
  const d = data.document, v = d.values;
  const person = (id: string) => data.people.find(p => p.id === id)?.name;
  const rows = [
    ['工单号', data.ticketNo], ['工单标题', data.title], ['创建时间', new Date(data.createdAt).toLocaleString()],
    ['销售合同', [d.contractNo, data.contractName].filter(Boolean).join(' · ')],
    ['项目名称', d.projectName], ['关联订单', d.erpOrderNo],
    ['服务等级', v.serviceLevel || d.source.serviceLevel],
    ['销售员', data.salesName || (d.source.salesUserId ? <UserDisplay value={d.source.salesUserId}/> : null)],
    ['施工要求', d.needConstruction ? '需施工' : '无需施工'],
    ['调试要求', ({ none: '无需调试', remote: '线上调试', onsite: '线下调试' } as Record<string,string>)[d.debugMode ?? '']],
    ['验收要求', d.source.acceptanceRequirement ? ACCEPTANCE_REQUIREMENT_LABELS[d.source.acceptanceRequirement] : null],
    ['勘察工单审批流', <SurveyApprovalLinks result={data.surveyApprovals}/>], ['省', v.province], ['市', v.city], ['区', v.district], ['镇／街道', v.town],
    ['经纬度', v.longitude !== null && v.latitude !== null ? `${v.longitude}, ${v.latitude}` : null],
    ['详细地址', v.serviceAddress], ['车场联系人', v.parkingContact], ['车场联系人联系方式', v.parkingContactPhone],
    ['运营方／使用方', v.operatorInfo], ['运营方／使用方联系方式', v.operatorPhone],
    ['项目负责人', d.projectManagerName], ['预期施工开始时间', v.plannedConstructionStart],
    ['预期施工结束时间', v.plannedConstructionEnd], ['施工服务商', person(v.constructionStaffId)], ['调试服务商', person(v.debugStaffId)],
    ['施工清单', v.constructionChecklistUrl ? <UniversalLink className="break-all text-primary" to={v.constructionChecklistUrl} target="_blank" rel="noreferrer">点击查看文档</UniversalLink> : null],
  ];
  return <div className="space-y-6">
    <dl className="grid gap-5 sm:grid-cols-2">{rows.map(([label, value]) => <div key={String(label)} className="min-w-0 space-y-1">
      <dt className="text-sm text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm">{value || '—'}</dd>
    </div>)}</dl>
    <section className="space-y-2"><h3 className="font-medium">勘察清单</h3>
      {d.surveyAttachments.length ? d.surveyAttachments.map((f,i)=><UniversalLink className="block break-all text-primary" key={i} to={f.url} target="_blank" rel="noreferrer">{f.name}</UniversalLink>) : <p className="text-sm text-muted-foreground">暂无附件</p>}
    </section>
    <section className="space-y-2"><h3 className="font-medium">物料清单</h3>
      {d.materialRows.length ? <table className="w-full text-left text-sm"><thead><tr><th className="p-2">序号</th><th className="p-2">物料清单</th></tr></thead><tbody>{d.materialRows.map((r,i)=><tr key={i} className="border-t"><td className="p-2">{i+1}</td><td className="whitespace-pre-wrap break-words p-2">{r.materialList}</td></tr>)}</tbody></table> : <p className="text-sm text-muted-foreground">暂无物料</p>}
    </section>
    <section className="space-y-2"><h3 className="font-medium">关联子系统</h3><p className="text-sm">{d.subsystems.map(s=>s.name).join('、') || '未关联'}</p></section>
    <section className="space-y-2"><h3 className="font-medium">验收附件</h3>{v.acceptanceFiles.length ? v.acceptanceFiles.map((f,i)=><UniversalLink key={i} className="block text-primary" to={f.url} target="_blank" rel="noreferrer">{f.name}</UniversalLink>) : <p className="text-sm text-muted-foreground">暂无附件</p>}</section>
  </div>;
}
