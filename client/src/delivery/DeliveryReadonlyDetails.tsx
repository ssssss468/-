import type { DeliveryDetailSubsystem, DeliveryReadonlyDetails as Details } from '@shared/delivery-source/readonly-details';
import { detailLink, detailRoute } from '@shared/delivery-source/readonly-details';
import { isDeliveryFieldVisible } from '@shared/delivery-source/requirement-visibility';
import { Link } from 'react-router-dom';
import { Fragment, type ReactNode } from 'react';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

function SubsystemReadonlyCard({ subsystem }: { subsystem: DeliveryDetailSubsystem }) {
  const items: { label: string; value: string; mono?: boolean; muted?: boolean }[] = [];
  if (subsystem.name) items.push({ label: '子系统名称', value: subsystem.name });
  if (subsystem.parkingSpaceCount != null) items.push({ label: '车位数', value: String(subsystem.parkingSpaceCount) });
  if (subsystem.channelCount != null) items.push({ label: '通道数', value: String(subsystem.channelCount) });
  items.push({ label: '正式ParkCode', value: subsystem.parkcode || '未取得', mono: true, muted: !subsystem.parkcode });
  if (subsystem.sourceParkcode) items.push({ label: '来源ParkCode（待核实）', value: subsystem.sourceParkcode, mono: true, muted: true });
  return <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
    <div className="flex flex-wrap items-center gap-2">
      <span className="break-all text-sm font-medium text-foreground">{subsystem.identity}</span>
      {subsystem.software ? <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">{subsystem.software}</span> : null}
    </div>
    <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
      {items.map(item => <div key={item.label} className="flex min-w-0 items-baseline gap-2 text-xs leading-5">
        <dt className="shrink-0 text-muted-foreground">{item.label}</dt>
        <dd className={`min-w-0 break-all${item.mono ? ' font-mono' : ''}${item.muted ? ' text-muted-foreground' : ''}`}>{item.value}</dd>
      </div>)}
    </dl>
  </div>;
}

/** Rendering only. Each caller must keep its own authorized read endpoint. */
export default function DeliveryReadonlyDetails({ details, hideKeys = [], hideEmptyKeys = [], afterBasicInfo, allowProjectNavigation = false, projectAction, documentsAction, hideMaterials = false }: {
  details: Details; hideKeys?: string[]; hideEmptyKeys?: string[]; afterBasicInfo?: ReactNode; allowProjectNavigation?: boolean; projectAction?: ReactNode; documentsAction?: ReactNode; hideMaterials?: boolean;
}) {
  const values = new Map(details.sections.flatMap(section => section.fields.map(field => [field.key, field.value] as const)));
  const requirements = {
    constructionRequirement: values.get('constructionRequirement'),
    debugRequirement: values.get('debugRequirement'),
    acceptanceRequirement: values.get('acceptanceRequirement'),
  };
  return <div className="grid min-w-0 gap-5" data-delivery-readonly-fields>
    {details.sections.map(section => {
      const fields = section.fields.filter(field => !hideKeys.includes(field.key) && isDeliveryFieldVisible(field.label, requirements) &&
        !(hideEmptyKeys.includes(field.key) && (!field.value || field.value === '—' ||
          (['constructionBriefing', 'debugBriefing'].includes(field.key) && /^无需/.test(field.value))) && !field.items?.length));
      if (!fields.length) return null;
      return <Fragment key={section.key}><section className="min-w-0 space-y-4 rounded-xl border bg-background p-4 sm:p-5" data-detail-section={section.key}>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-sm font-semibold">{section.title}</h3>
          {section.key === 'documents' ? documentsAction : null}
        </div>
        <dl className="grid min-w-0 gap-x-10 gap-y-5 sm:grid-cols-2">
          {fields.map(field => <div key={field.key} data-detail-field={field.label}
            className={`min-w-0 space-y-1.5${['serviceAddress', 'projectManagerName', 'subsystems'].includes(field.key) ? ' sm:col-span-2' : ''}`}>
            <dt className="text-xs text-muted-foreground">{field.label}</dt>
            <dd className="min-h-6 whitespace-pre-wrap break-words text-sm leading-6 [overflow-wrap:anywhere]">
              {field.items?.length ? field.items.map((item, i) => item.subsystem ? <div key={i} className="pb-1">
                <SubsystemReadonlyCard subsystem={item.subsystem} />
              </div> : allowProjectNavigation && detailRoute(item.route)
                ? <Link key={i} className="block text-primary hover:underline" to={detailRoute(item.route)!}>{item.text}</Link>
                : detailLink(item.url)
                ? <UniversalLink key={i} className="block text-primary hover:underline" to={detailLink(item.url)!} target="_blank" rel="noreferrer">{item.text}</UniversalLink>
                : <span key={i} className="block">{item.text}</span>) : field.value || '—'}
              {field.key === 'projectName' && projectAction ? <span className="ml-2 inline-flex align-middle">{projectAction}</span> : null}
            </dd>
          </div>)}
        </dl>
      </section>{section.key === 'base' && afterBasicInfo}</Fragment>;
    })}
    {!hideMaterials && <section className="min-w-0 space-y-3 rounded-xl border bg-background p-4 sm:p-5" data-detail-section="materials">
      <h3 className="text-sm font-semibold">物料清单</h3>
      {details.materialRows.length ? <div className="overflow-x-auto"><table className="w-full table-fixed text-left text-sm">
        <thead><tr><th className="w-24 p-2 font-medium">产品类型</th><th className="w-40 p-2 font-medium">物料编码</th><th className="p-2 font-medium">物料名称</th><th className="w-32 p-2 font-medium">规格型号</th><th className="w-20 p-2 font-medium">销售数量</th></tr></thead>
        <tbody>{details.materialRows.map((row, i) => <tr key={i} className="border-t">
          <td className="whitespace-pre-wrap break-words p-2 [overflow-wrap:anywhere]">{row.productType || '—'}</td>
          <td className="whitespace-pre-wrap break-words p-2 [overflow-wrap:anywhere]">{row.serviceMaterialCode || '—'}</td>
          <td className="whitespace-pre-wrap break-words p-2 [overflow-wrap:anywhere]">{row.materialList || '—'}</td>
          <td className="whitespace-pre-wrap break-words p-2 [overflow-wrap:anywhere]">{row.specification || '—'}</td>
          <td className="whitespace-pre-wrap break-words p-2 [overflow-wrap:anywhere]">{row.quantity === null || row.quantity === undefined ? '—' : row.quantity}</td>
        </tr>)}</tbody>
      </table></div> : <p className="text-sm text-muted-foreground">—</p>}
    </section>}
  </div>;
}
