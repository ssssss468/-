import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

export type SyncKind = 'documents' | 'outbounds';
export interface SyncJob {
  job_key: string; fingerprint: string; payload: string; result: string; status: string; attempts: number;
}
@Injectable()
export class ResponsibilitySyncStore {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}
  /** Database-backed lease fences task commits across overlapping retries. */
  async lock(kind: SyncKind): Promise<string | null> {
    const token = randomUUID();
    const rows = await this.db.execute(sql`INSERT INTO responsibility_sync_state(job_key, kind, status, result, lease_until)
      VALUES (${`lock:${kind}`}, 'lock', 'locked', ${token}, now() + interval '2 hours')
      ON CONFLICT (job_key) DO UPDATE SET result = EXCLUDED.result, lease_until = EXCLUDED.lease_until, _updated_at = now()
      WHERE responsibility_sync_state.lease_until < now() RETURNING job_key`) as unknown as { job_key: string }[];
    return rows.length ? token : null;
  }
  async assertLock(kind: SyncKind, token: string): Promise<void> {
    const rows = await this.db.execute(sql`SELECT job_key FROM responsibility_sync_state
      WHERE job_key = ${`lock:${kind}`} AND result = ${token} AND lease_until > now()`) as unknown as unknown[];
    if (!rows.length) throw new Error('任务租约已过期，停止写入');
  }
  async unlock(kind: SyncKind, token: string): Promise<void> {
    await this.db.execute(sql`UPDATE responsibility_sync_state SET lease_until = now(), _updated_at = now()
      WHERE job_key = ${`lock:${kind}`} AND result = ${token}`);
  }
  async state(key: string): Promise<SyncJob | undefined> {
    const rows = await this.db.execute(sql`SELECT job_key, fingerprint, payload, result, status, attempts
      FROM responsibility_sync_state WHERE job_key = ${key} LIMIT 1`) as unknown as SyncJob[];
    return rows[0];
  }
  async checkpoint(kind: SyncKind, value: string): Promise<void> {
    await this.db.execute(sql`INSERT INTO responsibility_sync_state(job_key, kind, result, status)
      VALUES (${`cursor:${kind}`}, 'cursor', ${value}, 'done') ON CONFLICT (job_key)
      DO UPDATE SET result = EXCLUDED.result, _updated_at = now()`);
  }
  async cache(key: string, result: unknown): Promise<void> {
    await this.db.execute(sql`INSERT INTO responsibility_sync_state(job_key, kind, status, result)
      VALUES (${key}, 'cache', 'cached', ${JSON.stringify(result)}) ON CONFLICT (job_key) DO NOTHING`);
  }
  async status(): Promise<{ kind: string; status: string; count: number }[]> {
    return await this.db.execute(sql`SELECT kind, status, count(*)::int AS count FROM responsibility_sync_state
      WHERE kind IN ('documents','outbounds') GROUP BY kind, status ORDER BY kind, status`) as unknown as { kind: string; status: string; count: number }[];
  }
  async knownDocuments(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows = await this.db.execute(sql`SELECT job_key, fingerprint FROM responsibility_sync_state
      WHERE job_key IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids.map(id => 'documents:' + id))}::jsonb))`) as unknown as {job_key: string; fingerprint: string}[];
    return new Map(rows.map(row => [row.job_key.slice('documents:'.length), row.fingerprint]));
  }
  async enqueue(kind: SyncKind, id: string, fingerprint: string, payload: unknown): Promise<boolean> {
    const rows = await this.db.execute(sql`INSERT INTO responsibility_sync_state(job_key, kind, fingerprint, payload, status)
      VALUES (${`${kind}:${id}`}, ${kind}, ${fingerprint}, ${JSON.stringify(payload)}, 'pending')
      ON CONFLICT (job_key) DO UPDATE SET fingerprint = EXCLUDED.fingerprint, payload = EXCLUDED.payload,
        status = 'pending', result = '', attempts = 0, _updated_at = now()
      WHERE responsibility_sync_state.fingerprint <> EXCLUDED.fingerprint RETURNING job_key`) as unknown as unknown[];
    return rows.length > 0;
  }
  async jobs(kind: SyncKind, limit: number): Promise<SyncJob[]> {
    return await this.db.execute(sql`SELECT job_key, fingerprint, payload, result, status, attempts FROM responsibility_sync_state
      WHERE kind = ${kind} AND status IN ('pending', 'retry') AND attempts < 5
      ORDER BY _updated_at, job_key LIMIT ${limit}`) as unknown as SyncJob[];
  }
  async finish(job: SyncJob, status: string, result: unknown, countAttempt = false): Promise<void> {
    await this.db.execute(sql`UPDATE responsibility_sync_state SET status = ${status}, result = ${JSON.stringify(result)},
      attempts = attempts + ${countAttempt ? 1 : 0}, _updated_at = now()
      WHERE job_key = ${job.job_key} AND fingerprint = ${job.fingerprint}`);
  }
}
