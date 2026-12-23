import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, eq, inArray, like } from 'drizzle-orm';
import { pinyin } from 'pinyin-pro';
import { randomUUID } from 'node:crypto';
import {
  DELIVERY_PERMISSION_CODES,
  isDeliveryPermissionCode,
  type DeliveryRoleMember,
  type DeliveryRoleSummary,
} from '@shared/delivery-source/permissions';
import {
  dlyDeliveryRole,
  dlyDeliveryRoleMember,
  dlyDeliveryRolePermission,
} from '@server/database/schema';
import { serviceProvider, staff } from '../../database/schema';
import { isUniqueViolation } from '../ticket/ticket-utils';
import { employeeStaffId } from '../../../../employee-auth/employee-actor';
import { deliveryPermissionsForRole } from '@shared/admin-access';

/** 视为管理员/管理者的平台角色，直接放行全部交付权限点。 */
export const DELIVERY_MANAGER_ROLES: readonly string[] = [
  'aiservice_admin',
  'delivery_manager',
];

const BUILTIN_DELIVERY_ROLES = [
  {
    code: 'delivery_admin',
    name: '管理员',
    remark: '可查看和办理全部交付工单。',
    permissions: [...DELIVERY_PERMISSION_CODES],
  },
  {
    code: 'delivery_construction_group',
    name: '施工组',
    remark: '负责施工业务和所有外部调试业务。',
    permissions: [
      'delivery_construction:view_all',
      'delivery_construction:review',
      'delivery_construction:transfer',
      'delivery_construction:execute_any',
      'delivery_debugging:transfer',
      'delivery_debugging:external_view',
      'delivery_debugging:external_execute',
      'delivery_debugging:external_review',
      'delivery_debugging:external_transfer',
    ],
  },
  {
    code: 'delivery_debugging_supervisor',
    name: '调试主管',
    remark: '负责内部调试工单的协调、代办和转派。',
    permissions: [
      'delivery_debugging:view_all',
      'delivery_debugging:execute_any',
      'delivery_debugging:transfer',
    ],
  },
  {
    code: 'delivery_debugging_staff',
    name: '调试人员',
    remark: '按工单分配办理本人的调试任务。',
    permissions: [],
  },
] as const;

const CACHE_TTL_MS = 30_000;
const CACHE_MAX_ENTRIES = 500;
const ROLE_CODE_MAX_LENGTH = 56;

export interface DeliveryRoleWithMembers extends DeliveryRoleSummary {
  memberCount: number;
  members: DeliveryRoleMember[];
}

export interface DeliveryRoleInput {
  name: string;
  remark?: string;
}

export interface DeliveryRoleUpdateInput {
  name?: string;
  remark?: string;
  permissionCodes?: string[];
}

export interface InternalStaffSearchItem {
  staffId: string;
  staffNo: string;
  name: string;
  phone: string | null;
  staffType: string;
  status: string;
}

interface PermissionCacheEntry {
  codes: Set<string>;
  expiresAt: number;
}

export interface DeliveryRoleMutationResult {
  roleId: string;
  staffId: string;
  operation: 'add' | 'remove';
}

@Injectable()
export class DeliveryPermissionService {
  private readonly permissionCache = new Map<string, PermissionCacheEntry>();
  private builtinRolesReady = false;
  private builtinRolesInitializing?: Promise<void>;

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  async resolveStaffIdByUserId(userId: string): Promise<string | null> {
    const trimmed = userId.trim();
    if (!trimmed) return null;
    const employeeId = employeeStaffId(trimmed);
    const match = employeeId
      ? eq(staff.id, employeeId)
      : eq(staff.platformUserId, trimmed);
    const rows = await this.db
      .select({ id: staff.id })
      .from(staff)
      .where(and(match, eq(staff.status, 'active')))
      .limit(1);
    return rows[0]?.id ?? null;
  }

  async staffType(staffId: string): Promise<string | null> {
    const rows = await this.db
      .select({ staffType: staff.staffType })
      .from(staff)
      .where(eq(staff.id, staffId))
      .limit(1);
    return rows[0]?.staffType ?? null;
  }

  async staffSource(staffId: string): Promise<string | null> {
    const rows = await this.db
      .select({ staffSource: staff.staffSource })
      .from(staff)
      .where(eq(staff.id, staffId))
      .limit(1);
    return rows[0]?.staffSource ?? null;
  }

