import { Injectable, Inject, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, eq, sql } from 'drizzle-orm';
import { callLarkJson } from '../../../../../common/lark-openapi';
import { licenseApply, licenseFlowLog, licenseApprover, sysParam } from '../../database/schema';

/** 审批定义 code 落 sysParam（param_key 固定），首次 ensure 创建、后续复用。 */
export const LICENSE_APPROVAL_CODE_KEY = 'license_approval_code';

export interface ApprovalDefResult {
  approval_code: string;
  status?: string;
}

export interface ApproverRow {
  level: number;
  approverOpenId: string;
  approverName: string;
}

/** 飞书审批控件定义态（approval.v4.approval.create 的 form.form_content 元素）。 */
interface FormControl {
  id: string;
  tag: string;
  label?: string;
  required?: boolean;
  options?: Array<{ name: string }>;
  ignore?: boolean;
  multi?: boolean;
}

/** 表单展示值（创建实例 form 控件值，联系人控件走 open_ids）。 */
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

const APPLY_TYPE_NAMES: Record<number, string> = {
  0: '常规软件授权',
  1: '特批授权',
  2: '平台功能申请',
};

const CONTROL_IDS = {
  licenseCode: 'widget_license_code',
  applyType: 'widget_apply_type',
  softwareType: 'widget_software_type',
  proName: 'widget_pro_name',
  subsystem: 'widget_subsystem',
  parkCode: 'widget_park_code',
  applyUser: 'widget_apply_user',
  remark: 'widget_remark',
} as const;

@Injectable()
export class LicenseApprovalService {
  private readonly logger = new Logger(LicenseApprovalService.name);

  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  // ---------- 审批人配置 ----------

  /** 启用中的审批人（level 升序；同 level 多人 = AND 会签）。 */
  async approvers(): Promise<ApproverRow[]> {
    const rows = await this.db
      .select()
      .from(licenseApprover)
      .where(eq(licenseApprover.enabled, true))
      .orderBy(asc(licenseApprover.level));
    return rows.map((row) => ({
      level: row.level,
      approverOpenId: row.approverOpenId,
      approverName: row.approverName,
    }));
  }

  async listApprovers() {
    return this.db.select().from(licenseApprover).orderBy(asc(licenseApprover.level), asc(licenseApprover.createdAt));
  }

  /** 新增/更新审批人（含启用停用）；upsert 语义便于前端配置入口直接保存。 */
  async saveApprover(
    input: { id?: string; level: number; approverOpenId: string; approverName: string; enabled?: boolean },
    operator: string,
  ) {
    if (!Number.isInteger(input.level) || input.level < 1 || input.level > 10)
      throw new BadRequestException('审批级别必须是 1-10 的整数（1=业务审核，2=财务审核）');
    if (!input.approverOpenId || !input.approverName)
      throw new BadRequestException('请提供审批人飞书 open_id 与姓名');
    const now = new Date();
    if (input.id) {
      const updated = await this.db
        .update(licenseApprover)
        .set({
          level: input.level,
          approverOpenId: input.approverOpenId,
          approverName: input.approverName,
          enabled: input.enabled ?? true,
          updatedAt: now,
          updatedBy: operator,
        })
        .where(eq(licenseApprover.id, input.id))
        .returning({ id: licenseApprover.id });
      if (!updated.length) throw new BadRequestException('审批人记录不存在');
      return { id: updated[0].id };
    }
    const [created] = await this.db
      .insert(licenseApprover)
      .values({
        level: input.level,
        approverOpenId: input.approverOpenId,
        approverName: input.approverName,
        enabled: input.enabled ?? true,
        createdBy: operator,
        updatedBy: operator,
      })
      .returning({ id: licenseApprover.id });
    return { id: created.id };
  }

  async removeApprover(id: string) {
    const removed = await this.db
      .delete(licenseApprover)
      .where(eq(licenseApprover.id, id))
      .returning({ id: licenseApprover.id });
    if (!removed.length) throw new BadRequestException('审批人记录不存在');
    return { id: removed[0].id };
  }

  // ---------- 审批定义 ----------

  private formDefinition(): FormControl[] {
    return [
      { id: CONTROL_IDS.licenseCode, tag: 'input', label: '授权编号', required: true },
      {
        id: CONTROL_IDS.applyType,
        tag: 'radioV2',
        label: '申请类型',
        required: true,
        options: Object.entries(APPLY_TYPE_NAMES).map(([code, name]) => ({ name })),
      },
      { id: CONTROL_IDS.softwareType, tag: 'input', label: '软件类型' },
      { id: CONTROL_IDS.proName, tag: 'input', label: '项目名称', required: true },
      { id: CONTROL_IDS.subsystem, tag: 'input', label: '授权系统' },
      { id: CONTROL_IDS.parkCode, tag: 'input', label: '车场编码' },
      { id: CONTROL_IDS.applyUser, tag: 'contact', label: '申请人', required: true, ignore: true, multi: false },
      { id: CONTROL_IDS.remark, tag: 'textarea', label: '备注说明' },
    ];
  }

