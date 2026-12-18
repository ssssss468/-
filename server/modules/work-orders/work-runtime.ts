import { AsyncResource } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql, type SQL } from 'drizzle-orm';
import { activeTask, pilotProject, type WorkOrder } from './work-order.model';
import { workStatuses, type WorkStatus } from '../../../shared/work-orders';

// The order, tasks, history and pending deliveries are a single atomic aggregate.
// The cutover marker is installed in the same transaction as the checked import.
export class WorkRuntime {
  private revisions = new WeakMap<WorkOrder, number>();
  // Created once by the singleton WorkStore at application startup, like the
  // reconciliation worker. Keep the service-only outbox and aggregate in the
  // same database context for employee, customer and background operations.
  // Only the fixed queries below run here. HTTP handlers and business
  // authorization always run in the calling request's own context.
  private readonly worker = new AsyncResource('WorkRuntimeRepository');
  constructor(private readonly db: PostgresJsDatabase) {}

  private execute(statement: SQL) {
    // Drizzle returns a lazy thenable. Await it within the repository scope.
    return this.worker.runInAsyncScope(async () => await this.db.execute(statement));
  }

  private async select(where: SQL, limit = Infinity, offset = 0) {
    const project = pilotProject();
    const rows = await this.execute(sql`select payload::text as body, revision
      from service_work_runtime where cache_key <> '@active' and (${where})
      ${project ? sql`and payload->>'projectId' = ${project}` : sql``}
      order by payload->>'updatedAt' desc, cache_key
      ${Number.isFinite(limit) ? sql`limit ${limit}` : sql``} offset ${offset}`);
    return rows.map(row => {
      const ticket = JSON.parse(String(row.body)) as WorkOrder;
      this.revisions.set(ticket, Number(row.revision));
      return ticket;
    });
  }

  async enabled() {
    return (await this.execute(sql`select 1 from service_work_runtime where cache_key='@active'`)).length > 0;
  }

  list(field: string, value: string, limit: number) {
    const conditions: Record<string, SQL> = {
      当前负责人ID: sql`owner_id = ${value}`, 客户ID: sql`payload->>'customerId' = ${value}`,
      工单ID: sql`cache_key = ${value}`, 提单请求ID: sql`payload->>'requestId' = ${value}`,
      内部状态: sql`state = ${value}`, 同步状态: sql`pending = ${value === '待同步'}`,
    };
    return this.select(conditions[field], limit);
  }

  handled(id: string) {
    return this.select(sql`exists(select 1 from jsonb_array_elements(payload->'tasks') task
      where task->'assignee'->>'id' = ${id} and task->>'status' in ('transferred','cancelled')
      and coalesce(task->>'acceptedAt','') <> '')`);
  }

  async archive(cursor?: string, status?: WorkStatus, keyword?: string, handler?: string, project?: string, first?: number) {
    const conditions = [sql`true`];
    if (project) conditions.push(sql`payload->>'projectId' = ${project}`);
    if (status) conditions.push(sql`state = ${workStatuses[status]}`);
    if (keyword) conditions.push(sql`strpos(upper(payload->>'number'), ${keyword.toUpperCase()}) > 0`);
    if (handler) conditions.push(sql`owner_id = ${handler}`);
    if (first !== undefined) conditions.push(sql`(payload->>'createdAt')::timestamptz >= ${new Date(first).toISOString()}::timestamptz
      and (payload->>'createdAt')::timestamptz < ${new Date(first + 86400000).toISOString()}::timestamptz`);
    const offset = cursor && /^\d{1,9}$/.test(cursor) ? Number(cursor) : 0;
    const orders = await this.select(sql.join(conditions, sql` and `), 31, offset);
    return { orders: orders.slice(0, 30), next: orders.length > 30 ? String(offset + 30) : undefined };
  }

  async projectOnce(id: string, project: () => Promise<void>) {
    const key = 'projection:' + id;
    const token = randomUUID();
    const rows = await this.execute(sql`insert into service_read_cache(cache_key,payload)
      values(${key},${token}) on conflict(cache_key) do update set payload=excluded.payload, _updated_at=now()
      where service_read_cache._updated_at < now() - interval '5 minutes' returning cache_key`);
    if (!rows.length) return;
    try { await project(); }
    finally { await this.execute(sql`delete from service_read_cache where cache_key=${key} and payload=${token}`); }
  }

  async projects() {
    const rows = await this.execute(sql`select distinct payload->>'projectId' as project
      from service_work_runtime where cache_key <> '@active'`);
    return rows.map(row => String(row.project));
  }

  async save(ticket: WorkOrder, pending = true) {
    const version = this.revisions.get(ticket);
    const owner = activeTask(ticket)?.assignee.id ?? '';
    const state = workStatuses[ticket.status];
    const payload = JSON.stringify(ticket);
    const result = await this.execute(version
      ? sql`update service_work_runtime set payload=${payload}::jsonb, owner_id=${owner}, state=${state},
          revision=revision+1, pending=${pending}, _updated_at=now()
          where cache_key=${ticket.id} and revision=${version} returning revision`
      : sql`insert into service_work_runtime(cache_key,payload,owner_id,state,pending)
          values(${ticket.id},${payload}::jsonb,${owner},${state},${pending})
          on conflict(cache_key) do nothing returning revision`);
    if (!result.length) throw new ConflictException('工单已更新，请刷新后重试。');
    this.revisions.set(ticket, Number(result[0].revision));
  }
}
