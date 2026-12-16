import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { ACCEPTANCE_REQUIREMENT_LABELS, type DeliveryFieldDocument } from '@shared/delivery-source/delivery-fields';
import { debugModeLabel } from '@shared/delivery-source/debug-mode';
import { isDeliveryFieldVisible } from '@shared/delivery-source/requirement-visibility';
import { briefingFile } from './BriefingFile';
import { UserDisplay } from './legacy/components/business-ui/user-display';
import { formatDateTime } from './legacy/pages/tickets/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import SubsystemParkCodeList from './SubsystemParkCodeList';

function Field({ label, value }: { label: string; value: ReactNode }) {
  return <div className="min-w-0 space-y-1.5" data-detail-field={label}>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="min-h-6 whitespace-pre-wrap break-words text-sm leading-6">{value === '' || value === null || value === undefined ? '—' : value}</dd>
  </div>;
}

/** Only presentation: callers retain their own authorized read endpoint and edit controls. */
export default function DeliveryReadonlyFields({ document: d, afterBasicInfo }: {
  document: DeliveryFieldDocument;
  afterBasicInfo?: ReactNode;
}) {
  const v = d.values;
  const base: [string, ReactNode][] = [
    ['项目名称', d.projectId ? <Link className="text-primary hover:underline" to={'/delivery/projects/'+d.projectId}>{d.projectName || '—'}</Link> : d.projectName || '尚未关联项目'],
    ['销售合同', d.contractNo],
    ['服务等级', v.serviceLevel || d.source.serviceLevel],
    ['销售员', d.source.salesName || (d.source.salesUserId ? <UserDisplay value={[d.source.salesUserId]} size="small"/> : null)],
    ['施工要求', d.needConstruction === null ? null : d.needConstruction ? '需施工' : '无需施工'],
    ['调试要求', debugModeLabel(d.debugMode)],
    ['验收要求', d.source.acceptanceRequirement ? ACCEPTANCE_REQUIREMENT_LABELS[d.source.acceptanceRequirement] : null],
    ['关联子系统', <SubsystemParkCodeList items={d.subsystems}/>],
    ['预期施工开始时间', formatDateTime(v.plannedConstructionStart)],
    ['预期施工结束时间', formatDateTime(v.plannedConstructionEnd)],
    ['施工清单', v.constructionChecklistUrl ? <UniversalLink className="break-all text-primary hover:underline" to={v.constructionChecklistUrl} target="_blank" rel="noreferrer">点击查看文档</UniversalLink> : '待服务商确认页填写后自动回填'],
    ['施工交底资料', briefingFile(v.constructionProjectList, v.constructionProjectListUrl) || '待服务商确认页填写后自动回填'],
    ['调试交底资料', briefingFile(v.debugProjectList, v.debugProjectListUrl) || (d.debugMode === 'none' ? '无需调试' : '待服务商确认页填写后自动回填')],
  ];
  const service: [string, ReactNode][] = [
    ['服务地址', v.serviceAddress],
    ['经纬度', v.longitude !== null && v.latitude !== null ? `${v.longitude}，${v.latitude}` : null],
    ['项目负责人', d.projectManagerName],
    ['运营方/管理方', v.operatorInfo], ['现场联系人', v.parkingContact], ['现场联系人联系方式', v.parkingContactPhone],
  ];
  return <div className="grid gap-5" data-delivery-readonly-fields>
    <Card className="shadow-none">
      <CardHeader className="p-5"><CardTitle className="text-sm">基础信息</CardTitle></CardHeader>
      <CardContent className="space-y-6 p-5 pt-0">
        <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">{base.filter(([label]) => isDeliveryFieldVisible(label, d)).map(([label, value]) => <Field key={label} label={label} value={value}/>)}</dl>
        <section className="min-w-0 space-y-2"><h3 className="text-sm font-medium">物料清单</h3>
          {d.materialRows.length ? <div className="overflow-x-auto rounded-md border"><table className="w-full text-left text-sm">
            <thead className="bg-muted/40"><tr><th className="p-3 font-medium">服务物料编码</th><th className="p-3 font-medium">物料清单</th></tr></thead>
            <tbody>{d.materialRows.map((row, i) => <tr key={i} className="border-t"><td className="p-3">{row.serviceMaterialCode || '—'}</td><td className="whitespace-pre-wrap break-words p-3">{row.materialList}</td></tr>)}</tbody>
          </table></div> : <p className="text-sm text-muted-foreground">暂未同步物料明细</p>}
        </section>
      </CardContent>
    </Card>
    {afterBasicInfo}
    <Card className="shadow-none">
      <CardHeader className="p-5"><CardTitle className="text-sm">服务信息</CardTitle></CardHeader>
    <CardContent className="p-5 pt-0"><dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">{service.map(([label, value]) => <div key={label} className={`min-w-0${label === '服务地址' || label === '项目负责人' ? ' sm:col-span-2' : ''}`}><Field label={label} value={value}/></div>)}</dl></CardContent>
    </Card>
  </div>;
}
