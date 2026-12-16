import { Injectable, Inject, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { AuthNPaasService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql } from 'drizzle-orm';
import { callLarkJson } from '../../../../../common/lark-openapi';
import { licenseApply, licenseFlowLog, sysParam } from '../../database/schema';
import {
  buildLicenseApprovalForm,
  parseApprovalForm,
  type LicenseApprovalDefinition,
  type LicenseApprovalSubmissionContext,
  type LicenseApprovalWidget,
} from './license-form-mapper';

/**
 * 申请类型 → 飞书审批后台既有流程 sysParam key。
 * 常规软件授权(0)/特批授权(1) → 常规软件授权流程；平台功能申请(2) → 平台功能申请流程；
 * 开放平台接口申请(3) → 开放平台接口申请。审批人由飞书后台流程定义态管理。
 */
export const APPROVAL_CODE_KEYS: Record<number, string> = {
  0: 'license_approval_code_regular',
  1: 'license_approval_code_regular',
  2: 'license_approval_code_platform',
  3: 'license_approval_code_open_platform',
};

export const APPROVAL_TYPE_LABEL: Record<number, string> = {
  0: '常规软件授权流程',
  1: '常规软件授权流程（特批授权并入）',
  2: '平台功能申请流程',
  3: '开放平台接口申请',
};

/** 表单展示值（创建实例 form 控件值）。 */
export interface LicenseFormValues {
  licenseCode: string;
  applyTypeName: string;
  softwareTypeName: string;
  proName: string;
  subsystemName: string;
  parkCode: string;
  applyUserName: string;
  remark: string;
}

@Injectable()
export class LicenseApprovalService {
  private readonly logger = new Logger(LicenseApprovalService.name);

  private readonly definitionCache = new Map<string, {
    widgets: LicenseApprovalWidget[];
    expiresAt: number;
  }>();

  private readonly definitionCacheMs = 60_000;

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly auth: AuthNPaasService,
  ) {}

  /** 妙搭 userId → 飞书 user_id（employee_id）；失败抛业务异常。 */
  private async toLarkUserIds(userIds: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(userIds.filter(Boolean))];
    if (!unique.length) return new Map();
    const converted = await this.auth.getBatchLarkUserIds(unique);
    const map = new Map<string, string>();
    unique.forEach((userId, index) => {
      const larkId = converted[index];
      if (larkId) map.set(userId, larkId);
    });
    return map;
  }

  private async convertSubmissionContacts(
    context?: LicenseApprovalSubmissionContext,
  ): Promise<LicenseApprovalSubmissionContext | undefined> {
    if (!context?.contacts) return context;
    const convertedEntries = await Promise.all(Object.entries(context.contacts).map(async ([name, value]) => {
      const ids = this.contactPlatformIds(value);
      const larkIds = await this.toLarkUserIds(ids);
      const invalid = ids.filter(id => id.startsWith('ou_') ? false : !larkIds.has(id));
      if (invalid.length) {
        throw new ConflictException(`「${name}」所选平台账号无法关联飞书用户，无法发起审批`);
      }
      return [name, ids.map(id => id.startsWith('ou_') ? id : larkIds.get(id) as string)] as const;
    }));
    return { ...context, contacts: Object.fromEntries(convertedEntries) };
  }

  private contactPlatformIds(value: unknown): string[] {
    if (typeof value === 'string' || typeof value === 'number') return [String(value).trim()].filter(Boolean);
    if (Array.isArray(value)) return value.flatMap(item => this.contactPlatformIds(item));
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return this.contactPlatformIds(record.value ?? record.user_ids ?? record.ids);
    }
    return [];
  }

  /** 读某类型的 approval_code（dly_sys_param），未配置返回空。 */
  async approvalCodeFor(applyTypeCode: number): Promise<string> {
    const key = APPROVAL_CODE_KEYS[applyTypeCode];
    if (!key) return '';
    const rows = await this.db
      .select({ paramValue: sysParam.paramValue })
      .from(sysParam)
      .where(eq(sysParam.paramKey, key))
      .limit(1);
    return rows[0]?.paramValue ?? '';
  }

  /** 只读生产定义，供表单使用当前选项与控件类型；不创建实例、不改流程。 */
  async definitionOptionsFor(applyTypeCode: number): Promise<LicenseApprovalWidget[]> {
    const approvalCode = await this.approvalCodeFor(applyTypeCode);
    if (!approvalCode) {
      throw new ConflictException(
        `「${APPROVAL_TYPE_LABEL[applyTypeCode] ?? applyTypeCode}」的 approval_code 尚未配置，无法读取生产审批选项`,
      );
    }
    return this.assertDefinitionUsable(approvalCode, applyTypeCode);
  }

  /** 发起前读取生产定义，返回可映射控件并缓存六十秒。 */
  private async assertDefinitionUsable(
    approvalCode: string,
    applyTypeCode: number,
  ): Promise<LicenseApprovalWidget[]> {
    const cacheKey = `${applyTypeCode}:${approvalCode}`;
    const cached = this.definitionCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.widgets;
    const result = await callLarkJson<{
      code?: number;
      msg?: string;
      data?: LicenseApprovalDefinition;
    }>(
      { operation: 'approval.v4.approval.get', requiredScopes: ['approval:approval:readonly'] },
      (client) =>
        client.approval.v4.approval.get({
          params: { user_id_type: 'user_id' },
          path: { approval_code: approvalCode },
        }),
    );
    const name = result.data?.approval_name ?? '';
    // 仅 ACTIVE 可发起；INACTIVE/DELETED 视为停用
    if (result.data?.status && result.data.status !== 'ACTIVE') {
      throw new ConflictException(
        `「${APPROVAL_TYPE_LABEL[applyTypeCode] ?? applyTypeCode}」审批流已在飞书后台停用（${result.data.status}），请管理员启用后再提交`,
      );
    }
    const widgets = parseApprovalForm(result.data?.form);
    this.definitionCache.set(cacheKey, { widgets, expiresAt: Date.now() + this.definitionCacheMs });
    this.logger.log(`审批定义校验通过：${name || approvalCode}，控件${widgets.length}个（类型${applyTypeCode}）`);
    return widgets;
  }

  clearDefinitionCache(): void {
    this.definitionCache.clear();
  }

  /**
   * 发起飞书审批实例：按申请类型路由到飞书后台既有审批流（不自建定义、不覆盖审批人）。
   * @returns instance_code，供调用方写回 dly_license_apply。
   */
  async createInstance(
    applyId: string,
    applyTypeCode: number,
    values: LicenseFormValues,
    applyUserMiaodaId: string,
    applyUserName: string,
    submissionContext?: LicenseApprovalSubmissionContext,
  ): Promise<string> {
    const approvalCode = await this.approvalCodeFor(applyTypeCode);
    if (!approvalCode)
      throw new ConflictException(
        `「${APPROVAL_TYPE_LABEL[applyTypeCode] ?? applyTypeCode}」的 approval_code 尚未配置，请管理员将飞书审批后台流程 code 写入系统参数 ${APPROVAL_CODE_KEYS[applyTypeCode] ?? 'license_approval_code_*'}`,
      );
    const widgets = await this.assertDefinitionUsable(approvalCode, applyTypeCode);
    const convertedContext = await this.convertSubmissionContacts(submissionContext);
    const form = JSON.stringify(buildLicenseApprovalForm(widgets, formSource(values), convertedContext));
    const larkIds = await this.toLarkUserIds([applyUserMiaodaId]);
    const launcherLarkId = larkIds.get(applyUserMiaodaId);
    if (!launcherLarkId) throw new ConflictException('申请人账号无法关联飞书用户，无法发起审批');
    const result = await callLarkJson<{ code?: number; data?: { instance_code?: string } }>(
      { operation: 'approval.v4.instance.create', requiredScopes: ['approval:instance'] },
      (client) =>
        client.approval.v4.instance.create({
          data: {
            approval_code: approvalCode,
            user_id: launcherLarkId,
            form,
          },
        }),
    );
    const instanceCode = result.data?.instance_code;
    if (!instanceCode) throw new ConflictException('飞书审批实例创建成功但未返回 instance_code');
    await this.db
      .update(licenseApply)
      .set({
        feishuInstanceCode: instanceCode,
        feishuStatus: 'PENDING',
        applyStatus: 1,
        auditStatus: 1,
        updatedAt: new Date(),
        updatedBy: applyUserMiaodaId,
      })
      .where(eq(licenseApply.id, applyId));
    await this.appendLog(
      applyId,
      'launch',
      '发起审批',
      applyUserName,
      `飞书审批已发起（${APPROVAL_TYPE_LABEL[applyTypeCode] ?? applyTypeCode}），等待审批人处理`,
    );
    this.logger.log(`软件授权审批实例已发起：${instanceCode}（apply=${applyId} type=${applyTypeCode}）`);
    return instanceCode;
  }

  // ---------- 状态同步 ----------

  /** 拉取单个实例最新状态并回写本地状态机；返回是否发生变更。 */
  async syncInstance(applyId: string): Promise<{ changed: boolean; status: string }> {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (!row.feishuInstanceCode) return { changed: false, status: 'not_launched' };
    if (row.applyStatus !== 1) return { changed: false, status: row.feishuStatus ?? 'not_pending' };
    const result = await callLarkJson<{
      code?: number;
      msg?: string;
      data?: {
        status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELED' | 'DELETED';
      };
    }>(
      { operation: 'approval.v4.instance.get', requiredScopes: ['approval:instance:readonly'] },
      (client) =>
        client.approval.v4.instance.get({
          path: { instance_id: row.feishuInstanceCode as string },
        }),
    );
    const status = result.data?.status ?? '';
    if (!['PENDING', 'APPROVED', 'REJECTED', 'CANCELED', 'DELETED'].includes(status) || status === row.feishuStatus)
      return { changed: false, status };
    const now = new Date();
    const patch: Partial<typeof licenseApply.$inferInsert> = { feishuStatus: status, updatedAt: now };
    let action = 'sync';
    const nodeName = '飞书审批';
    let opinion = `实例状态：${status}`;
    if (status === 'APPROVED') {
      patch.applyStatus = 3;
      patch.auditStatus = 3;
      action = 'approved';
      opinion = '飞书审批全部通过';
    } else if (status === 'REJECTED') {
      patch.applyStatus = 5;
      patch.auditStatus = 0;
      action = 'rejected';
      opinion = '飞书审批被拒绝，可修改后重新提交';
    } else if (status === 'CANCELED' || status === 'DELETED') {
      patch.applyStatus = 6;
      patch.auditStatus = 0;
      action = 'canceled';
      opinion = '飞书审批已撤回/删除';
    }
    const changed = await this.db.transaction(async transaction => {
      const updated = await transaction.update(licenseApply).set(patch).where(and(
        eq(licenseApply.id, applyId),
        eq(licenseApply.feishuInstanceCode, row.feishuInstanceCode),
        eq(licenseApply.applyStatus, row.applyStatus),
        sql`${licenseApply.feishuStatus} IS NOT DISTINCT FROM ${row.feishuStatus}`,
      )).returning({ id: licenseApply.id });
      if (!updated.length) return false;
      await transaction.insert(licenseFlowLog).values({
        applyId, action, nodeName, operatorName: '飞书审批系统', opinion,
      });
      return true;
    });
    return { changed, status: changed ? status : 'stale' };
  }

  /** 批量同步审批中的申请（定时任务用）。 */
  async syncPending(batch = 50): Promise<number> {
    const rows = await this.db
      .select({ id: licenseApply.id })
      .from(licenseApply)
      .where(sql`${licenseApply.applyStatus} = 1 AND ${licenseApply.feishuInstanceCode} IS NOT NULL`)
      .limit(batch);
    let changed = 0;
    for (const row of rows) {
      try {
        const result = await this.syncInstance(row.id);
        if (result.changed) changed += 1;
      } catch {
        // 单条失败不阻断批次；失败详情由 lark-openapi 统一输出脱敏日志。
        this.logger.warn(`同步授权审批状态失败：apply=${row.id}，将在下轮重试`);
      }
    }
    return changed;
  }

  /** 撤回：调飞书作废实例并回写本地状态。 */
  async cancelInstance(applyId: string, operatorName: string, operatorMiaodaId: string): Promise<void> {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (row.applyStatus !== 1 || !row.feishuInstanceCode)
      throw new ConflictException('仅审批中的申请可以撤回');
    const approvalCode = await this.approvalCodeFor(row.applyTypeCode);
    const larkIds = await this.toLarkUserIds([operatorMiaodaId]);
    const operatorLarkId = larkIds.get(operatorMiaodaId);
    if (!operatorLarkId) throw new ConflictException('当前账号无法关联飞书用户，无法撤回审批');
    await callLarkJson<{ code?: number }>(
      { operation: 'approval.v4.instance.cancel', requiredScopes: ['approval:instance'] },
      (client) =>
        client.approval.v4.instance.cancel({
          data: {
            approval_code: approvalCode || row.feishuInstanceCode,
            instance_code: row.feishuInstanceCode,
            user_id: operatorLarkId,
          },
        }),
    );
    await this.db
      .update(licenseApply)
      .set({
        applyStatus: 6,
        auditStatus: 0,
        feishuStatus: 'CANCELED',
        updatedAt: new Date(),
        updatedBy: operatorMiaodaId,
      })
      .where(eq(licenseApply.id, applyId));
    await this.appendLog(applyId, 'withdraw', '撤回', operatorName, '申请人撤回飞书审批');
  }

  /** 追加流程日志（失败不影响主流程）。 */
  async appendLog(
    applyId: string,
    action: string,
    nodeName: string,
    operatorName: string,
    opinion: string,
    taskId?: string,
  ): Promise<void> {
    try {
      await this.db.insert(licenseFlowLog).values({
        applyId,
        action,
        nodeName,
        operatorName,
        opinion,
        feishuTaskId: taskId,
      });
    } catch {
      this.logger.warn(`写入授权流程日志失败：apply=${applyId} action=${action}`);
    }
  }
}

function formSource(values: LicenseFormValues): Record<string, unknown> {
  return {
    license_code: values.licenseCode,
    apply_user_name: values.applyUserName,
    software_type_name: values.softwareTypeName,
    park_code: values.parkCode,
    remark: values.remark,
  };
}
