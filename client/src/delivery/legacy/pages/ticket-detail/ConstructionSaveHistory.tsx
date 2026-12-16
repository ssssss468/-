import {
  CONSTRUCTION_BASE_REQUIREMENTS,
  type ConstructionDocument,
  type ConstructionDraft,
} from '@shared/delivery-source/api.interface';
import { TicketAttachment } from './TicketAttachment';
import { formatDateTime } from '../tickets/format';

function hasLegacyContent(draft: ConstructionDraft) {
  return draft.hiddenRecords.length > 0 || Boolean(draft.progressPct || draft.progressNote || draft.abnormalReason);
}

/** Historical fields remain readable; the current checklist form never edits them. */
function LegacyDraftContent({ draft }: { draft: ConstructionDraft }) {
  return (
    <div className="space-y-2 text-sm">
      {draft.progressPct && <p>历史完成比例：{draft.progressPct}%</p>}
      {draft.progressNote && <p className="whitespace-pre-wrap">历史进度说明：{draft.progressNote}</p>}
      {draft.abnormalReason && <p>历史异常归属：{draft.abnormalReason}</p>}
      {draft.hiddenRecords.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-medium">历史隐蔽工程随工记录（只读）</h4>
          {draft.hiddenRecords.map((record, index) => (
            <dl key={index} className="grid grid-cols-2 gap-3 border-t pt-2 sm:grid-cols-4">
              {([['part', '部位'], ['item', '隐检项目'], ['spec', '规格'], ['quantity', '数量']] as const).map(([key, label]) => (
                <div key={key}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="whitespace-pre-wrap break-words">{record[key] || '—'}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      )}
    </div>
  );
}

/** Read-only projection shared by worker, reviewer and legacy PC views. */
export function ConstructionSaveHistory({ document: doc }: { document: ConstructionDocument }) {
  const saves = doc.state.draftSaves ?? [];
  const latest = saves.at(-1);
  const categoryLabel = (category: string) =>
    doc.requirements.find(rule => rule.key === category)?.label
    ?? CONSTRUCTION_BASE_REQUIREMENTS.find(rule => rule.key === category)?.label
    ?? doc.budgetItems?.find(item => item.key === category)?.name
    ?? doc.state.submittedBudget?.find(item => item.key === category)?.name
    ?? doc.state.submissions?.flatMap(submission => submission.budget).find(item => item.key === category)?.name
    ?? '历史施工资料';
  return (
    <section aria-label="施工暂存历史" className="min-w-0 space-y-3 border-t pt-4 text-sm">
      <h3 className="font-medium">施工暂存历史</h3>
      <p className="text-muted-foreground">暂存后可次日继续填写。暂存仅保存已填写资料，不代表节点完成；资料齐全后仍需正式提交施工资料。</p>
      <p>最后保存时间：{latest?.savedAt ? formatDateTime(latest.savedAt) : '尚无暂存时间记录'}</p>
      {saves.length === 0 && <p className="text-muted-foreground">暂无逐次暂存记录。之前保存的资料可在当前资料区和执行记录中查看。</p>}
      {saves.map((save, index) => {
        const groups = Object.entries(save.draft.files).filter(([, files]) => files.length > 0);
        return (
          <details key={`${save.revision}-${index}`} className="space-y-3 rounded-lg border p-3">
            <summary className="cursor-pointer">
              第 {index + 1} 次暂存 · {save.savedAt ? formatDateTime(save.savedAt) : '保存时间未记录'}
            </summary>
            <p className="text-xs text-muted-foreground">本次保存的资料，包含此前保留的附件。</p>
            {groups.map(([category, files]) => (
              <section key={category} className="space-y-2">
                <h4 className="font-medium">{categoryLabel(category)}</h4>
                <div className="flex flex-wrap gap-3">
                  {files.map((file, fileIndex) => (
                    <TicketAttachment key={`${file.filePath}-${fileIndex}`} url={file.url} name={file.name} />
                  ))}
                </div>
              </section>
            ))}
            {hasLegacyContent(save.draft) && <LegacyDraftContent draft={save.draft} />}
            {!groups.length && !hasLegacyContent(save.draft) && <p className="text-muted-foreground">本次保存时尚未填写施工资料。</p>}
          </details>
        );
      })}
      {hasLegacyContent(doc.state.draft) && (
        <details className="space-y-3 rounded-lg border p-3">
          <summary className="cursor-pointer">当前已保存草稿中的旧字段（只读）</summary>
          <LegacyDraftContent draft={doc.state.draft} />
        </details>
      )}
      {(doc.state.progress?.length ?? 0) > 0 && (
        <details className="space-y-2 rounded-lg border p-3">
          <summary className="cursor-pointer">旧进度更新记录（只读）</summary>
          {doc.state.progress.map((entry, index) => (
            <div key={index} className="space-y-1 border-t py-2">
              <p>{formatDateTime(entry.time)} · {entry.pct}%</p>
              <p className="whitespace-pre-wrap">{entry.note}</p>
              {entry.reason && <p>{entry.reason}</p>}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
