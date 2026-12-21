import { DEBUGGING_VALUE_FIELDS, type DebuggingDocument, type VisitSave } from '@shared/delivery-source/debugging-execution';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import { formatDateTime } from '../../tickets/format';

function valueLabel(key: string) {
  return DEBUGGING_VALUE_FIELDS[key]?.label ?? (key.startsWith('subsystem:') ? '子系统调试说明' : key);
}

function SaveSnapshot({ save, index }: { save: VisitSave; index: number }) {
  const values = Object.entries(save.draft.values).filter(([, value]) => value.trim());
  const files = Object.entries(save.draft.files).filter(([, entries]) => entries.length > 0);
  return (
    <details className="space-y-3 rounded-lg border p-3">
      <summary className="cursor-pointer">
        第 {index + 1} 次暂存 · {formatDateTime(save.at)}{save.savedBy ? ` · ${save.savedBy}` : ''}
      </summary>
      <p className="text-xs text-muted-foreground">本次暂存包含当时已填写内容和此前保留的附件。</p>
      <p className={save.appointmentAt ? '' : 'text-muted-foreground'}>
        预约上门时间：{save.appointmentAt ? formatDateTime(save.appointmentAt) : '未填写'}
      </p>
      {save.summary && <p className="whitespace-pre-wrap">本次完成情况：{save.summary}</p>}
      {values.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-medium">已填写字段</h4>
          {values.map(([key, value]) => (
            <p key={key} className="whitespace-pre-wrap break-words">{valueLabel(key)}：{value}</p>
          ))}
        </div>
      )}
      {files.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-medium">已保存附件</h4>
          {files.map(([key, entries]) => (
            <section key={key} className="space-y-2">
              <h5 className="font-medium">{key === 'debugInspection' ? '调试检查清单' : key === 'training' ? '客户签字培训记录' : key}</h5>
              <div className="flex flex-wrap gap-2">
                {entries.map((file, index) => (
                  <TicketAttachment key={`${file.filePath}-${index}`} name={file.name} url={file.url} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {!save.summary && values.length === 0 && files.length === 0 &&
        <p className="text-muted-foreground">本次暂存时尚未填写字段或附件。</p>}
    </details>
  );
}

export function DebuggingSaveHistory({ document: doc }: { document: DebuggingDocument }) {
  const saves = doc.saves ?? [];
  return (
    <section aria-label="调试暂存历史" className="min-w-0 space-y-3 border-t pt-4 text-sm">
      <h3 className="font-medium">调试暂存历史</h3>
      {saves.length === 0
        ? <p className="text-muted-foreground">暂无逐次暂存记录。已保存内容会在再次进入时继续显示。</p>
        : saves.map((save, index) => <SaveSnapshot key={save.id} save={save} index={index} />)}
    </section>
  );
}