  private nodeDefinition(
    levels: number[],
    groups: Map<number, ApproverRow[]>,
  ): Array<{
    id: string;
    name?: string;
    node_type?: 'AND' | 'OR' | 'SEQUENTIAL';
    approver?: Array<{ type: 'Personal'; user_id?: string }>;
  }> {
    // 原生审批定义 API：node_list 仅含审批节点（按列表顺序串联，START/END 隐式）；
    // node_type 表达节点内多人审批逻辑（AND=会签）。
    return levels.map((level) => ({
      id: `nodeApprover${level}`,
      name: level === 1 ? '业务审核' : `第${level}级审核`,
      node_type: 'AND' as const,
      // 定义态先落当前配置的审批人；实例创建时 node_approver_open_id_list 覆盖为最新配置。
      approver: (groups.get(level) ?? []).map((row) => ({ type: 'Personal' as const, user_id: row.approverOpenId })),
    }));
  }

  /** 审批设置：允许发起人撤回（revert_option=1），拒绝后可再次提交（reject_option=2）。 */
  private settings(): { revert_option: number; reject_option: number } {
    return { revert_option: 1, reject_option: 2 };
  }

  /** 取缓存的 approval_code（dly_sys_param），没有则返回空。 */
  async cachedApprovalCode(): Promise<string> {
    const [row] = await this.db
      .select({ paramValue: sysParam.paramValue })
      .from(sysParam)
      .where(eq(sysParam.paramKey, LICENSE_APPROVAL_CODE_KEY))
      .limit(1);
    return row?.paramValue ?? '';
  }

  /** 幂等创建「软件授权申请」审批定义：缓存命中直接返回，否则调 API 创建并缓存。 */
  async ensureApprovalDefinition(operator = ''): Promise<string> {
    const cached = await this.cachedApprovalCode();
    if (cached) return cached;
    const approverRows = await this.approvers();
    const levels = [...new Set(approverRows.map((row) => row.level))].sort((a, b) => a - b);
    if (!levels.length) throw new ConflictException('尚未配置审批人，请先在审批人配置中添加（业务审核/财务审核）');
    const groups = new Map<number, ApproverRow[]>();
    for (const row of approverRows) {
      const list = groups.get(row.level) ?? [];
      list.push(row);
      groups.set(row.level, list);
    }
    const result = await callLarkJson<{ code?: number; data?: { approval_code?: string } }>(
      { operation: 'approval.v4.approval.create', requiredScopes: ['approval:approval'] },
      (client) =>
        client.approval.v4.approval.create({
          data: {
            approval_name: '软件授权申请',
            description: '艾服务交付系统软件授权申请审批（业务审核/财务审核）',
            form: { form_content: JSON.stringify(this.formDefinition()) },
            node_list: this.nodeDefinition(levels, groups),
            settings: this.settings(),
            viewers: [{ viewer_type: 'TENANT' }],
            i18n_resources: [
              {
                locale: 'zh-CN',
                is_default: true,
                texts: [
                  { key: 'approval_name', value: '软件授权申请' },
                  { key: 'description', value: '艾服务交付系统软件授权申请审批（业务审核/财务审核）' },
                ],
              },
            ],
          },
        }),
    );
    const code = result.data?.approval_code;
    if (!code) throw new ConflictException('飞书审批定义创建成功但未返回 approval_code');
    const now = new Date();
    await this.db
      .insert(sysParam)
      .values({ paramKey: LICENSE_APPROVAL_CODE_KEY, paramValue: code, remark: '软件授权申请审批定义', createdBy: operator, updatedBy: operator })
      .onConflictDoUpdate({
        target: sysParam.paramKey,
        set: { paramValue: code, updatedAt: now, updatedBy: operator },
      });
    this.logger.log(`软件授权申请审批定义已创建：${code}`);
    return code;
  }

  // ---------- 实例发起 ----------

  /** 组装创建实例的 form 控件值（JSON 字符串）。 */
  private instanceForm(values: LicenseFormValues, applyUserOpenId: string): string {
    return JSON.stringify([
      { id: CONTROL_IDS.licenseCode, type: 'input', value: values.licenseCode },
      { id: CONTROL_IDS.applyType, type: 'radioV2', value: values.applyTypeName },
      { id: CONTROL_IDS.softwareType, type: 'input', value: values.softwareTypeName },
      { id: CONTROL_IDS.proName, type: 'input', value: values.proName },
      { id: CONTROL_IDS.subsystem, type: 'input', value: values.subsystemName },
      { id: CONTROL_IDS.parkCode, type: 'input', value: values.parkCode },
      { id: CONTROL_IDS.applyUser, type: 'contact', value: { open_ids: applyUserOpenId ? [applyUserOpenId] : [] } },
      { id: CONTROL_IDS.remark, type: 'textarea', value: values.remark },
    ]);
  }

