export interface TicketAuditChange {
  field: string;
  before: string;
  after: string;
}

export interface TicketAuditContent {
  summary: string;
  changes: TicketAuditChange[];
}

export function buildTicketAudit(summary: string, changes: TicketAuditChange[]): string {
  return JSON.stringify({ summary, changes } satisfies TicketAuditContent);
}

export function readTicketAudit(content: string | null | undefined): TicketAuditContent | null {
  const raw = content?.trim();
  if (!raw || !raw.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as { summary?: unknown; changes?: unknown };
    if (typeof parsed.summary !== 'string') return null;
    const changes: TicketAuditChange[] = Array.isArray(parsed.changes)
      ? parsed.changes.flatMap((item: unknown) => {
          if (!item || typeof item !== 'object') return [];
          const row = item as Record<string, unknown>;
          if (typeof row.field !== 'string') return [];
          return [{
            field: row.field,
            before: row.before === null || row.before === undefined ? '' : String(row.before),
            after: row.after === null || row.after === undefined ? '' : String(row.after),
          }];
        })
      : [];
    return { summary: parsed.summary, changes };
  } catch {
    return null;
  }
}
