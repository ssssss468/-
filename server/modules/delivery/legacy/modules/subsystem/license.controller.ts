import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Inject,
  ConflictException,
  BadRequestException,
  Query,
} from '@nestjs/common';
import { NeedLogin, CanRole, DRIZZLE_DATABASE } from '@lark-apaas/fullstack-nestjs-core';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, desc, eq, ilike, sql } from 'drizzle-orm';
import { licenseApply, licenseFlowLog } from '../../database/schema';
import { LicenseApprovalService } from './license-approval.service';
import type { LicenseApprovalSubmissionContext, LicenseApprovalWidget } from './license-form-mapper';
import { licenseSubmissionError } from '@shared/delivery-source/license-validation';
import {
  LICENSE_CHANNEL_APPLY_REASONS,
  LICENSE_FUNC_FALLBACK,
  LICENSE_REG_TYPE_FALLBACK,
} from '@shared/delivery-source/license.interface';
import { licenseAttachmentsError, licenseUploadPrefix } from '@shared/delivery-source/license-attachments';
import { LicenseSubsystemSourceService } from './license-subsystem-source.service';
import { ListQueryDto } from '../../../../service-center/service-center.dto';
import { LicenseFilesService } from './license-files.service';
import { LicenseServiceCompanyService } from './license-service-company.service';

interface OperatorRequest {
  userContext: {
    userId: string;
    userName: string;
  };
}

const APPLY_TYPE_NAMES: Record<number, string> = {
  0: '常规软件授权',
  1: '特批授权',
  2: '平台功能申请',
};

/** 9527 申请状态 → 文案（0待审批 1审批中 3完成 4重新提交 5拒绝 6撤回）。 */
const APPLY_STATUS_LABEL: Record<number, string> = {
  0: '待审批',
  1: '审批中',
  3: '完成',
  4: '重新提交',
  5: '拒绝',
  6: '撤回',
};

/** dly_license_approver 层级 → 9527 audit_status 语义（1=审核中/业务，2=待财务，3=已通过）。 */
function auditStatusFromLevel(level: number): number {
  if (level <= 1) return 1;
  if (level === 2) return 2;
  return 1;
}

function licenseApprovalContext(
  source: Record<string, unknown>,
  createdAt?: Date,
): LicenseApprovalSubmissionContext {
  const channelReasonName = typeof source.channel_apply_reason === 'string'
    ? source.channel_apply_reason
    : LICENSE_CHANNEL_APPLY_REASONS.find(option => option.value === Number(source.channel_apply_reason))?.label;
  const channelAdjustReasonName = typeof source.channel_adjust_reason === 'string'
    ? source.channel_adjust_reason
    : LICENSE_CHANNEL_APPLY_REASONS.find(option => option.value === Number(source.channel_adjust_reason))?.label;
  const file = Array.isArray(source.file_list)
    ? (source.file_list as Array<{ url?: unknown }>).find(item => item && typeof item.url === 'string' && item.url.trim())
    : undefined;
  const departments = Array.isArray(source.applicant_departments)
    ? (source.applicant_departments as Array<{ larkDepartmentID?: unknown }>)
      .map(item => String(item?.larkDepartmentID ?? '').trim())
      .filter(Boolean)
    : typeof (source.applicant_departments as { larkDepartmentID?: unknown } | undefined)?.larkDepartmentID === 'string'
      ? [(source.applicant_departments as { larkDepartmentID: string }).larkDepartmentID]
      : [];
  return {
    fields: {
      service_company: source.service_company,
      contract_code: source.contract_code,
      contract_customer: source.contract_customer,
      contract_pro_name: source.contract_pro_name,
      contract_seller: source.contract_seller,
      seller_user: source.seller_user,
      related_project_name: source.related_project_name,
      check_func: source.check_func,
      channel_apply_reason_name: channelReasonName,
      channel_adjust_reason_name: channelAdjustReasonName,
      programs_type: source.programs_type,
      time_range: source.time_range,
      applicant_unit_name: source.applicant_unit_name,
      dealer_name: source.dealer_name,
      apply_user_phone: source.applicant_contact,
      authorization_description: source.authorization_description,
      develop_environment: source.develop_environment,
      project_cooperation_mode_name: source.project_cooperation_mode,
      meets_ten_parks_name: source.meets_ten_parks,
      confirmed_open_name: source.confirmed_open,
      apply_file_link: file?.url,
      erp_order_rows: source.erp_order_rows ?? source.erp_order_list,
      channel_rows: source.channel_rows ?? source.channel_result,
      created_at: createdAt?.toISOString(),
    },
    contacts: {
      日常跟进人员: source.follow_up_contact_ids,
      业务员: source.salesman_contact_ids,
    },
    departments: {
      部门: { open_ids: departments },
    },
  };
}

