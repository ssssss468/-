import type { ReactNode } from 'react';
import { formatDateTime } from '../tickets/format';
import { TicketAttachment } from './TicketAttachment';

type Field = { key: string; label: string };
type Attachment = { name: string; url: string; filePath: string };

export function SaveFields({ title, appointmentAt, values = {}, valueFields = [], files, fileFields, fileLabel, inferred, children }: {
  title: string;
  appointmentAt: string | null;
  values?: Record<string, string>;
  valueFields?: Field[];
  files: Record<string, Attachment[]>;
  fileFields: Field[];
  fileLabel: (key: string) => string;
  inferred: boolean;
  children?: ReactNode;
}) {
  const filled: { label: string; content: ReactNode }[] = [];
  const empty: string[] = [];
  const add = (label: string, content?: ReactNode) => {
    if (content) filled.push({ label, content });
    else empty.push(label);
  };
  add('预约上门时间', appointmentAt && formatDateTime(appointmentAt));
  for (const { key, label } of valueFields) add(label, values[key]?.trim());
  const labels = new Map(fileFields.map(field => [field.key, field.label]));
  for (const [key, entries] of Object.entries(files)) {
    if (entries.length && !labels.has(key)) labels.set(key, fileLabel(key));
  }
  for (const [key, label] of labels) {
    const entries = files[key];
    if (!entries?.length) empty.push(label);
    else add(`${label}（${entries.length} 份）`, <div className="compact-ticket-attachment-list">
      {entries.map((file, index) => <TicketAttachment key={`${file.filePath}-${index}`} name={file.name} url={file.url} />)}
    </div>);
  }
  return (
    <details className="min-w-0 space-y-3 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">
      <summary className="cursor-pointer">
        {title}
        <span className="mt-1 block text-xs text-muted-foreground">已填写 {filled.length} 项 · 未填写 {empty.length} 项</span>
      </summary>
      {inferred && <p className="text-xs text-muted-foreground">旧记录未保存字段清单，未填写项按现有表单推算。</p>}
      <section className="space-y-2">
        <h4 className="font-medium text-emerald-700">已填写（{filled.length}）</h4>
        {filled.length === 0 && <p className="text-muted-foreground">无</p>}
        {filled.map(({ label, content }, index) => <div key={index} className="space-y-1">
          <div className="text-muted-foreground">{label}</div>
          <div className="whitespace-pre-wrap">{content}</div>
        </div>)}
      </section>
      <section className="space-y-2 border-t pt-3">
        <h4 className="font-medium text-amber-700">未填写（{empty.length}）</h4>
        {empty.length ? <ul className="list-disc space-y-1 pl-5">
          {empty.map((label, index) => <li key={index}>{label}</li>)}
        </ul> : <p className="text-muted-foreground">无</p>}
      </section>
      {children}
    </details>
  );
}
