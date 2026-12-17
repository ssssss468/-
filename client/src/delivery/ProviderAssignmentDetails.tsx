import DeliveryReadonlyFields from './DeliveryReadonlyFields';
import type { ProviderAssignmentDetails as Details } from '@shared/provider-assignment';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

export default function ProviderAssignmentDetails({ data }: { data: Details }) {
  const d = data.document, v = d.values;
  const visible = deliveryRequirementVisibility({ ...d, acceptanceRequirement: d.source.acceptanceRequirement });
  return <div className="space-y-6">
    <DeliveryReadonlyFields document={d} allowProjectNavigation/>

    {visible.acceptance && <section className="space-y-2"><h3 className="font-medium">验收附件</h3>{v.acceptanceFiles.length ? v.acceptanceFiles.map((f,i)=><UniversalLink key={i} className="block text-primary" to={f.url} target="_blank" rel="noreferrer">{f.name}</UniversalLink>) : <p className="text-sm text-muted-foreground">暂无附件</p>}</section>}
  </div>;
}