function publicApprovalWidgets(widgets: LicenseApprovalWidget[]): LicenseApprovalWidget[] {
  return widgets.map(widget => ({
    id: widget.id,
    name: widget.name,
    type: widget.type,
    required: widget.required,
    visible: widget.visible,
    option: Array.isArray(widget.option) ? widget.option : undefined,
    children: widget.children ? publicApprovalWidgets(widget.children) : undefined,
  }));
}

/**
 * 软件授权申请：本地库（dly_license_apply）+ 飞书审批闭环。
 * 创建申请 → 落库（编号 L+yyyyMMdd+3位序号）→ 自动发起飞书审批 →
 * 审批人在飞书里处理 → 定时同步回写 apply_status/audit_status → 进度/详情读本地。
 */
@Controller('api/delivery-migrated/software-licenses')
@NeedLogin()
export class LicenseController {
  private syncTimer?: ReturnType<typeof setInterval>;
  private syncing = false;

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly approval: LicenseApprovalService,
    private readonly subsystemSource: LicenseSubsystemSourceService,
    private readonly files: LicenseFilesService,
    private readonly serviceCompanyDirectory: LicenseServiceCompanyService,
  ) {}

  onModuleInit() {
    // 与既有 delivery 服务一致：启动即同步，之后每 5 分钟一轮；unref 不阻塞退出。
    this.syncTimer = setInterval(() => {
      if (this.syncing) return;
      this.syncing = true;
      void this.approval.syncPending().catch(() => undefined).finally(() => {
        this.syncing = false;
      });
    }, 300000);
    this.syncTimer.unref();
  }

  onModuleDestroy() {
    if (this.syncTimer) clearInterval(this.syncTimer);
  }

  @CanRole(['aiservice_admin'])
  @Get('configuration')
  async configuration() {
    const approvalTypes = await Promise.all([0, 1, 2, 3].map(async applyType => ({
      applyType,
      configured: Boolean((await this.approval.approvalCodeFor(applyType)).trim()),
    })));
    const writesEnabled = approvalTypes.some(item => item.applyType < 3 && item.configured);
    return {
      readConfigured: true,
      writesEnabled,
      approvalTypes,
      message: writesEnabled
        ? '部分申请类型已配置审批流程，提交时仍需校验实际流程与权限。审批结果与外部授权开通结果分别核验。'
        : '尚未配置可提交申请的审批流程。已有申请仍可查看，请先完成对应流程配置与权限核验。',
    };
  }

  @CanRole(['aiservice_admin'])
  @Get('upload-context')
  uploadContext(@Req() req: OperatorRequest) {
    return { prefix: licenseUploadPrefix(req.userContext.userId) };
  }

  @CanRole(['aiservice_admin'])
  @Get('subsystems')
  subsystemOptions(@Query() query: ListQueryDto) {
    return this.subsystemSource.list(query);
  }

  @CanRole(['aiservice_admin'])
  @Get('service-companies')
  serviceCompanies() {
    return this.serviceCompanyDirectory.list();
  }

  @CanRole(['aiservice_admin'])
  @Get('approval-options')
  async approvalOptions(@Query() query: { apply_type?: string }) {
    const applyType = Number(query.apply_type);
    if (![0, 1, 2].includes(applyType)) throw new BadRequestException('请选择申请类型');
    return {
      applyType,
      widgets: publicApprovalWidgets(await this.approval.definitionOptionsFor(applyType)),
    };
  }

  /** 创建下拉字典（9527 get_select_option 本地化；申请类型/软件类型静态枚举）。 */
  @CanRole(['aiservice_admin'])
  @Post('options')
  options() {
    return {
      data: {
        apply_type: ['常规软件授权', '特批授权', '平台功能申请'],
        resign_source: ['工程调试', '内部注册', '质保内注册'],
        software_type: [
          { id: 0, name: 'ACMS' },
          { id: 1, name: 'MPGS' },
          { id: 2, name: 'MQTT / 嵌入式' },
          { id: 3, name: '智泊云' },
          { id: 4, name: 'PGS' },
          { id: 5, name: 'P600' },
          { id: 6, name: 'P500' },
        ],
        resign_type: ['首次注册', '延期', '变更', '特殊注册'],
        func_list: LICENSE_FUNC_FALLBACK,
        is_dealer: false,
      },
    };
  }

  /** 列表：dly_license_apply 本地分页 + 9527 兼容字段（apply_status_code/audit_status/handel）。 */
  @CanRole(['aiservice_admin'])
  @Post('list')
  async list(
    @Body()
    body: {
      page?: number;
      page_size?: number;
      park_code?: string;
      pro_name?: string;
      license_code?: string;
      apply_type?: number;
      apply_status?: number;
      create_time?: string[];
    },
  ) {
    const page = Math.max(1, Number(body?.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(body?.page_size) || 50));
    const conditions = [];
    if (body?.park_code) conditions.push(ilike(licenseApply.parkCode, `%${body.park_code}%`));
    if (body?.pro_name) conditions.push(ilike(licenseApply.proName, `%${body.pro_name}%`));
    if (body?.license_code) conditions.push(ilike(licenseApply.licenseCode, `%${body.license_code}%`));
    if (body?.apply_type !== undefined && body?.apply_type !== null && body.apply_type !== -1)
      conditions.push(eq(licenseApply.applyTypeCode, body.apply_type));
    if (body?.apply_status !== undefined && body?.apply_status !== null && body.apply_status !== -1)
      conditions.push(eq(licenseApply.applyStatus, body.apply_status));
    if (Array.isArray(body?.create_time) && body.create_time.length === 2) {
      const from = new Date(`${body.create_time[0]}T00:00:00`);
      const to = new Date(`${body.create_time[1]}T23:59:59`);
      if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()))
        conditions.push(and(sql`${licenseApply.createdAt} >= ${from}`, sql`${licenseApply.createdAt} <= ${to}`));
    }
    const where = conditions.length ? and(...conditions) : undefined;
    const rows = await this.db
      .select()
      .from(licenseApply)
      .where(where)
      .orderBy(desc(licenseApply.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(licenseApply)
      .where(where);
    return {
      code: 0,
      data: {
        items: rows.map((row) => this.toListItem(row)),
        total: count,
      },
    };
  }

  /** 详情：本地 payload 原样透传 + 状态机字段 + 流转意见（dly_license_flow_log）。 */
  @CanRole(['aiservice_admin'])
  @Post('detail')
  async detail(@Body() body: { id?: string }) {
    if (!body?.id) throw new BadRequestException('缺少申请 ID');
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, body.id));
    if (!row) throw new BadRequestException('授权申请不存在');
    const logs = await this.db
      .select()
      .from(licenseFlowLog)
      .where(eq(licenseFlowLog.applyId, row.id))
      .orderBy(asc(licenseFlowLog.occurredAt));
    const payload = (row.applyPayload ?? {}) as Record<string, unknown>;
    return {
      code: 0,
      data: {
        license_data: {
          ...payload,
          id: row.id,
          license_code: row.licenseCode,
          project_name: row.proName,
          apply_type: APPLY_TYPE_NAMES[row.applyTypeCode] ?? row.applyTypeCode,
          apply_type_code: row.applyTypeCode,
          software_type_code: row.softwareTypeCode,
          apply_user: row.applyUser ? this.userLabel(row.applyUser) : '',
          apply_time: row.createdAt ? row.createdAt.toISOString() : '',
          apply_status: APPLY_STATUS_LABEL[row.applyStatus] ?? row.applyStatus,
          apply_status_code: row.applyStatus,
          audit_status: row.auditStatus,
          remark: row.remark ?? payload.remark ?? '',
          pro_service_company: payload.service_company ?? payload.pro_service_company ?? '',
          contract_no: payload.contract_code ?? payload.contract_no ?? '',
          mac: payload.mac_addr ?? payload.mac ?? '',
          reg_type: row.applyTypeCode === 1 ? '特殊注册'
            : payload.resign_type === undefined || payload.resign_type === null || payload.resign_type === ''
              ? payload.reg_type ?? ''
              : LICENSE_REG_TYPE_FALLBACK[Number(payload.resign_type)] ?? payload.reg_type ?? '',
          activation_code: row.activationCode ?? payload.activation_code ?? '',
          launch_time: row.launchTime ? [row.launchTime] : payload.launch_time,
          handel_license_status: row.applyStatus !== 1,
          feishu_flow_id: row.feishuInstanceCode ?? null,
          examine_opinion_list: logs.map((log) => `${log.operatorName}（${log.nodeName}）：${log.opinion ?? ''}`),
        },
      },
    };
  }

  /** 进度：dly_license_flow_log 时间线（9527 list_data 形状）。 */
  @CanRole(['aiservice_admin'])
  @Post('progress')
  async progress(@Body() body: { apply_id?: string }) {
    if (!body?.apply_id) throw new BadRequestException('缺少申请 ID');
    const logs = await this.db
      .select()
      .from(licenseFlowLog)
      .where(eq(licenseFlowLog.applyId, body.apply_id))
      .orderBy(asc(licenseFlowLog.occurredAt));
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, body.apply_id));
    const listData = [
      ...(row
        ? [
            {
              title: `提交申请（${row.licenseCode}）`,
              description: row.createdAt ? row.createdAt.toISOString().slice(0, 19).replace('T', ' ') : '',
            },
          ]
        : []),
      ...logs.map((log) => ({
        title: `${log.nodeName} · ${log.action}`,
        description: `${log.operatorName} ${log.opinion ?? ''} ${log.occurredAt ? log.occurredAt.toISOString().slice(0, 19).replace('T', ' ') : ''}`.trim(),
      })),
    ];
    return { code: 0, data: { list_data: listData, has_next: false } };
  }

  /**
   * 提交申请（写入）：校验 → 落库（L+yyyyMMdd+3位序号）→ 自动发起飞书审批。
   * 与 9527 submit_apply 不同：数据不再走 9527，全部落本地库并由飞书审批驱动状态。
   */
  @CanRole(['aiservice_admin'])
  @Post('submit')
  async submit(@Body() body: Record<string, unknown>, @Req() req: OperatorRequest) {
    const validationError = licenseSubmissionError(body ?? {});
    if (validationError) throw new BadRequestException(validationError);
    const userId = req.userContext.userId;
    await this.serviceCompanyDirectory.validateSelected(body.service_company);
    const attachmentError = licenseAttachmentsError(body.file_list, licenseUploadPrefix(userId));
    if (attachmentError) throw new BadRequestException(attachmentError);
    const verifiedFiles = await this.files.verify(body.file_list, userId);
    if (verifiedFiles) body = { ...body, file_list: verifiedFiles };
    const userName = req.userContext.userName || '';
    const source = await this.subsystemSource.resolve(body);
    body = source.payload;
    const applyType = Number(body.apply_type);
    if (!Number.isInteger(applyType) || applyType < 0 || applyType > 2)
      throw new BadRequestException('请选择申请类型');
    const proName = String(body.pro_name ?? '').trim();
    if (!proName) throw new BadRequestException('请输入子系统名称');
    const licenseCode = await this.nextLicenseCode();
    const now = new Date();
    const [created] = await this.db
      .insert(licenseApply)
      .values({
        licenseCode,
        applyTypeCode: applyType,
        softwareTypeCode:
          body.software_type === undefined || body.software_type === null || body.software_type === ''
            ? null
            : Number(body.software_type),
        proName,
        subsystemId: source.legacyId,
        parkCode: body.park_code ? String(body.park_code) : null,
        applyUser: userId,
        applyPayload: body,
        formSummary: this.formSummary(body, proName),
        applyStatus: 0,
        auditStatus: 0,
        remark: body.remark ? String(body.remark) : null,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    // 发起飞书审批失败不回滚落库（申请单保留，可重试发起）。
    try {
      await this.approval.createInstance(
        created.id,
        applyType,
        {
          licenseCode,
          applyTypeName: APPLY_TYPE_NAMES[applyType] ?? String(applyType),
          softwareTypeName: this.softwareTypeName(created.softwareTypeCode),
          proName,
          subsystemName: proName,
          parkCode: created.parkCode ?? '',
          applyUserName: userName,
          remark: created.remark ?? '',
        },
        userId,
        userName,
        licenseApprovalContext(body, now),
      );
    } catch (error) {
      const reason =
        error instanceof ConflictException || error instanceof BadRequestException
          ? (error as Error).message
          : '飞书审批发起失败，可在列表中重新发起';
      await this.approval.appendLog(created.id, 'launch_failed', '发起审批', userName, reason);
      throw new ConflictException(`申请已保存（编号 ${licenseCode}），但审批发起失败：${reason}`);
    }
    return { code: 0, data: { id: created.id, license_code: licenseCode } };
  }

  /** 重新发起审批：仅 applyStatus ∈ {0,5,6} 且无进行中实例的申请可重试。 */
  @CanRole(['aiservice_admin'])
  @Post('relaunch')
  async relaunch(@Body() body: { id?: string }, @Req() req: OperatorRequest) {
    const userId = req.userContext.userId;
    const userName = req.userContext.userName || '';
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, body?.id ?? ''));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (![0, 5, 6].includes(row.applyStatus)) throw new ConflictException('当前状态不可重新发起审批');
    const payload = (row.applyPayload ?? {}) as Record<string, unknown>;
    const historicalCompany = String(payload.service_company ?? '').trim() ||
      String(payload.pro_service_company ?? '').trim();
    await this.serviceCompanyDirectory.validateSelected(historicalCompany);
    await this.approval.createInstance(
      row.id,
      row.applyTypeCode,
      {
        licenseCode: row.licenseCode,
        applyTypeName: APPLY_TYPE_NAMES[row.applyTypeCode] ?? String(row.applyTypeCode),
        softwareTypeName: this.softwareTypeName(row.softwareTypeCode),
        proName: row.proName,
        subsystemName: row.proName,
        parkCode: row.parkCode ?? '',
        applyUserName: userName,
        remark: row.remark ?? '',
      },
      userId,
      userName,
      licenseApprovalContext(payload, row.createdAt ?? undefined),
    );
    return { code: 0, data: { id: row.id } };
  }

  /** 撤回：飞书作废实例 + 本地状态回写（仅审批中）。 */
  @CanRole(['aiservice_admin'])
  @Post('cancel')
  async cancel(@Body() body: { id?: string }, @Req() req: OperatorRequest) {
    await this.approval.cancelInstance(
      body?.id ?? '',
      req.userContext.userName || '',
      req.userContext.userId,
    );
    return { code: 0, data: { id: body?.id ?? '' } };
  }

  /** 审核操作（9527 audit_operation 兼容端点，本地状态机版）。 */
  @CanRole(['aiservice_admin'])
  @Post('audit')
  async audit(
    @Body()
    body: { id?: string; is_agree?: boolean; remark?: string; launch_time?: string[] },
    @Req() req: OperatorRequest,
  ) {
    const userId = req.userContext.userId;
    const userName = req.userContext.userName || '';
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, body?.id ?? ''));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (row.applyStatus !== 1) throw new ConflictException('仅审批中的申请可以审核操作');
    // 新链路审核统一在飞书完成；本地 audit 端点保留给平台功能申请等未接飞书的类型兜底。
    await this.db
      .update(licenseApply)
      .set(
        body.is_agree
          ? {
              applyStatus: 3,
              auditStatus: 3,
              launchTime: Array.isArray(body.launch_time) ? body.launch_time.join('~') : row.launchTime,
              updatedAt: new Date(),
              updatedBy: userId,
            }
          : { applyStatus: 5, auditStatus: 0, updatedAt: new Date(), updatedBy: userId },
      )
      .where(eq(licenseApply.id, row.id));
    await this.approval.appendLog(
      row.id,
      body.is_agree ? 'approved' : 'rejected',
      '本地审核',
      userName,
      body.remark || (body.is_agree ? '审核通过' : '审核退回'),
    );
    return { code: 0, data: { id: row.id } };
  }

  // ---------- 内部 ----------

  private toListItem(row: typeof licenseApply.$inferSelect) {
    const payload = (row.applyPayload ?? {}) as Record<string, unknown>;
    return {
      id: row.id,
      license_code: row.licenseCode,
      project_name: row.proName,
      apply_type: APPLY_TYPE_NAMES[row.applyTypeCode] ?? String(row.applyTypeCode),
      apply_type_code: row.applyTypeCode,
      software_type_code: row.softwareTypeCode,
      apply_user: row.applyUser ? this.userLabel(row.applyUser) : '',
      apply_time: row.createdAt ? row.createdAt.toISOString() : '',
      remark: row.remark ?? payload.remark ?? '',
      apply_status: APPLY_STATUS_LABEL[row.applyStatus] ?? String(row.applyStatus),
      apply_status_code: row.applyStatus,
      audit_status: row.auditStatus,
      handel_license_status: row.applyStatus !== 1,
      feishu_flow_id: row.feishuInstanceCode ?? null,
    };
  }

  private userLabel(value: unknown): string {
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return String(record.name ?? record.user_id ?? record.id ?? '');
    }
    return String(value ?? '');
  }

  /** 编号：L + yyyyMMdd + 3位当日序号（9527 规则）。 */
  private async nextLicenseCode(): Promise<string> {
    const today = new Date();
    const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const prefix = `L${stamp}`;
    const [row] = await this.db
      .select({ licenseCode: licenseApply.licenseCode })
      .from(licenseApply)
      .where(sql`${licenseApply.licenseCode} LIKE ${prefix + '%'}`)
      .orderBy(desc(licenseApply.licenseCode))
      .limit(1);
    const lastSeq = row ? Number(row.licenseCode.slice(prefix.length)) : 0;
    const seq = Number.isFinite(lastSeq) ? lastSeq + 1 : 1;
    return `${prefix}${String(seq).padStart(3, '0')}`;
  }

  private softwareTypeName(code: number | null): string {
    const names: Record<number, string> = {
      0: 'ACMS',
      1: 'MPGS',
      2: 'MQTT/嵌入式',
      3: '智泊云',
      4: 'PGS',
      5: 'P600',
      6: 'P500',
      7: '智汇云',
      8: '云门禁',
      9: 'RPMS',
      10: '定制固件三方系统',
      11: 'TCP对接三方系统',
      12: 'SDK对接三方系统',
      13: '本地门禁',
      14: '全域管理平台',
      15: '城市诱导',
      16: '充电平台',
    };
    return code === null ? '' : names[code] ?? '';
  }

  private formSummary(body: Record<string, unknown>, proName: string): string {
    const parts = [
      body.apply_type !== undefined ? `申请类型：${APPLY_TYPE_NAMES[Number(body.apply_type)] ?? body.apply_type}` : '',
      body.software_type !== undefined ? `软件类型：${this.softwareTypeName(Number(body.software_type))}` : '',
      `子系统：${proName}`,
      body.park_code ? `车场：${String(body.park_code)}` : '',
      body.remark ? `备注：${String(body.remark)}` : '',
    ];
    return parts.filter(Boolean).join('；');
  }
}
