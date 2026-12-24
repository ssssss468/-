import { LicenseMaterialsService } from './license-materials.service';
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
  Optional,
} from '@nestjs/common';
import { NeedLogin, CanRole, DRIZZLE_DATABASE } from '@lark-apaas/fullstack-nestjs-core';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { licenseApply, licenseFlowLog, staff } from '../../database/schema';
import { LicenseApprovalService } from './license-approval.service';
import { LicenseParkCodeBackfillService } from './license-parkcode-backfill.service';
import { licenseSubmissionError, needsCloudChannels } from '@shared/delivery-source/license-validation';
import { LICENSE_REG_TYPE_FALLBACK, LICENSE_SOFTWARE_TYPE_KNOWN, isLicenseApprovalStatus, licenseChannelsVisible } from '@shared/delivery-source/license.interface';
import { licenseAttachmentsError, licenseUploadPrefix } from '@shared/delivery-source/license-attachments';
import { LicenseSubsystemSourceService } from './license-subsystem-source.service';
import { ListQueryDto } from '../../../../service-center/service-center.dto';
import { LicenseFilesService } from './license-files.service';
import { LicenseInputSourceService } from './license-input-source.service';
import { LicenseCloudChannelService } from './license-cloud-channel.service';
import { LicenseApplicantDirectoryService } from './license-applicant-directory.service';
import {
  licenseAuthorizationError,
  type LicenseAuthorizationChannel,
  type LicenseAuthorizationResult,
} from '@shared/delivery-source/license-authorization';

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
  3: '开放平台接口申请',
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

function licenseDateBoundary(value: unknown): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new BadRequestException('申请时间必须使用YYYY-MM-DD格式');
  const calendarDate = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== value)
    throw new BadRequestException('申请时间包含无效日期');
  return new Date(`${value}T00:00:00+08:00`);
}

/** dly_license_approver 层级 → 9527 audit_status 语义（1=审核中/业务，2=待财务，3=已通过）。 */
function auditStatusFromLevel(level: number): number {
  if (level <= 1) return 1;
  if (level === 2) return 2;
  return 1;
}

/**
 * 软件授权申请：本地库（dly_license_apply）+ 飞书审批闭环。
 * 创建申请 → 落库（编号 L+yyyyMMdd+3位序号）→ 自动发起飞书审批 →
 * 审批人在飞书里处理 → 定时同步回写 apply_status/audit_status → 进度/详情读本地。
 */
@Controller(['api/delivery-migrated/software-licenses', 'openapi/employee/delivery-migrated/software-licenses'])
@NeedLogin()
export class LicenseController {
  private syncTimer?: ReturnType<typeof setInterval>;
  private syncing = false;

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly approval: LicenseApprovalService,
    private readonly subsystemSource: LicenseSubsystemSourceService,
    private readonly files: LicenseFilesService,
    private readonly inputSource: LicenseInputSourceService,
    private readonly applicantDirectory: LicenseApplicantDirectoryService,
    @Optional() private readonly cloudChannels?: LicenseCloudChannelService,
    @Optional() private readonly parkCodes?: LicenseParkCodeBackfillService,
    @Optional() private readonly materials?: LicenseMaterialsService,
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
    const writesEnabled = approvalTypes.some(item => item.configured);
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
  @Get('subsystem-context')
  context(@Query('subsystem_id') id: string) { return this.subsystemSource.context(id); }

  @CanRole(['aiservice_admin'])
  @Post('open-application')
  openApplication() {
    if (!this.materials) throw new ConflictException('开放平台服务尚未就绪');
    return this.materials.openApplication();
  }

  @CanRole(['aiservice_admin'])
  @Post('erp-orders')
  async orders(@Body() body: Record<string, unknown>) {
    if (!this.materials || !Array.isArray(body.check_func) || Number(body.software_type) !== 7) throw new BadRequestException('请选择智汇云付费功能');
    const source = await this.subsystemSource.resolve(body);
    if (!source.payload.park_code) throw new BadRequestException('获取ERP明细需要正式车场编码');
    const contract = await this.subsystemSource.contractFields(String(body.subsystem_id), String(body.contract_code ?? ''));
    return this.materials.orders(contract.contract_code, body.check_func);
  }

  @CanRole(['aiservice_admin'])
  @Get('cloud-channels')
  async cloudChannelOptions(@Query('subsystem_id') subsystemId: string, @Query('software_type') softwareType: string) {
    if (![0, 3, 7].includes(Number(softwareType))) throw new BadRequestException('软件类型与云通道适用范围不一致');
    const source = await this.subsystemSource.resolve({
      subsystem_id: subsystemId, subsystem_ref: { source: 'base', id: subsystemId }, software_type: Number(softwareType),
    });
    if (!this.cloudChannels) throw new ConflictException('云车场通道读取服务尚未就绪');
    return this.cloudChannels.list(source.payload.park_code);
  }

