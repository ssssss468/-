import DeliveryReadonlyFields from './DeliveryReadonlyFields';
import type { ProviderAssignmentDetails as Details } from '@shared/provider-assignment';
import { formatDateTime } from './legacy/pages/tickets/format';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { deliveryRequirementVisibility, isDeliveryFieldVisible } from '@shared/delivery-source/requirement-visibility';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ProviderAssignmentDetails({ data }: { data: Details }) {
  const d = data.document, v = d.values;
  const document = { ...d, contractName: d.contractName === undefined ? data.contractName : d.contractName };
  const requirements = { ...d, acceptanceRequirement: d.source.acceptanceRequirement };
  const visible = deliveryRequirementVisibility(requirements);
  const person = (id: string) => data.people.find(p => p.id === id)?.name;
  const rows = [
    ['工单号', data.ticketNo], ['工单标题', data.title], ['创建时间', formatDateTime(data.createdAt)],
  ];
  const providers = [
    ['施工服务商', person(v.constructionStaffId)], ['调试服务商', person(v.debugStaffId)],
    ['协助调试服务商', person(v.assistDebugStaffId)],
  ];
  return <div className="space-y-6">
    <DeliveryReadonlyFields document={document} allowProjectNavigation afterBasicInfo={
      <>
        {(visible.construction || visible.debugging) && <Card className="shadow-none">
          <CardHeader className="p-5"><CardTitle className="text-sm">服务商信息</CardTitle></CardHeader>
          <CardContent className="p-5 pt-0">
            <dl className="grid gap-5 sm:grid-cols-2">{providers.filter(([label]) => isDeliveryFieldVisible(String(label), requirements)).map(([label, value]) => <div key={String(label)} className="min-w-0 space-y-1">
              <dt className="text-sm text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm">{value || '—'}</dd>
            </div>)}</dl>
          </CardContent>
        </Card>}
        <dl className="grid gap-5 sm:grid-cols-2">{rows.map(([label, value]) => <div key={String(label)} className="min-w-0 space-y-1">
          <dt className="text-sm text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap break-words text-sm">{value || '—'}</dd>
        </div>)}</dl>
      </>
    }/>
    {visible.acceptance && <section className="space-y-2"><h3 className="font-medium">验收附件</h3>{v.acceptanceFiles.length ? v.acceptanceFiles.map((f,i)=><UniversalLink key={i} className="block text-primary" to={f.url} target="_blank" rel="noreferrer">{f.name}</UniversalLink>) : <p className="text-sm text-muted-foreground">暂无附件</p>}</section>}
  </div>;
}
