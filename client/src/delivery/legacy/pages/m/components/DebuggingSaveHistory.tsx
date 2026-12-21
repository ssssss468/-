import { DEBUGGING_TASKS, DEBUGGING_VALUE_FIELDS, visitIdAt, type DebuggingDocument } from '@shared/delivery-source/debugging-execution';
import { debuggingSaveFields } from '@shared/delivery-source/debugging-save-fields';
import { SaveFields } from '../../ticket-detail/SaveFields';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import { formatDateTime } from '../../tickets/format';

export function DebuggingSaveHistory({ document: doc }: { document: DebuggingDocument }) {
  const saves = doc.saves ?? [];
  return (
    <section aria-label="调试暂存历史" className="min-w-0 space-y-3 border-t pt-4 text-sm">
      <h3 className="font-medium">调试暂存历史（{saves.length}）</h3>
      {!saves.length && <p className="text-muted-foreground">暂无调试暂存记录。</p>}
      {saves.map((save, index) => {
        const fields = save.fields ?? debuggingSaveFields(doc, save.draft);
        const values = new Map(fields.values.map(field => [field.key, field.label]));
        for (const [key, value] of Object.entries(save.draft.values)) {
          if (value.trim() && !values.has(key)) values.set(key, DEBUGGING_VALUE_FIELDS[key]?.label ?? '历史子系统调试说明');
        }
        const { constructionInspection, ...files } = save.draft.files;
        const visit = doc.state.visits.findIndex((_, ordinal) => visitIdAt(doc.state, ordinal) === save.visitId);
        const stage = save.visitId === 'preparation' ? '到访前准备' : visit >= 0 ? `第 ${visit + 1} 次到访` : '';
        return (
          <SaveFields key={save.id}
            title={[`第 ${index + 1} 次暂存`, formatDateTime(save.at), save.savedBy, stage].filter(Boolean).join(' · ')}
            appointmentAt={save.appointmentAt} values={save.draft.values}
            valueFields={Array.from(values, ([key, label]) => ({ key, label }))}
            files={files} fileFields={fields.files} inferred={!save.fields}
            fileLabel={key => key === 'acceptance' ? '验收附件' : '历史设备调试附件'}>
            {save.summary && <p className="whitespace-pre-wrap">本次完成情况：{save.summary}</p>}
            <p>当时已完成任务：{DEBUGGING_TASKS.filter(([task]) => save.done.includes(task)).map(([, name]) => name).join('、') || '无'}</p>
            {!!constructionInspection?.length && <section>施工检查清单（参考）
              {constructionInspection.map(file => <TicketAttachment key={file.filePath} {...file} />)}
            </section>}
          </SaveFields>
        );
      })}
    </section>
  );
}
