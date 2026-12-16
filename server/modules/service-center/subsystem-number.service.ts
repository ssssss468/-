import { createHash } from 'node:crypto';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq, inArray, sql } from 'drizzle-orm';
import { sysParam } from '../delivery/legacy/database/schema';

export const SUBSYSTEM_SEQUENCE_KEY = 'subsystem-number-sequence:v1';
const prefix = 'subsystem-number-reservation:v1:';
export function subsystemReservationKey(value: string) {
  return prefix + createHash('sha256').update(value).digest('hex');
}
export function subsystemNumber(sequence: number, now = new Date()) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new ConflictException('子系统编号流水异常');
  const month = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit',
  }).format(now).replace('-', '');
  return 'SYS-' + month + '-' + String(sequence).padStart(6, '0');
}

/** The same reservation key always returns the same durable number, across processes and restarts. */
@Injectable()
export class SubsystemNumberService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  async reserve(reservationKey: string, actorId: string): Promise<string> {
    return (await this.reserveMany([reservationKey], actorId))[reservationKey];
  }

  async reserveMany(reservationKeys: string[], actorId: string): Promise<Record<string, string>> {
    if (!actorId || !reservationKeys.length || reservationKeys.length > 100 || reservationKeys.some(key => !key))
      throw new ConflictException('缺少子系统编号分配上下文');
    const unique = [...new Set(reservationKeys)];
    const keys = unique.map(subsystemReservationKey);
    return this.db.transaction(async transaction => {
      await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${SUBSYSTEM_SEQUENCE_KEY}))::text AS locked`);
      const existing = await transaction.select().from(sysParam).where(inArray(sysParam.paramKey, keys));
      const stored = new Map(existing.map(row => [row.paramKey, row]));
      const [counter] = await transaction.select().from(sysParam).where(eq(sysParam.paramKey, SUBSYSTEM_SEQUENCE_KEY)).limit(1);
      const last = counter ? Number(counter.paramValue) : 0;
      if (!Number.isSafeInteger(last) || last < 0) throw new ConflictException('子系统编号流水损坏，请核对');
      let next = last;
      const now = new Date(), result: Record<string, string> = {};
      const additions: typeof sysParam.$inferInsert[] = [];
      for (const reservationKey of unique) {
        const key = subsystemReservationKey(reservationKey), saved = stored.get(key);
        if (saved) {
          const value = JSON.parse(saved.paramValue) as { number: string };
          if (!/^SYS-\d{6}-\d{6,}$/.test(value.number)) throw new ConflictException('已分配子系统编号损坏，请核对');
          result[reservationKey] = value.number;
        } else {
          const number = subsystemNumber(++next, now);
          additions.push({
            paramKey: key, paramValue: JSON.stringify({ number, reservationKey, allocatedAt: now.toISOString() }),
            createdBy: actorId,
          });
          result[reservationKey] = number;
        }
      }
      if (additions.length) {
        await transaction.insert(sysParam).values({
          paramKey: SUBSYSTEM_SEQUENCE_KEY, paramValue: String(next), createdBy: actorId,
        }).onConflictDoUpdate({ target: sysParam.paramKey, set: { paramValue: String(next), updatedBy: actorId, updatedAt: now } });
        await transaction.insert(sysParam).values(additions);
      }
      return result;
    });
  }
}
