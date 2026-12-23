import type { ReactNode } from 'react';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { briefingFile } from './BriefingFile';

export interface DeliveryProviderFieldNames {
  constructionStaffName?: string | null;
  debugStaffName?: string | null;
  assistDebugStaffName?: string | null;
  constructionTeamName?: string | null;
  constructionContactPhone?: string | null;
  debugTeamName?: string | null;
  debugContactPhone?: string | null;
  debugExternal?: boolean;
}

function FieldRow({ label, value, action, stacked = false }: {
  label: string;
  value: ReactNode;
  action?: ReactNode;
  stacked?: boolean;
}) {
  if (stacked) {
    return (
      <div className="min-w-0 space-y-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="min-w-0 whitespace-pre-wrap break-words text-sm leading-6">{value}</div>
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
    );
  }
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="min-h-6 whitespace-pre-wrap break-words text-sm leading-6">{value}</div>
      </div>
      {action}
    </div>
  );
}

export default function DeliveryProviderFields({
  visible,
  names,
  constructionReason,
  constructionChecklistUrl,
  constructionBriefings,
  debugBriefings,
  showBriefings = false,
  stacked = false,
  constructionAction,
  debugAction,
  assistAction,
}: {
  visible: { construction: boolean; debugging: boolean };
  names?: DeliveryProviderFieldNames | null;
  constructionReason?: string;
  constructionChecklistUrl?: string | null;
  constructionBriefings: { name: string; url: string }[];
  debugBriefings: { name: string; url: string }[];
  showBriefings?: boolean;
  stacked?: boolean;
  constructionAction?: ReactNode;
  debugAction?: ReactNode;
  assistAction?: ReactNode;
}) {
  const providers = names ?? {};
  if (!visible.construction && !visible.debugging) return null;
  const checklistRaw = (constructionChecklistUrl ?? '').trim();
  const checklistUrl = /^https?:\/\//i.test(checklistRaw) ? checklistRaw : undefined;
  return (
    <div className={stacked ? 'grid min-w-0 grid-cols-1 gap-4' : 'grid gap-x-10 gap-y-6 sm:grid-cols-2'}>
      {visible.construction && <FieldRow stacked={stacked}
        label="施工服务商"
        value={providers.constructionStaffName || (constructionReason === '无需施工' ? '无需施工' : '未指定')}
        action={constructionAction}
      />}
      {visible.construction && showBriefings && <FieldRow stacked={stacked}
        label="施工清单"
        value={checklistUrl ? (
          <UniversalLink className="break-all text-primary hover:underline" to={checklistUrl} target="_blank" rel="noreferrer">
            点击查看文档
          </UniversalLink>
        ) : (checklistRaw || '—')}
      />}
      {visible.construction && showBriefings && <FieldRow stacked={stacked}
        label="施工交底资料"
        value={constructionBriefings.length
          ? constructionBriefings.map((file, index) => (
              <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
            ))
          : '—'}
      />}
      {visible.construction && <FieldRow stacked={stacked}
        label="施工队"
        value={providers.constructionTeamName || '—'}
      />}
      {visible.construction && <FieldRow stacked={stacked}
        label="施工服务商联系方式"
        value={providers.constructionContactPhone || '—'}
      />}
      {visible.debugging && <FieldRow stacked={stacked}
        label="调试服务商"
        value={providers.debugStaffName || '未指定'}
        action={debugAction}
      />}
      {visible.debugging && showBriefings && <FieldRow stacked={stacked}
        label="调试交底资料"
        value={debugBriefings.length
          ? debugBriefings.map((file, index) => (
              <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
            ))
          : '—'}
      />}
      {visible.debugging && providers.debugExternal && <FieldRow stacked={stacked}
        label="调试队"
        value={providers.debugTeamName || '—'}
      />}
      {visible.debugging && providers.debugExternal && <FieldRow stacked={stacked}
        label="调试服务商联系方式"
        value={providers.debugContactPhone || '—'}
      />}
      {visible.debugging && <FieldRow stacked={stacked}
        label="协助调试服务商"
        value={providers.assistDebugStaffName || '未指定'}
        action={assistAction}
      />}
    </div>
  );
}
