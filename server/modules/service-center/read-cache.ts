import { Logger } from '@nestjs/common';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { clearInMemoryCaches } from '../../common/ttl-cache';

const compress = promisify(gzip);
const expand = promisify(gunzip);

// Only for non-authoritative display data. Never wrap permissions or dispatch checks.
export class ReadCache {
  private readonly logger = new Logger(ReadCache.name);
  private running = new Map<string, Promise<unknown>>();
  private lastCleanup = 0;
  constructor(private readonly db?: PostgresJsDatabase) {}

  async invalidateArchives() {
    this.running.clear();
    clearInMemoryCaches();
    try {
      await this.db?.execute(sql`delete from service_read_cache where cache_key like 'archive:%'`);
    } catch { this.logger.warn('Archive cache invalidation failed'); }
  }

  async read<T>(key: unknown[], ttl: number, load: () => Promise<T>, refresh = false, grace = 0): Promise<T> {
    if (!this.db) return load();
    const id = (key[0] === 'responsibility-v1' ? 'ledger:' : 'archive:') + createHash('sha256').update(JSON.stringify(key)).digest('hex');
    const db = this.db;
    const fill = (): Promise<T> => {
      const pending = this.running.get(id);
      if (pending) return pending as Promise<T>;
      const promise = (async () => {
        const value = await load();
        try {
          const data = (await compress(JSON.stringify(value), { level: 1 })).toString('base64');
          await db.execute(sql`insert into service_read_cache(cache_key,payload) values(${id},${data})
            on conflict(cache_key) do update set payload=excluded.payload, _updated_at=now()`);
          if (Date.now() - this.lastCleanup > 3600000) {
            this.lastCleanup = Date.now();
            await db.execute(sql`delete from service_read_cache where cache_key not like 'ledger:%' and _updated_at < now() - interval '1 day'`);
          }
        } catch { this.logger.warn('Archive read cache write unavailable'); }
        return value;
      })().finally(() => this.running.delete(id));
      this.running.set(id, promise);
      return promise;
    };
    if (!refresh) {
      try {
        const [row] = await db.execute(sql`select payload, extract(epoch from now()-_updated_at) as age
          from service_read_cache where cache_key=${id} and extract(epoch from now()-_updated_at) < ${ttl + grace}`);
        if (row) {
          const data = JSON.parse((await expand(Buffer.from(String(row.payload), 'base64'))).toString()) as T;
          if (Number(row.age) >= ttl) void fill().catch(() => this.logger.warn('Archive refresh failed'));
          return data;
        }
      } catch { this.logger.warn('Archive read cache unavailable'); }
    }
    return fill();
  }
}