  @CanRole(['aiservice_admin'])
  @Get('channels')
  async channelOptions(@Query('subsystem_id') subsystemId: string, @Query('software_type') softwareType: string) {
    const source = await this.subsystemSource.resolve({
      subsystem_id: subsystemId, subsystem_ref: { source: 'base', id: subsystemId }, software_type: Number(softwareType),
    });
    if (!this.cloudChannels) throw new ConflictException('申请通道读取服务尚未就绪');
    return this.cloudChannels.list(source.payload.park_code);
  }
  @CanRole(['aiservice_admin'])
  @Get('approval-fields')
  approvalFields(@Query('apply_type') type: string) {
    const applyType = Number(type);
    if (!Number.isInteger(applyType) || applyType < 0 || applyType > 3)
      throw new BadRequestException('请选择申请类型');
    return this.approval.definitionFields(applyType);
  }

  @CanRole(['aiservice_admin'])
  @Get('approval-options')
  async approvalOptions(@Query('apply_type') type: string) {
    const definition = await this.approvalFields(type);
    return {
      applyType: Number(type),
      widgets: definition.fields.map(field => ({
        ...field,
        option: field.options,
        display_condition: field.displayCondition,
      })),
    };
  }

  @CanRole(['aiservice_admin'])
  @Get('service-companies')
  async serviceCompanies() {
    const directory = await this.inputSource.companyOptions();
    return { items: directory.items, ...directory.source };
  }

  @CanRole(['aiservice_admin'])
  @Post('approval-preflight')
  async approvalPreflight(@Body() body: Record<string, unknown>, @Req() req: OperatorRequest) {
    const applyType = Number(body?.apply_type);
    if (!Number.isInteger(applyType) || applyType < 0 || applyType > 3)
      throw new BadRequestException('请选择申请类型');
    const payload = this.applicationPayload(applyType === 1 && await this.inputSource.isDealer(req.userContext.userId)
      ? { ...body, valid_days: 30 } : body);
    const attachmentError = licenseAttachmentsError(payload.file_list, licenseUploadPrefix(req.userContext.userId));
    if (attachmentError) throw new BadRequestException(attachmentError);
    const verifiedFiles = await this.files.verify(payload.file_list, req.userContext.userId);
    if (applyType !== 3) payload.service_company = await this.inputSource.resolveServiceCompany(payload.service_company);
    const source = await this.checkedSources({ ...payload, ...(verifiedFiles ? { file_list: verifiedFiles } : {}) });
    const enriched = await this.withApplicantDirectory(source.payload, req.userContext.userId, req.userContext.userName || '');
    return this.approval.preflight(applyType, enriched, {
      applyUserName: req.userContext.userName || '',
      applicantUserId: req.userContext.userId,
      softwareTypeName: this.softwareTypeName(Number(body.software_type)),
    });
  }

  @CanRole(['aiservice_admin'])
  @Post('approval-directory')
  approvalDirectory(@Body() body: { kind: 'user' | 'department'; query: string }) {
    return this.inputSource.approvalDirectory(body.kind, body.query);
  }