  /**
   * 发起飞书审批实例。
   * @returns instance_code，供 license.controller 写回 dly_license_apply。
   */
  async createInstance(
    applyId: string,
    values: LicenseFormValues,
    applyUserOpenId: string,
    applyUserName: string,
    applyUserId: string,
  ): Promise<string> {
    const approvalCode = await this.ensureApprovalDefinition();
    const approverRows = await this.approvers();
    const grouped = new Map<number, string[]>();
    for (const approver of approverRows) {
      const list = grouped.get(approver.level) ?? [];
      list.push(approver.approverOpenId);
      grouped.set(approver.level, list);
    }
    const levels = [...grouped.keys()].sort((a, b) => a - b);
    const result = await callLarkJson<{ code?: number; data?: { instance_code?: string } }>(
      { operation: 'approval.v4.instance.create', requiredScopes: ['approval:instance'] },
      (client) =>
        client.approval.v4.instance.create({
          data: {
            approval_code: approvalCode,
            open_id: applyUserOpenId || undefined,
            user_id: applyUserOpenId ? undefined : applyUserId,
            form: this.instanceForm(values, applyUserOpenId),
            // node_approver_open_id_list 按「节点自定义 key」覆盖定义态审批人为最新配置。
            node_approver_open_id_list: levels.map((level) => ({
              key: `nodeApprover${level}`,
              value: grouped.get(level) ?? [],
            })),
          },
        }),
    );
    const instanceCode = result.data?.instance_code;
    if (!instanceCode) throw new ConflictException('飞书审批实例已创建但未返回 instance_code');
    await this.db
      .update(licenseApply)
      .set({
        feishuInstanceCode: instanceCode,
        feishuStatus: 'PENDING',
        applyStatus: 1,
        auditStatus: 1,
        updatedAt: new Date(),
        updatedBy: applyUserId,
      })
      .where(eq(licenseApply.id, applyId));
    await this.appendLog(applyId, 'launch', '发起审批', applyUserName, '飞书审批已发起，等待业务审核');
    this.logger.log(`软件授权审批实例已发起：${instanceCode}（apply=${applyId}）`);
    return instanceCode;
  }

  // ---------- 状态同步 ----------

  /** 拉取单个实例最新状态并回写本地状态机；返回是否发生变更。 */
  async syncInstance(applyId: string): Promise<{ changed: boolean; status: string }> {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (!row.feishuInstanceCode) return { changed: false, status: 'not_launched' };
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
    if (!status || status === row.feishuStatus) return { changed: false, status };
    const now = new Date();
    // 飞书 instance_status：PENDING/APPROVED/REJECTED/CANCELED/DELETED/TERMINATED
    const patch: Partial<typeof licenseApply.$inferInsert> = { feishuStatus: status, updatedAt: now };
    let action = 'sync';
    let nodeName = '飞书审批';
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
    await this.db.update(licenseApply).set(patch).where(eq(licenseApply.id, applyId));
    await this.appendLog(applyId, action, nodeName, '飞书审批系统', opinion);
    return { changed: true, status };
  }

  /** 批量同步审批中的申请（定时任务用）。 */
  async syncPending(batch = 50): Promise<number> {
    const rows = await this.db
      .select({ id: licenseApply.id })
      .from(licenseApply)
      .where(and(eq(licenseApply.applyStatus, 1), sql`${licenseApply.feishuInstanceCode} IS NOT NULL`))
      .limit(batch);
    let changed = 0;
    for (const row of rows) {
      try {
        const result = await this.syncInstance(row.id);
        if (result.changed) changed += 1;
      } catch (error: unknown) {
        // 单条失败不阻断批次；失败详情由 lark-openapi 统一输出脱敏日志。
        this.logger.warn(`同步授权审批状态失败：apply=${row.id}，将在下轮重试`);
      }
    }
    return changed;
  }

  /** 撤回：调飞书作废实例并回写本地状态。 */
  async cancelInstance(applyId: string, operatorName: string, operatorId: string): Promise<void> {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (row.applyStatus !== 1 || !row.feishuInstanceCode)
      throw new ConflictException('仅审批中的申请可以撤回');
    const approvalCode = await this.cachedApprovalCode();
    await callLarkJson<{ code?: number }>(
      { operation: 'approval.v4.instance.cancel', requiredScopes: ['approval:instance'] },
      (client) =>
        client.approval.v4.instance.cancel({
          data: {
            approval_code: approvalCode || row.feishuInstanceCode,
            instance_code: row.feishuInstanceCode as string,
            user_id: operatorId,
          },
        }),
    );
    await this.db
      .update(licenseApply)
      .set({ applyStatus: 6, auditStatus: 0, feishuStatus: 'CANCELED', updatedAt: new Date(), updatedBy: operatorId })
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
    } catch (error: unknown) {
      this.logger.warn(`写入授权流程日志失败：apply=${applyId} action=${action}`);
    }
  }
}
