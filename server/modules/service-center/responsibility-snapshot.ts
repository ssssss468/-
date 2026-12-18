import { AsyncResource } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { gzip as gzipStream, gunzip as gunzipStream } from 'node:zlib';
import { promisify } from 'node:util';

const gzip = promisify(gzipStream);
const gunzip = promisify(gunzipStream);
import { sql, type SQL } from 'drizzle-orm';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import type { BaseRow } from './base-value';

type Rows = [BaseRow[], BaseRow[]];
export type SnapshotStatus = 'ready' | 'refreshing' | 'failed' | 'preparing';

function isRows(value: unknown): value is Rows {
  return Array.isArray(value) && (value.length === 2 || value.length === 3) && Array.isArray(value[0]) && Array.isArray(value[1]);
}

/** Shared last complete index. Only the short lease can expire, never the index. */
export class ResponsibilitySnapshot {
  private readonly worker = new AsyncResource('ResponsibilitySnapshot');
  private readonly key: string;
  private readonly leaseKey: string;
  private last?: { rows: Rows; version: string; age: number; hasDetails: boolean };
  private pending?: Promise<void>;

  constructor(private readonly db: PostgresJsDatabase, fields: [string[], string[]]) {
    // Reuse complete legacy snapshots during rollout and rollback.
    this.key = 'ledger:' + createHash('sha256').update(JSON.stringify(['responsibility-v1', ...fields])).digest('hex');
    this.leaseKey = this.key + ':refresh';
  }

  private execute(statement: SQL) {
    return this.worker.runInAsyncScope(async () => await this.db.execute(statement));
  }

  async read() {
    const rows = await this.execute(sql`select cache_key, _updated_at::text as version,
      extract(epoch from now()-_updated_at)::float8 as age,
      case when cache_key = ${this.leaseKey} or _updated_at::text <> ${this.last?.version ?? ''} then payload end as payload
      from service_read_cache where cache_key in (${this.key}, ${this.leaseKey})`);
    const stored = rows.find(row => row.cache_key === this.key);
    if (stored?.payload) {
      const value: unknown = JSON.parse((await gunzip(Buffer.from(String(stored.payload), 'base64'))).toString());
      if (!isRows(value)) throw new Error('Incomplete responsibility snapshot');
      if (!this.last || Date.parse(String(stored.version)) >= Date.parse(this.last.version))
        this.last = { rows: value, version: String(stored.version), age: Number(stored.age), hasDetails: Number(value.length) === 3 };
    } else if (stored && this.last?.version === stored.version) {
      this.last.age = Number(stored.age);
    }
    const lease = rows.find(row => row.cache_key === this.leaseKey);
    const failed = lease?.payload === 'failed';
    const running = Boolean(this.pending || (lease && !failed && Number(lease.age) < 300));
    return {
      snapshot: this.last,
      stale: !this.last || this.last.age >= 120,
      retry: !failed || Number(lease?.age) >= 60,
      status: (running ? 'refreshing' : failed ? 'failed' : this.last ? 'ready' : 'preparing') as SnapshotStatus,
    };
  }

  hasDetails(version: string) {
    return this.last?.hasDetails && new Date(this.last.version).toISOString() === version;
  }

  lastComplete() {
    return this.last;
  }

  enqueue(load: () => Promise<Rows>, manual: boolean, onFailure: () => void) {
    if (this.pending) return;
    this.pending = this.refresh(load, manual).catch(onFailure).finally(() => { this.pending = undefined; });
  }

  private async refresh(load: () => Promise<Rows>, manual: boolean) {
    const token = randomUUID();
    const lease = await this.execute(sql`insert into service_read_cache(cache_key,payload)
      values(${this.leaseKey},${token}) on conflict(cache_key) do update set payload=excluded.payload, _updated_at=now()
      where service_read_cache._updated_at < now() - interval '5 minutes'
        or (service_read_cache.payload = 'failed' and
          (${manual} or service_read_cache._updated_at < now() - interval '1 minute'))
      returning cache_key`);
    if (!lease.length) return;
    try {
      const rows = await load();
      const compressed = (await gzip(JSON.stringify([rows[0], rows[1], 1]), { level: 1 })).toString('base64');
      const updated = await this.execute(sql`with held as (
        delete from service_read_cache where cache_key=${this.leaseKey} and payload=${token} returning cache_key
      )
      insert into service_read_cache(cache_key,payload)
      select ${this.key}, ${compressed} from held
      on conflict(cache_key) do update set payload=excluded.payload, _updated_at=now()
      returning _updated_at::text as version`);
      if (updated[0]) this.last = { rows, version: String(updated[0].version), age: 0, hasDetails: true };
    } catch (error) {
      await this.execute(sql`update service_read_cache set payload='failed', _updated_at=now()
        where cache_key=${this.leaseKey} and payload=${token}`);
      throw error;
    }
  }
}
