import DeliveryReadonlyFields from './DeliveryReadonlyFields';
import DeliveryProviderFields from './DeliveryProviderFields';
import type { ProviderAssignmentDetails as Details } from '@shared/provider-assignment';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { resolveConstructionBriefingFiles, resolveDebugBriefingFiles } from '@shared/delivery-source/delivery-fields';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const PROVIDER_DETAIL_KEYS = [
  'constructionStaffName',
  'constructionTeamName',
  'constructionContactPhone',
  'debugStaffName',
  'debugTeamName',
  'debugContactPhone',
  'assistDebugStaffName',
  'constructionChecklist',
  'constructionBriefing',
  'debugBriefing',
];

export default function ProviderAssignmentDetails({ data }: { data: Details }) {
  const d = data.document, v = d.values;
  const visible = deliveryRequirementVisibility({ ...d, acceptanceRequirement: d.source.acceptanceRequirement });
  const providerSection = (visible.construction || visible.debugging) ? (
    <section aria-label="服务商信息" className="min-w-0 space-y-3 rounded-xl border bg-background p-4 sm:p-5">
      <h3 className="text-sm font-semibold">服务商信息</h3>
      <DeliveryProviderFields
        visible={visible}
        names={d.providerStaffNames}
        constructionChecklistUrl={v.constructionChecklistUrl}
        constructionBriefings={resolveConstructionBriefingFiles(v)}
        debugBriefings={resolveDebugBriefingFiles(v)}
        showBriefings
        stacked
      />
    </section>
  ) : null;
  return <div className="space-y-6">
    <DeliveryReadonlyFields document={d} allowProjectNavigation hideKeys={PROVIDER_DETAIL_KEYS} afterBasicInfo={providerSection}/>

    {visible.acceptance && <section className="space-y-2"><h3 className="font-medium">验收附件</h3>{v.acceptanceFiles.length ? v.acceptanceFiles.map((f,i)=><UniversalLink key={i} className="block text-primary" to={f.url} target="_blank" rel="noreferrer">{f.name}</UniversalLink>) : <p className="text-sm text-muted-foreground">暂无附件</p>}</section>}
  </div>;
}