  async permissionsForStaff(
    staffId: string | null | undefined,
    roles?: string[],
  ): Promise<Set<string>> {
    await this.ensureBuiltinRoles();
    if (roles?.some(role => DELIVERY_MANAGER_ROLES.includes(role))) {
      return new Set(DELIVERY_PERMISSION_CODES);
    }
    const platformCodes = new Set<string>(
      (roles ?? []).flatMap((role) => deliveryPermissionsForRole(role)),
    );
    if (platformCodes.size) {
      return platformCodes;
    }
    if (!staffId) return new Set<string>();
    const now = Date.now();
    const cached = this.permissionCache.get(staffId);
    if (cached && cached.expiresAt > now) {
      return new Set(cached.codes);
    }
    const rows = await this.db
      .select({ code: dlyDeliveryRolePermission.permissionCode })
      .from(dlyDeliveryRoleMember)
      .innerJoin(
        dlyDeliveryRole,
        eq(dlyDeliveryRoleMember.roleId, dlyDeliveryRole.id),
      )
      .innerJoin(
        dlyDeliveryRolePermission,
        eq(dlyDeliveryRolePermission.roleId, dlyDeliveryRole.id),
      )
      .where(eq(dlyDeliveryRoleMember.staffId, staffId));
    const codes = new Set<string>(rows.map(row => row.code).filter(isDeliveryPermissionCode));
    if (this.permissionCache.size >= CACHE_MAX_ENTRIES) {
      this.permissionCache.clear();
    }
    this.permissionCache.set(staffId, {
      codes,
      expiresAt: now + CACHE_TTL_MS,
    });
    return new Set(codes);
  }

  async listRoles(): Promise<DeliveryRoleWithMembers[]> {
    await this.ensureBuiltinRoles();
    const [roles, permissions, membersByRole] = await Promise.all([
      this.db
        .select()
        .from(dlyDeliveryRole)
        .orderBy(asc(dlyDeliveryRole.createdAt)),
      this.db.select().from(dlyDeliveryRolePermission),
      this.fetchAllMembers(),
    ]);
    const permsByRole = new Map<string, string[]>();
    permissions.forEach(permission => {
      const list = permsByRole.get(permission.roleId) ?? [];
      list.push(permission.permissionCode);
      permsByRole.set(permission.roleId, list);
    });
    return roles.map(role => {
      const members = membersByRole.get(role.id) ?? [];
      return {
        id: role.id,
        code: role.code,
        name: role.name,
        builtin: role.builtin,
        remark: role.remark,
        permissionCodes: permsByRole.get(role.id) ?? [],
        memberCount: members.length,
        members,
      };
    });
  }

  async createRole(input: DeliveryRoleInput): Promise<DeliveryRoleSummary> {
    const name = input.name.trim();
    if (!name) throw new BadRequestException('角色名称不能为空');
    const remark = (input.remark ?? '').trim();
    const baseCode = this.slugify(name);
    let suffix = 0;
    for (;;) {
      const code =
        suffix === 0
          ? baseCode
          : `${baseCode.slice(0, ROLE_CODE_MAX_LENGTH - 4)}-${suffix}`;
      try {
        const [created] = await this.db
          .insert(dlyDeliveryRole)
          .values({ code, name, remark, builtin: false })
          .returning();
        this.invalidateCache();
        return {
          id: created.id,
          code: created.code,
          name: created.name,
          builtin: created.builtin,
          remark: created.remark,
          permissionCodes: [],
        };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        suffix += 1;
        if (suffix > 50) {
          throw new BadRequestException('角色编码冲突，请调整角色名称后重试');
        }
      }
    }
  }

