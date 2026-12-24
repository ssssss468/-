import { Inject, Injectable, Logger } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { count, desc, inArray } from 'drizzle-orm';
import {
  PERMISSION_AUDIT_ACTIONS,
  type PermissionAuditAction,
  type PermissionAuditDetail,
  type PermissionAuditLogItem,
  type PermissionAuditLogList,
  type PermissionAuditPermissionChange,
  type PermissionAuditRoleRef,
} from '../../../shared/admin-access';
import { dlyPermissionAuditLog } from '../../database/schema';

export interface PermissionAuditInput {
  action: PermissionAuditAction;
  actorId: string;
  actorName: string;
  targetUserId?: string;
  targetUserName?: string;
  roleId?: string;
  roleName?: string;
  summary: string;
  detail: PermissionAuditDetail;
}

function roleRefs(value: unknown): PermissionAuditRoleRef[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const raw = item as Record<string, unknown>;
    return typeof raw.id === 'string' && typeof raw.label === 'string'
      ? [{ id: raw.id, label: raw.label }]
      : [];
  });
  return items.length ? items : undefined;
}

function permissionChanges(value: unknown): PermissionAuditPermissionChange[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const raw = item as Record<string, unknown>;
    return typeof raw.label === 'string' && typeof raw.before === 'string' && typeof raw.after === 'string'
      ? [{ label: raw.label, before: raw.before, after: raw.after }]
      : [];
  });
  return items.length ? items : undefined;
}

function parseDetail(value: unknown): PermissionAuditDetail {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const detail: PermissionAuditDetail = {};
  const addedRoles = roleRefs(raw.addedRoles);
  const removedRoles = roleRefs(raw.removedRoles);
  const changedPermissions = permissionChanges(raw.changedPermissions);
  if (addedRoles) detail.addedRoles = addedRoles;
  if (removedRoles) detail.removedRoles = removedRoles;
  if (changedPermissions) detail.changedPermissions = changedPermissions;
  return detail;
}

function auditAction(value: string): PermissionAuditAction | undefined {
  return (PERMISSION_AUDIT_ACTIONS as readonly string[]).includes(value)
    ? value as PermissionAuditAction
    : undefined;
}

@Injectable()
export class PermissionAuditService {
  private readonly logger = new Logger(PermissionAuditService.name);

  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  async log(input: PermissionAuditInput): Promise<void> {
    try {
      await this.db.insert(dlyPermissionAuditLog).values({
        action: input.action,
        actorId: input.actorId,
        actorName: input.actorName,
        targetUserId: input.targetUserId ?? null,
        targetUserName: input.targetUserName ?? null,
        roleId: input.roleId ?? null,
        roleName: input.roleName ?? null,
        summary: input.summary,
        detail: input.detail,
      });
    } catch (failure) {
      this.logger.warn(`写入权限变更日志失败：${failure instanceof Error ? failure.message : String(failure)}`);
    }
  }

  async list(page: number, pageSize: number): Promise<PermissionAuditLogList> {
    const offset = (page - 1) * pageSize;
    const validActions = [...PERMISSION_AUDIT_ACTIONS];
    const [totalRow] = await this.db
      .select({ total: count() })
      .from(dlyPermissionAuditLog)
      .where(inArray(dlyPermissionAuditLog.action, validActions));
    const total = Number(totalRow?.total ?? 0);
    const rows = await this.db
      .select({
        id: dlyPermissionAuditLog.id,
        action: dlyPermissionAuditLog.action,
        actorId: dlyPermissionAuditLog.actorId,
        actorName: dlyPermissionAuditLog.actorName,
        targetUserId: dlyPermissionAuditLog.targetUserId,
        targetUserName: dlyPermissionAuditLog.targetUserName,
        roleId: dlyPermissionAuditLog.roleId,
        roleName: dlyPermissionAuditLog.roleName,
        summary: dlyPermissionAuditLog.summary,
        detail: dlyPermissionAuditLog.detail,
        createdAt: dlyPermissionAuditLog.createdAt,
      })
      .from(dlyPermissionAuditLog)
      .where(inArray(dlyPermissionAuditLog.action, validActions))
      .orderBy(desc(dlyPermissionAuditLog.createdAt), desc(dlyPermissionAuditLog.id))
      .limit(pageSize)
      .offset(offset);
    const logs = rows.flatMap((row): PermissionAuditLogItem[] => {
      const action = auditAction(row.action);
      if (!action) return [];
      return [{
        id: row.id,
        action,
        actorId: row.actorId,
        actorName: row.actorName,
        targetUserId: row.targetUserId ?? undefined,
        targetUserName: row.targetUserName ?? undefined,
        roleId: row.roleId ?? undefined,
        roleName: row.roleName ?? undefined,
        summary: row.summary,
        detail: parseDetail(row.detail),
        createdAt: row.createdAt.toISOString(),
      }];
    });
    return { logs, total, hasMore: offset + logs.length < total };
  }
}