  /** 创建下拉字典（9527 get_select_option 本地化；申请类型/软件类型静态枚举）。 */
  @CanRole(['aiservice_admin'])
  @Post('options')
  async options(@Body() body?: { refresh?: boolean; dictionaryOnly?: boolean; apply_type?: number }, @Req() req?: OperatorRequest) {
    const [companies, dictionary] = await Promise.all([
      body?.dictionaryOnly ? { items: [], source: undefined } : this.inputSource.companyOptions(body?.refresh === true),
      this.inputSource.approvalOptions(),
    ]);
    return {
      data: {
        apply_type: ['常规软件授权', '特批授权', '平台功能申请', '开放平台接口申请'],
        resign_source: ['工程调试', '内部注册', '质保内注册'],
        software_type: dictionary.software_type,
        resign_type: ['首次注册', '延期', '变更', '特殊注册'],
        func_list: dictionary.func_list,
        service_company: companies.items,
        service_company_source: companies.source,
        is_dealer: req && body?.apply_type === 1 ? await this.inputSource.isDealer(req.userContext.userId) : false,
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
      keyword?: string;
      apply_type?: number | number[];
      apply_status?: number;
      feishu_status?: string;
      apply_user?: string;
      update_time?: string[];
      create_time?: string[];
    },
    @Req() req?: OperatorRequest,
  ) {
    const page = Math.max(1, Number(body?.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(body?.page_size) || 50));
    const conditions = [];
    if (body?.park_code) conditions.push(ilike(licenseApply.parkCode, `%${body.park_code}%`));
    if (body?.pro_name) conditions.push(ilike(licenseApply.proName, `%${body.pro_name}%`));
    if (body?.license_code) conditions.push(ilike(licenseApply.licenseCode, `%${body.license_code}%`));
    const keyword = body?.keyword?.trim();
    if (keyword) conditions.push(or(
      ilike(licenseApply.proName, `%${keyword}%`),
      ilike(licenseApply.licenseCode, `%${keyword}%`),
    )!);
    const rawApplyTypes = Array.isArray(body?.apply_type)
      ? body.apply_type
      : body?.apply_type === undefined || body?.apply_type === null ? [] : [body.apply_type];
    const applyTypes = rawApplyTypes
      .map(Number)
      .filter(value => Number.isInteger(value) && value >= 0 && value <= 4);
    if (applyTypes.length)
      conditions.push(inArray(licenseApply.applyTypeCode, applyTypes));
    if (body?.apply_status !== undefined && body?.apply_status !== null && body.apply_status !== -1)
      conditions.push(eq(licenseApply.applyStatus, body.apply_status));
    if (body?.feishu_status) {
      if (!isLicenseApprovalStatus(body.feishu_status))
        throw new BadRequestException('审批状态不合法');
      conditions.push(eq(licenseApply.feishuStatus, body.feishu_status));
    }
    const applicant = body?.apply_user?.trim();
    if (applicant) {
      const pattern = `%${applicant.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(sql`(
        ${licenseApply.applyPayload}->>'applicant_name' ILIKE ${pattern}
        OR ${licenseApply.applyUser}::text ILIKE ${pattern}
        OR EXISTS (
          SELECT 1 FROM ${staff}
          WHERE ${staff.name} ILIKE ${pattern}
          AND (${licenseApply.applyUser})::text = (ROW(${staff.platformUserId})::user_profile)::text
        )
      )`);
    }
    if (body?.create_time != null && !(Array.isArray(body.create_time) && body.create_time.length === 0)) {
      if (!Array.isArray(body.create_time) || body.create_time.length !== 2)
        throw new BadRequestException('请选择完整的申请时间范围');
      const from = licenseDateBoundary(body.create_time[0]);
      const to = licenseDateBoundary(body.create_time[1]);
      if (from > to) throw new BadRequestException('申请时间结束日期不能早于开始日期');
      const endExclusive = new Date(to.getTime() + 24 * 60 * 60 * 1000);
      conditions.push(and(sql`${licenseApply.createdAt} >= ${from}`, sql`${licenseApply.createdAt} < ${endExclusive}`));
    }
    if (body?.update_time != null && !(Array.isArray(body.update_time) && body.update_time.length === 0)) {
      if (!Array.isArray(body.update_time) || body.update_time.length !== 2)
        throw new BadRequestException('请选择完整的更新时间范围');
      const from = licenseDateBoundary(body.update_time[0]);
      const to = licenseDateBoundary(body.update_time[1]);
      if (from > to) throw new BadRequestException('更新时间结束日期不能早于开始日期');
      const endExclusive = new Date(to.getTime() + 24 * 60 * 60 * 1000);
      conditions.push(and(sql`${licenseApply.updatedAt} >= ${from}`, sql`${licenseApply.updatedAt} < ${endExclusive}`));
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
        items: rows.map((row) => this.toListItem(row, req?.userContext.userId)),
        total: count,
      },
    };
  }

  @CanRole(['aiservice_admin'])
  @Post('delete')
  async remove(@Body() body: { id?: string }, @Req() req: OperatorRequest) {
    if (!body?.id) throw new BadRequestException('缺少申请 ID');
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, body.id)).limit(1);
    if (!row) throw new BadRequestException('授权申请不存在');
    if (![0, 5, 6].includes(row.applyStatus))
      throw new ConflictException('审批中或已完成的申请不能删除');
    await this.db.delete(licenseApply).where(and(
      eq(licenseApply.id, row.id),
      eq(licenseApply.applyStatus, row.applyStatus),
    ));
    return { code: 0, data: { id: row.id } };
  }

  @CanRole(['aiservice_admin'])
  @Post('history')
  async history(
    @Body()
    body: {
      id?: string;
      apply_type?: number;
      apply_status?: number;
    },
  ) {
    if (!body?.id) throw new BadRequestException('缺少申请 ID');
    const [anchor] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, body.id)).limit(1);
    if (!anchor) throw new BadRequestException('授权申请不存在');
    const payload = anchor.applyPayload as Record<string, unknown> | null;
    const reference = payload?.subsystem_ref as { source?: string; id?: string } | undefined;
    const conditions = [
      reference?.source === 'base' && reference.id
        ? sql`${licenseApply.applyPayload}->'subsystem_ref' @> ${JSON.stringify({ source: 'base', id: reference.id })}::jsonb`
        : anchor.subsystemId
          ? eq(licenseApply.subsystemId, anchor.subsystemId)
          : eq(licenseApply.id, anchor.id),
    ];
    if (body.apply_type !== undefined && body.apply_type !== null && body.apply_type !== -1)
      conditions.push(eq(licenseApply.applyTypeCode, body.apply_type));
    if (body.apply_status !== undefined && body.apply_status !== null && body.apply_status !== -1)
      conditions.push(eq(licenseApply.applyStatus, body.apply_status));
    const rows = await this.db
      .select()
      .from(licenseApply)
      .where(and(...conditions))
      .orderBy(desc(licenseApply.createdAt));
    return {
      code: 0,
      data: {
        items: rows.map(row => this.toListItem(row)),
        total: rows.length,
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
          apply_status: this.statusLabel(row),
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
          activation_code: row.activationCode ?? '',
          launch_time: row.launchTime ? row.launchTime.split('~') : [],
          authorization_result: payload.authorization_result,
          feishu_status: row.feishuStatus,
          handel_license_status: row.applyStatus === 1 && row.feishuStatus === 'APPROVED',
          submitted_park_code: payload.park_code ?? '',
          park_code: row.parkCode ?? payload.park_code ?? '',
          parkcode_backfill: this.parkCodes?.state(row) ?? payload.parkcode_backfill ?? null,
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
    const approvalProgress = await this.approval.progressNodes(body.apply_id);
    return {
      code: 0,
      data: {
        list_data: listData,
        has_next: false,
        nodes: approvalProgress.nodes,
        instance_status: approvalProgress.instanceStatus ?? null,
        approval_name: approvalProgress.approvalName ?? '',
      },
    };
  }

  /**
   * 提交申请（写入）：校验 → 落库（L+yyyyMMdd+3位序号）→ 自动发起飞书审批。
   * 与 9527 submit_apply 不同：数据不再走 9527，全部落本地库并由飞书审批驱动状态。
   */
  @CanRole(['aiservice_admin'])
  @Post('submit')
  async submit(@Body() body: Record<string, unknown>, @Req() req: OperatorRequest) {
    const requestId = String(body?.request_id ?? '').trim();
    if (requestId && !/^[a-zA-Z0-9-]{16,80}$/.test(requestId))
      throw new BadRequestException('申请请求标识无效，请重新打开申请表');
    const userId = req.userContext.userId;
    if (requestId) {
      const [existing] = await this.db.select().from(licenseApply).where(and(
        eq(licenseApply.createdBy, userId),
        sql`${licenseApply.applyPayload}->>'request_id' = ${requestId}`,
      )).limit(1);
      if (existing && existing.applyStatus !== 0) {
        if (body.id && existing.id !== String(body.id)) throw new ConflictException('请求标识对应其他申请，请重新打开原申请');
        return { code: 0, data: { id: existing.id, license_code: existing.licenseCode, reused: true } };
      }
    }
    body = this.applicationPayload(Number(body?.apply_type) === 1 && await this.inputSource.isDealer(userId)
      ? { ...body, valid_days: 30 } : body ?? {});
    const validationError = licenseSubmissionError(body);
    if (validationError) throw new BadRequestException(validationError);
    if (Number(body.apply_type) !== 3) body.service_company = await this.inputSource.resolveServiceCompany(body.service_company);
    const attachmentError = licenseAttachmentsError(body.file_list, licenseUploadPrefix(userId));
    if (attachmentError) throw new BadRequestException(attachmentError);
    const verifiedFiles = await this.files.verify(body.file_list, userId);
    if (verifiedFiles) body = { ...body, file_list: verifiedFiles };
    const userName = req.userContext.userName || '';
    const source = await this.checkedSources(body);
    body = await this.withApplicantDirectory(source.payload, userId, userName);
    const applyType = Number(body.apply_type);
    if (!Number.isInteger(applyType) || applyType < 0 || applyType > 3)
      throw new BadRequestException('请选择申请类型');
    const proName = String(body.pro_name ?? '').trim();
    if (!proName) throw new BadRequestException('请输入子系统名称');
    await this.assertApprovalPreflight(applyType, body, userName, userId);
    const softwareType = Number(body.software_type);
    const draft = {
      applyTypeCode: applyType,
      softwareTypeCode: Number.isInteger(softwareType) && softwareType >= 0 ? softwareType : null,
      proName,
      subsystemId: source.legacyId,
      parkCode: body.park_code ? String(body.park_code) : null,
      applyUser: userId,
      applyPayload: body,
      formSummary: this.formSummary(body, proName),
      applyStatus: 0,
      auditStatus: 0,
      remark: body.remark ? String(body.remark) : null,
      updatedBy: userId,
      updatedAt: new Date(),
    };
    const created = await this.db.transaction(async transaction => {
      if (body.id) {
        const id = String(body.id);
        await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`license-application:${id}`}))::text AS locked`);
        const [existing] = await transaction.select().from(licenseApply).where(eq(licenseApply.id, id)).limit(1);
        if (!existing) throw new BadRequestException('授权申请不存在');
        if ((this.ownerId(existing.applyUser) || this.ownerId(existing.createdBy)) !== userId)
          throw new ConflictException('请由原申请人修改并重新提交');
        const previous = (existing.applyPayload ?? {}) as Record<string, unknown>;
        if (requestId && previous.request_id === requestId) return existing;
        if (![5, 6].includes(existing.applyStatus))
          throw new ConflictException('仅已拒绝或已撤回的申请可以修改后重新提交');
        const [updated] = await transaction.update(licenseApply).set(draft).where(and(
          eq(licenseApply.id, id), eq(licenseApply.applyStatus, existing.applyStatus),
        )).returning();
        if (!updated) throw new ConflictException('申请状态已更新，请重新打开');
        await transaction.insert(licenseFlowLog).values({
          applyId: id,
          action: 'resubmit',
          nodeName: '修改后重提',
          operatorName: userName,
          opinion: '保留原申请编号，修改资料后重新发起审批',
        });
        return updated;
      }
      if (requestId) {
        await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`license-submit:${userId}:${requestId}`}))::text AS locked`);
        const [existing] = await transaction.select().from(licenseApply).where(and(
          eq(licenseApply.createdBy, userId),
          sql`${licenseApply.applyPayload}->>'request_id' = ${requestId}`,
        )).limit(1);
        if (existing) return existing;
      }
      await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtext('dly_license_daily_code'))::text AS locked`);
      const licenseCode = await this.nextLicenseCode(transaction);
      const [saved] = await transaction.insert(licenseApply).values({
        ...draft,
        licenseCode,
        createdBy: userId,
      }).returning();
      return saved;
    });
    const licenseCode = created.licenseCode;
    if (created.applyStatus !== 0)
      return { code: 0, data: { id: created.id, license_code: licenseCode, reused: true } };
    // 发起飞书审批失败不回滚落库（申请单保留，可重试发起）。
    try {
      await this.approval.createInstance(
        created.id,
        created.applyTypeCode,
        {
          licenseCode,
          applyTypeName: APPLY_TYPE_NAMES[created.applyTypeCode] ?? String(created.applyTypeCode),
          softwareTypeName: this.softwareTypeName(created.softwareTypeCode),
          proName: created.proName,
          subsystemName: created.proName,
          parkCode: created.parkCode ?? '',
          applyUserName: userName,
          remark: created.remark ?? '',
          payload: (created.applyPayload ?? {}) as Record<string, unknown>,
        },
        userId,
        userName,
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
    const owner = this.ownerId(row.applyUser) || this.ownerId(row.createdBy);
    if (owner !== userId) throw new ConflictException('请由原申请人重新发起审批');
    if (![0, 5, 6].includes(row.applyStatus)) throw new ConflictException('当前状态不可重新发起审批');
    const payload = (row.applyPayload ?? {}) as Record<string, unknown>;
    const attachmentError = licenseAttachmentsError(payload.file_list, licenseUploadPrefix(userId));
    if (attachmentError) throw new BadRequestException(attachmentError);
    const verifiedFiles = await this.files.verify(payload.file_list, userId);
    const relaunchPayload = row.applyTypeCode === 1 && await this.inputSource.isDealer(userId)
      ? this.applicationPayload({ ...payload, apply_type: 1, valid_days: 30 }) : payload;
    const checked = await this.checkedSources({
      ...relaunchPayload, ...(verifiedFiles ? { file_list: verifiedFiles } : {}),
      apply_type: row.applyTypeCode, software_type: row.softwareTypeCode,
      subsystem_id: payload.subsystem_id ?? row.subsystemId,
    }, row);
    const source = await this.withApplicantDirectory(checked.payload, userId, userName);
    await this.assertApprovalPreflight(row.applyTypeCode, source, userName, userId, row.licenseCode, row.createdAt);
    const updated = await this.db.update(licenseApply).set({
      applyPayload: source, parkCode: String(source.park_code ?? ''),
      proName: String(source.pro_name), updatedAt: new Date(), updatedBy: userId,
    }).where(and(
      eq(licenseApply.id, row.id), eq(licenseApply.applyStatus, row.applyStatus),
      sql`${licenseApply.feishuInstanceCode} IS NOT DISTINCT FROM ${row.feishuInstanceCode}`,
    )).returning({ id: licenseApply.id });
    if (!updated.length) throw new ConflictException('申请状态已更新，请重新打开');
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
        payload: source,
      },
      userId,
      userName,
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
  @Post('sync')
  async sync(@Body() body: { id?: string }) {
    if (!body?.id) throw new BadRequestException('缺少申请 ID');
    const sync = await this.approval.syncInstance(body.id);
    return { code: 0, data: { ...sync, parkcode: await this.backfillState(body.id) } };
  }

  @CanRole(['aiservice_admin'])
  @Post('retry-parkcode')
  async retryParkCode(@Body() body: { id?: string }) {
    if (!body?.id) throw new BadRequestException('缺少申请 ID');
    const sync = await this.approval.syncInstance(body.id, { forceBackfill: true });
    return { code: 0, data: { ...sync, parkcode: await this.backfillState(body.id) } };
  }

  @CanRole(['aiservice_admin'])
  @Post('audit')
  async audit(
    @Body()
    body: { id?: string; is_agree?: boolean; remark?: string; launch_time?: string[] },
    @Req() req: OperatorRequest,
  ) {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, body?.id ?? ''));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (row.applyStatus !== 1) throw new ConflictException('仅审批中的申请可以审核操作');
    if (row.feishuInstanceCode)
      throw new ConflictException('请在该申请对应的飞书审批中办理，审批通过后再登记真实授权结果');
    throw new ConflictException('该申请尚未发起有效审批，请先重新发起飞书审批');
  }

  @CanRole(['aiservice_admin'])
  @Post('authorization-result')
  async authorizationResult(@Body() body: Record<string, unknown>, @Req() req: OperatorRequest) {
    const id = String(body?.id ?? '');
    if (!id) throw new BadRequestException('缺少申请 ID');
    await this.approval.syncInstance(id);
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, id));
    if (!row) throw new BadRequestException('授权申请不存在');
    const payload = (row.applyPayload ?? {}) as Record<string, unknown>;
    const previous = payload.authorization_result as LicenseAuthorizationResult | undefined;
    if (row.applyStatus === 3 && previous?.requestId === body.request_id)
      return { code: 0, data: { id, license_code: row.licenseCode } };
    if (row.applyStatus !== 1 || row.feishuStatus !== 'APPROVED' || !row.feishuInstanceCode)
      throw new ConflictException('请等待真实飞书审批通过后再办理授权结果');
    const validationError = licenseAuthorizationError(body, payload, row.applyTypeCode, row.softwareTypeCode);
    if (validationError) throw new BadRequestException(validationError);
    const userId = req.userContext.userId;
    const channels: LicenseAuthorizationChannel[] = [];
    let files: Awaited<ReturnType<LicenseFilesService['verify']>> = [];
    if (licenseChannelsVisible(row.applyTypeCode, row.softwareTypeCode) &&
      (row.softwareTypeCode !== 11 || (Array.isArray(payload.channel_result) && payload.channel_result.length))) {
      for (const channel of body.channel_result as LicenseAuthorizationChannel[]) {
        channels.push({
          id: channel.id,
          channel_id: channel.channel_id,
          channel_name: channel.channel_name,
          channel_mac: channel.channel_mac,
          file_list: await this.files.verify(channel.file_list, userId) ?? [],
        });
      }
    } else if (row.applyTypeCode !== 2) {
      files = await this.files.verify(body.file_list, userId);
    }
    const now = new Date();
    const result: LicenseAuthorizationResult = {
      requestId: String(body.request_id),
      kind: row.applyTypeCode === 2 ? 'platform' : channels.length ? 'channels' : 'file',
      files: files ?? [],
      channels,
      explanation: String(body.explain ?? '').trim(),
      completedAt: now.toISOString(),
      operatorId: userId,
      operatorName: req.userContext.userName || '',
    };
    await this.db.transaction(async transaction => {
      const updated = await transaction.update(licenseApply).set({
        applyPayload: { ...payload, authorization_result: result },
        activationCode: row.applyTypeCode === 2 ? null : String(body.activation_code ?? '').trim() || null,
        applyStatus: 3,
        auditStatus: 3,
        updatedAt: now,
        updatedBy: userId,
      }).where(and(
        eq(licenseApply.id, id),
        eq(licenseApply.applyStatus, 1),
        eq(licenseApply.feishuStatus, 'APPROVED'),
        eq(licenseApply.feishuInstanceCode, row.feishuInstanceCode),
      )).returning({ id: licenseApply.id });
      if (!updated.length) throw new ConflictException('申请办理状态已更新，请重新打开查看结果');
      await transaction.insert(licenseFlowLog).values({
        applyId: id,
        action: 'authorization_completed',
        nodeName: result.kind === 'platform' ? '平台开通确认' : '授权文件登记',
        operatorName: result.operatorName,
        opinion: result.explanation || (result.kind === 'platform' ? '办理人确认申请功能已开通' : '办理人已上传真实授权文件'),
      });
    });
    return { code: 0, data: { id, license_code: row.licenseCode } };
  }

  // ---------- 内部 ----------

  private toListItem(row: typeof licenseApply.$inferSelect, userId?: string) {
    const payload = (row.applyPayload ?? {}) as Record<string, unknown>;
    return {
      id: row.id,
      license_code: row.licenseCode,
      project_name: row.proName,
      apply_type: APPLY_TYPE_NAMES[row.applyTypeCode] ?? String(row.applyTypeCode),
      apply_type_code: row.applyTypeCode,
      software_type_code: row.softwareTypeCode,
      apply_user: String(payload.applicant_name || this.userLabel(row.applyUser)),
      apply_time: row.createdAt ? row.createdAt.toISOString() : '',
      update_time: row.updatedAt ? row.updatedAt.toISOString() : '',
      remark: row.remark ?? payload.remark ?? '',
      apply_status: this.statusLabel(row),
      apply_status_code: row.applyStatus,
      audit_status: row.auditStatus,
      handel_license_status: row.applyStatus === 1 && row.feishuStatus === 'APPROVED' && !!row.feishuInstanceCode,
      is_applicant: !!userId && (this.ownerId(row.applyUser) || this.ownerId(row.createdBy)) === userId,
      feishu_status: row.feishuStatus,
      feishu_flow_id: row.feishuInstanceCode ?? null,
      park_code: row.parkCode ?? String(payload.park_code ?? ''),
      parkcode_backfill: this.parkCodes?.state(row) ?? payload.parkcode_backfill ?? null,
    };
  }

  private userLabel(value: unknown): string {
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return String(record.name ?? record.user_id ?? record.id ?? '');
    }
    return String(value ?? '');
  }

  private ownerId(value: unknown): string {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
      const profile = value as Record<string, unknown>;
      return String(profile.user_id ?? profile.userId ?? profile.id ?? '');
    }
    return '';
  }

  private statusLabel(row: typeof licenseApply.$inferSelect): string {
    return row.applyStatus === 1 && row.feishuStatus === 'APPROVED'
      ? '审批通过，待授权'
      : APPLY_STATUS_LABEL[row.applyStatus] ?? String(row.applyStatus);
  }

  private async backfillState(id: string) {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, id)).limit(1);
    return row
      ? this.parkCodes?.state(row) ?? ((row.applyPayload ?? {}) as Record<string, unknown>).parkcode_backfill ?? null
      : null;
  }

  /** 编号：L + yyyyMMdd + 3位当日序号（9527 规则）。 */
  private async nextLicenseCode(database: Pick<PostgresJsDatabase, 'select'> = this.db): Promise<string> {
    const today = new Date();
    const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const prefix = `L${stamp}`;
    const [row] = await database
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
    return LICENSE_SOFTWARE_TYPE_KNOWN.find(item => item.id === code)?.name ?? '';
  }

  private async assertApprovalPreflight(
    applyType: number, payload: Record<string, unknown>, userName: string, userId: string,
    licenseCode?: string, createdAt?: Date,
  ) {
    const checked = await this.approval.preflight(applyType, payload, {
      applyUserName: userName, softwareTypeName: this.softwareTypeName(Number(payload.software_type)),
      applicantUserId: userId,
      licenseCode, createdAt,
    });
    if (checked.missing.length || checked.errors.length)
      throw new BadRequestException([
        ...(checked.missing.length ? [`请补充审批必填信息「${checked.missing.join('」「')}」`] : []),
        ...checked.errors,
      ].join('；'));
  }

  private async checkedSources(body: Record<string, unknown>, historical?: typeof licenseApply.$inferSelect): Promise<{
    legacyId: string | null; payload: Record<string, unknown>;
  }> {
    const applyType = Number(body.apply_type);
    const devEnvTest = applyType === 3 && String(body.develop_environment ?? '').trim() === '测试环境';
    let source: { legacyId: string | null; payload: Record<string, unknown> };
    if (devEnvTest) {
      const proName = String(body.pro_name ?? '').trim();
      if (!proName) throw new BadRequestException('请输入子系统名称');
      source = { legacyId: null, payload: { ...body, pro_name: proName, park_code: '' } };
    } else {
      const historicalPayload = historical?.applyPayload as Record<string, unknown> | undefined;
      const historicalId = historical?.subsystemId ?? historicalPayload?.subsystem_id;
      const trustedHistorical = historical && !body.subsystem_ref && typeof historicalId === 'string' &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(historicalId) &&
        body.subsystem_id === historicalId;
      source = trustedHistorical
        ? { legacyId: historicalId, payload: { ...body, pro_name: historical.proName, park_code: historical.parkCode } }
        : await this.subsystemSource.resolve(body);
    }
    let payload: Record<string, unknown> = { ...source.payload };
    if (!historical || payload.subsystem_ref) {
      if (!devEnvTest) Object.assign(payload, await this.subsystemSource.contractFields(String(body.subsystem_id), String(body.contract_code ?? '').trim()));
      else for (const key of ['subsystem_id', 'subsystem_ref', 'related_project_id', 'related_project_name',
        'contract_code', 'contract_customer', 'contract_seller', 'contract_pro_name', 'erp_pro_name']) delete payload[key];
      if (historical && applyType !== 3) payload.service_company = await this.inputSource.resolveServiceCompany(body.service_company);
      if (applyType === 3) payload.apply_file_url = body.applyOnlineUrl;
      const error = licenseSubmissionError(payload);
      if (error) throw new BadRequestException(error);
    }
    if (applyType === 0 && Number(body.resign_type) === 1) {
      const rows = body.extension_projects ?? [];
      if (!Array.isArray(rows)) throw new BadRequestException('请选择正式需延期子系统，不能手填延期项目');
      const seen = new Set<string>();
      const mainId = String((payload.subsystem_ref as { id?: unknown })?.id ?? '');
      payload.extension_projects = await Promise.all(rows.map(async row => {
        if (!row || typeof row !== 'object' || Array.isArray(row))
          throw new BadRequestException('延期子系统格式不正确，请重新选择正式子系统');
        const values = row as Record<string, unknown>;
        const id = String(values.subsystem_id ?? '');
        if (id === mainId) throw new BadRequestException('其他延期子系统不能包含主子系统');
        if (seen.has(id)) throw new BadRequestException('请勿重复选择延期子系统');
        seen.add(id);
        const extension = await this.subsystemSource.resolve(values);
        if (!String(extension.payload.park_code ?? '').trim())
          throw new BadRequestException('需延期子系统缺少正式业务车场编码，请先核实档案，不能手填或使用来源parkcode替代');
        return {
          ...extension.payload, '项目名称': extension.payload.pro_name,
          '车场编码': extension.payload.park_code,
        };
      }));
    } else {
      payload.extension_projects = [];
    }
    if (Number(body.apply_type) === 2 && Array.isArray(body.check_func) &&
      needsCloudChannels(Number(body.software_type), payload.park_code, body.check_func)) {
      if (!this.cloudChannels) throw new ConflictException('云车场通道读取服务尚未就绪');
      const channels = await this.cloudChannels.validateSelected(payload.park_code, body.cloud_channel_ids);
      const rows = channels.map(channel => ({
        '通道ID': channel.id, '通道名称': channel.name, '通道编码': channel.code,
      }));
      payload = { ...payload, cloud_channel_ids: channels.map(channel => channel.id), channel_rows: rows, approval_channel_rows: rows };
    } else {
      payload = { ...payload, cloud_channel_ids: [], channel_rows: [], approval_channel_rows: [] };
    }
    if (applyType === 2) {
      if (body.erp_order_list && !this.materials) throw new ConflictException('ERP订单服务尚未就绪');
      payload.erp_order_list = await this.materials?.verifyOrders(payload) ?? [];
    }
    if (licenseChannelsVisible(applyType, Number(body.software_type)) &&
        (Number(body.software_type) !== 11 || (Array.isArray(body.channel_result) && body.channel_result.length))) {
      if (!this.cloudChannels) throw new ConflictException('申请通道读取服务尚未就绪');
      if (!Array.isArray(body.channel_result) || !body.channel_result.length)
        throw new BadRequestException('请选择申请通道并填写MAC地址');
      const requested = body.channel_result.map(value => {
        if (!value || typeof value !== 'object' || Array.isArray(value))
          throw new BadRequestException('申请通道格式不正确，请重新选择');
        const row = value as Record<string, unknown>;
        const id = String(row.id ?? row.channel_id ?? '').trim();
        const mac = String(row.channel_mac ?? '').trim();
        if (!id || (Number(body.software_type) === 2 && !mac)) throw new BadRequestException('所选通道MAC地址不能为空');
        return { id, mac };
      });
      if (new Set(requested.map(row => row.id)).size !== requested.length)
        throw new BadRequestException('申请通道不能重复选择');
      const directory = await this.cloudChannels.validateSelected(
        payload.park_code,
        requested.map(row => row.id),
      );
      const byId = new Map(requested.map(row => [row.id, row.mac]));
      payload.channel_result = directory.map(channel => ({
        id: channel.id,
        channel_id: channel.id,
        channel_name: channel.name,
        channel_code: channel.code,
        channel_mac: byId.get(channel.id) ?? '',
        file_list: [],
      }));
    } else {
      payload.channel_result = [];
    }
    return { ...source, payload };
  }

  private async withApplicantDirectory(
    payload: Record<string, unknown>, userId: string, userName: string,
  ): Promise<Record<string, unknown>> {
    const applicant = await this.applicantDirectory.searchCurrent(userId, userName);
    return { ...payload, applicant_name: userName, applicant_phone: applicant.phone, applicant_department_name: applicant.departmentName, applicant_department_ids: applicant.departments };
  }


  private applicationPayload(value: Record<string, unknown>): Record<string, unknown> {
    const payload = { ...value };
    if (Number(value.apply_type) !== 2) {
      for (const key of ['check_func', 'channel_apply_reason', 'channel_adjust_reason', 'customer_private_flag', 'programs_type', 'erp_order_list']) delete payload[key];
    }
    if (Number(value.apply_type) !== 3) {
      for (const key of ['develop_environment', 'apply_file_url', 'applyOnlineUrl', 'applyCode', 'pro_user', 'operator_name', 'project_cooperation_mode']) delete payload[key];
    }
    if (Number(value.apply_type) === 3) {
      delete payload.service_company;
      delete payload.file_list;
    }
    delete payload.resign_type_name;
    if (Number(value.apply_type) === 1) {
      payload.resign_type_name = '特殊注册';
      payload.expire_time = 0;
      const day = new Date(Date.now() + 8 * 3600_000);
      payload.time_from = day.toISOString().slice(0, 10);
      if ([7, 15, 30, 60].includes(Number(value.valid_days))) {
        day.setUTCDate(day.getUTCDate() + Number(value.valid_days));
        payload.time_to = day.toISOString().slice(0, 10);
      }
    } else if (Number(value.apply_type) === 0 && Number(value.expire_time) === -1) {
      payload.time_from = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
      payload.time_to = '2999-01-01';
      delete payload.time_range;
    } else if (Array.isArray(value.time_range)) [payload.time_from, payload.time_to] = value.time_range;
    for (const key of [
      'activation_code', 'authorization_result', 'launch_time',
      'approval_file_codes', 'approval_erp_rows', 'erp_order_rows', 'other_func_name',
      'applicant_unit_name', 'dealer_name', 'software_type_name', 'project_cooperation_mode_name',
      'equipment_brand_name', 'mpgs_type_name', 'cloud_access_type_name', 'salesperson_user_ids', 'salesman_contact_ids',
      'mqtt_device_rows', 'plmp_outbound_rows', 'applicant_organization', 'applicant_dealer_name',
      'parkcode_backfill',
      'apply_status', 'apply_status_code', 'audit_status', 'feishu_status', 'feishu_flow_id',
    ]) delete payload[key];
    if (Array.isArray(payload.channel_result))
      payload.channel_result = payload.channel_result.map(channel =>
        channel && typeof channel === 'object' ? { ...channel, file_list: [] } : channel);
    return payload;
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