  async updateRole(
    id: string,
    input: DeliveryRoleUpdateInput,
  ): Promise<DeliveryRoleWithMembers> {
    const role = await this.getRoleOrThrow(id);
    const builtin = BUILTIN_DELIVERY_ROLES.find(item => item.code === role.code);
    const name = builtin?.name ?? (input.name?.trim() || role.name);
    const remark =
      builtin ? builtin.remark : input.remark === undefined ? role.remark : input.remark.trim();
    const permissionCodes = input.permissionCodes
      ? builtin
        ? [...builtin.permissions]
        : [
          ...new Set(
            input.permissionCodes.filter(isDeliveryPermissionCode),
          ),
        ]
      : null;
    await this.db.transaction(async tx => {
      await tx
        .update(dlyDeliveryRole)
        .set({ name, remark, updatedAt: new Date() })
        .where(eq(dlyDeliveryRole.id, id));
      if (permissionCodes) {
        await tx
          .delete(dlyDeliveryRolePermission)
          .where(eq(dlyDeliveryRolePermission.roleId, id));
        if (permissionCodes.length) {
          await tx.insert(dlyDeliveryRolePermission).values(
            permissionCodes.map(code => ({
              roleId: id,
              permissionCode: code,
            })),
          );
        }
      }
    });
    this.invalidateCache();
    const updated = await this.getRoleOrThrow(id);
    const [permissions, membersByRole] = await Promise.all([
      this.db
        .select()
        .from(dlyDeliveryRolePermission)
        .where(eq(dlyDeliveryRolePermission.roleId, id)),
      this.fetchAllMembers(),
    ]);
    const members = membersByRole.get(id) ?? [];
    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      builtin: updated.builtin,
      remark: updated.remark,
      permissionCodes: permissions.map(item => item.permissionCode),
      memberCount: members.length,
      members,
    };
  }

  async deleteRole(id: string): Promise<{ id: string; deleted: boolean }> {
    const role = await this.getRoleOrThrow(id);
    if (role.builtin) throw new BadRequestException('内置角色不可删除');
    await this.db.transaction(async tx => {
      await tx
        .delete(dlyDeliveryRolePermission)
        .where(eq(dlyDeliveryRolePermission.roleId, id));
      await tx
        .delete(dlyDeliveryRoleMember)
        .where(eq(dlyDeliveryRoleMember.roleId, id));
      await tx.delete(dlyDeliveryRole).where(eq(dlyDeliveryRole.id, id));
    });
    this.invalidateCache();
    return { id, deleted: true };
  }

  async listMembers(roleId: string): Promise<DeliveryRoleMember[]> {
    await this.getRoleOrThrow(roleId);
    const membersByRole = await this.fetchAllMembers();
    return membersByRole.get(roleId) ?? [];
  }

  async addMember(
    roleId: string,
    staffId: string,
  ): Promise<DeliveryRoleMutationResult> {
    await this.getRoleOrThrow(roleId);
    const member = await this.findStaff(staffId);
    if (
      !member ||
      member.staffType !== 'internal_engineer' ||
      member.status !== 'active'
    ) {
      throw new BadRequestException('仅可将启用中的内部工程师加入交付权限角色');
    }
    await this.db
      .insert(dlyDeliveryRoleMember)
      .values({ roleId, staffId })
      .onConflictDoNothing();
    this.invalidateCache();
    return { roleId, staffId, operation: 'add' };
  }

  async removeMember(
    roleId: string,
    staffId: string,
  ): Promise<DeliveryRoleMutationResult> {
    await this.getRoleOrThrow(roleId);
    await this.db
      .delete(dlyDeliveryRoleMember)
      .where(
        and(
          eq(dlyDeliveryRoleMember.roleId, roleId),
          eq(dlyDeliveryRoleMember.staffId, staffId),
        ),
      );
    this.invalidateCache();
    return { roleId, staffId, operation: 'remove' };
  }

  async searchInternalStaff(query: string): Promise<InternalStaffSearchItem[]> {
    const keyword = query.trim();
    const base = and(
      eq(staff.staffType, 'internal_engineer'),
      eq(staff.status, 'active'),
    );
    const where = keyword ? and(base, like(staff.name, `%${keyword}%`)) : base;
    const rows = await this.db
      .select({
        staffId: staff.id,
        staffNo: staff.staffNo,
        name: staff.name,
        phone: staff.phone,
        staffType: staff.staffType,
        status: staff.status,
      })
      .from(staff)
      .where(where)
      .orderBy(asc(staff.name))
      .limit(20);
    return rows.map(row => ({
      staffId: row.staffId,
      staffNo: row.staffNo,
      name: row.name,
      phone: row.phone ?? null,
      staffType: row.staffType,
      status: row.status,
    }));
  }

  /** 按人员 ID 批量返回所属角色名称列表（去重）。 */
  async roleNamesForStaff(staffIds: string[]): Promise<Record<string, string[]>> {
    await this.ensureBuiltinRoles();
    const result: Record<string, string[]> = {};
    const uniqueIds: string[] = [];
    staffIds.forEach(id => {
      const trimmed = id.trim();
      if (!trimmed || result[trimmed]) return;
      result[trimmed] = [];
      uniqueIds.push(trimmed);
    });
    const queryIds = uniqueIds.filter(id =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
    );
    if (!queryIds.length) return result;
    const rows = await this.db
      .select({ staffId: dlyDeliveryRoleMember.staffId, name: dlyDeliveryRole.name })
      .from(dlyDeliveryRoleMember)
      .innerJoin(dlyDeliveryRole, eq(dlyDeliveryRoleMember.roleId, dlyDeliveryRole.id))
      .where(inArray(dlyDeliveryRoleMember.staffId, queryIds));
    rows.forEach(row => {
      const names = result[row.staffId] ?? (result[row.staffId] = []);
      if (!names.includes(row.name)) names.push(row.name);
    });
    return result;
  }

  async platformUserIdsForStaff(
    staffIds: string[],
  ): Promise<Array<{ staffId: string; platformUserId: string }>> {
    const ids = [...new Set(staffIds.map((id) => id.trim()).filter(Boolean))];
    if (!ids.length) return [];
    const rows = await this.db
      .select({ staffId: staff.id, platformUserId: staff.platformUserId })
      .from(staff)
      .where(inArray(staff.id, ids));
    return rows.flatMap((row) =>
      row.platformUserId
        ? [{ staffId: row.staffId, platformUserId: row.platformUserId }]
        : [],
    );
  }

  private async getRoleOrThrow(
    id: string,
  ): Promise<typeof dlyDeliveryRole.$inferSelect> {
    const rows = await this.db
      .select()
      .from(dlyDeliveryRole)
      .where(eq(dlyDeliveryRole.id, id))
      .limit(1);
    const role = rows[0];
    if (!role) throw new NotFoundException('交付工单权限角色不存在');
    return role;
  }

  private async findStaff(
    staffId: string,
  ): Promise<typeof staff.$inferSelect | null> {
    const rows = await this.db
      .select()
      .from(staff)
      .where(eq(staff.id, staffId))
      .limit(1);
    return rows[0] ?? null;
  }

  private async fetchAllMembers(): Promise<Map<string, DeliveryRoleMember[]>> {
    const rows = await this.db
      .select({
        roleId: dlyDeliveryRoleMember.roleId,
        staffId: dlyDeliveryRoleMember.staffId,
        staffNo: staff.staffNo,
        name: staff.name,
        phone: staff.phone,
        staffType: staff.staffType,
        providerId: staff.providerId,
        providerName: serviceProvider.name,
        status: staff.status,
      })
      .from(dlyDeliveryRoleMember)
      .innerJoin(staff, eq(staff.id, dlyDeliveryRoleMember.staffId))
      .leftJoin(serviceProvider, eq(serviceProvider.id, staff.providerId))
      .orderBy(asc(dlyDeliveryRoleMember.createdAt));
    const grouped = new Map<string, DeliveryRoleMember[]>();
    rows.forEach(row => {
      const item: DeliveryRoleMember = {
        staffId: row.staffId,
        staffNo: row.staffNo,
        name: row.name,
        phone: row.phone ?? null,
        staffType: row.staffType,
        providerId: row.providerId ?? null,
        providerName: row.providerName ?? null,
        status: row.status,
      };
      const list = grouped.get(row.roleId) ?? [];
      list.push(item);
      grouped.set(row.roleId, list);
    });
    return grouped;
  }

  private invalidateCache(): void {
    this.permissionCache.clear();
  }

  private async ensureBuiltinRoles(): Promise<void> {
    if (this.builtinRolesReady) return;
    if (!this.builtinRolesInitializing) {
      this.builtinRolesInitializing = this.db.transaction(async tx => {
        for (const definition of BUILTIN_DELIVERY_ROLES) {
          await tx
            .insert(dlyDeliveryRole)
            .values({
              code: definition.code,
              name: definition.name,
              remark: definition.remark,
              builtin: true,
            })
            .onConflictDoUpdate({
              target: dlyDeliveryRole.code,
              set: {
                name: definition.name,
                remark: definition.remark,
                builtin: true,
                updatedAt: new Date(),
              },
            });
          const [role] = await tx
            .select({ id: dlyDeliveryRole.id })
            .from(dlyDeliveryRole)
            .where(eq(dlyDeliveryRole.code, definition.code))
            .limit(1);
          if (!role) continue;
          await tx
            .delete(dlyDeliveryRolePermission)
            .where(eq(dlyDeliveryRolePermission.roleId, role.id));
          if (definition.permissions.length) {
            await tx.insert(dlyDeliveryRolePermission).values(
              definition.permissions.map(permissionCode => ({
                roleId: role.id,
                permissionCode,
              })),
            );
          }
        }
      }).then(() => undefined);
      this.builtinRolesInitializing = this.builtinRolesInitializing.then(() => {
        this.builtinRolesReady = true;
      }).catch(error => {
        this.builtinRolesInitializing = undefined;
        throw error;
      });
    }
    await this.builtinRolesInitializing;
  }

  private slugify(name: string): string {
    const latin = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (latin) return latin.slice(0, ROLE_CODE_MAX_LENGTH);
    const fromPinyin = pinyin(name, { toneType: 'none' })
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const base = fromPinyin || `role-${randomUUID().slice(0, 8)}`;
    return base.slice(0, ROLE_CODE_MAX_LENGTH).replace(/-+$/g, '') || 'role';
  }
}
