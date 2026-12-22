import { Injectable, Inject, Optional, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { AuthNPaasService, FileService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, eq, sql } from 'drizzle-orm';
import { callLarkJson } from '../../../../../common/lark-openapi';
import { licenseApply, licenseFlowLog, sysParam } from '../../database/schema';
import { createHash } from 'node:crypto';
import {
  approvalFieldDescriptors, buildLicenseApprovalForm, parseApprovalWidgets,
  type ApprovalIdentity,
} from './license-approval-form';
import { licenseAttachmentsError, licenseUploadPrefix, type LicenseAttachment } from '@shared/delivery-source/license-attachments';
import type {
  LicenseApprovalNodeStatus,
  LicenseApprovalProgress,
  LicenseApprovalProgressComment,
  LicenseApprovalProgressNode,
  LicenseApprovalProgressTask,
  LicenseApprovalTaskStatus,
} from '@shared/delivery-source/license.interface';
import { LicenseParkCodeBackfillService } from './license-parkcode-backfill.service';
import {
  VERIFIED_REGULAR_START_POLICY, VERIFIED_PLATFORM_START_POLICY, VERIFIED_OPEN_PLATFORM_START_POLICY,
} from './license-approval-start-policy';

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
interface FeishuApprovalTask {
  id?: string;
  user_id?: string;
  status?: string;
  node_id?: string;
  node_name?: string;
  start_time?: string;
  end_time?: string;
}

interface FeishuPreviewNode {
  node_id?: string;
  node_name?: string;
  node_type?: string;
  user_id_list?: string[];
  end_cc_id_list?: string[];
}

interface FeishuApprovalComment {
  id?: string;
  user_id?: string;
  comment?: string;
  create_time?: string;
}

interface FeishuApprovalTimelineItem {
  type?: string;
  create_time?: string;
  user_id?: string;
  task_id?: string;
  node_key?: string;
  comment?: string;
}

interface FeishuInstanceCommentItem {
  id?: string;
  content?: string;
  create_time?: string;
  is_delete?: number;
  commentator?: string;
  replies?: Array<{
    id?: string;
    content?: string;
    create_time?: string;
    is_delete?: number;
    commentator?: string;
  }>;
}

interface FeishuInstanceProgressData {
  approval_code?: string;
  approval_name?: string;
  form?: string;
  user_id?: string;
  start_time?: string;
  end_time?: string;
  status?: string;
  task_list?: FeishuApprovalTask[];
  comment_list?: FeishuApprovalComment[];
  timeline?: FeishuApprovalTimelineItem[];
}

export interface LicenseFormValues {
  licenseCode: string;
  applyTypeName: string;
  softwareTypeName: string;
  proName: string;
  subsystemName: string;
  parkCode: string;
  applyUserName: string;
  remark: string;
  payload?: Record<string, unknown>;
}

@Injectable()
export class LicenseApprovalService {
  private readonly logger = new Logger(LicenseApprovalService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly auth: AuthNPaasService,
    @Optional() private readonly files?: FileService,
    @Optional() private readonly parkCodes?: LicenseParkCodeBackfillService,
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

  async assertApplicantIdentity(userId: string): Promise<string> {
    const larkIds = await this.toLarkUserIds([userId]);
    const launcher = larkIds.get(userId);
    if (!launcher) throw new ConflictException('申请人账号无法关联飞书用户，无法发起审批');
    return launcher;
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

  private async readDefinition(approvalCode: string) {
    const result = await callLarkJson<{
      code?: number;
      msg?: string;
      data?: { approval_name?: string; status?: string; form?: string };
    }>(
      { operation: 'approval.v4.approval.get', requiredScopes: ['approval:approval:readonly'] },
      (client) =>
        client.approval.v4.approval.get({
          params: { user_id_type: 'user_id' },
          path: { approval_code: approvalCode },
        }),
    );
    if (result.data?.status !== 'ACTIVE') throw new ConflictException('飞书审批流程未启用或状态无法确认');
    const widgets = parseApprovalWidgets(result.data.form);
    const name = result.data.approval_name ?? '';
    const policy = ['艾服务软件授权', '常规软件授权流程'].includes(name)
      ? VERIFIED_REGULAR_START_POLICY
      : name === '平台功能申请流程' ? VERIFIED_PLATFORM_START_POLICY
        : name === '开放平台接口申请' ? VERIFIED_OPEN_PLATFORM_START_POLICY : undefined;
    if (policy) {
      const codeHash = createHash('sha256').update(approvalCode).digest('hex');
      const definitionHash = createHash('sha256').update(JSON.stringify(widgets)).digest('hex');
      if (codeHash !== policy.approvalCodeHash || definitionHash !== policy.definitionHash) {
        throw new ConflictException(`${name}审批定义已变化，请重新只读核对同一流程的提交节点字段权限`);
      }
      const writable = new Set<string>(policy.startWritableWidgetIds);
      const applyPermissions = (fields: typeof widgets): typeof widgets => fields.map(widget => ({
        ...widget, applicantWritable: writable.has(widget.id),
        children: widget.children ? applyPermissions(widget.children) : undefined,
      }));
      return { approvalCode, approvalName: result.data.approval_name!, widgets: applyPermissions(widgets) };
    }
    return {
      approvalCode, approvalName: result.data.approval_name ?? '',
      widgets,
    };
  }

  private definitionMatches(applyTypeCode: number, name: string, widgets: Array<{ name: string; type: string }>): boolean {
    if (applyTypeCode === 2) {
      return name === '平台功能申请流程' && widgets.some(widget => widget.name === '申请功能' && widget.type === 'checkboxV2');
    }
    if (applyTypeCode === 3) {
      return name === '开放平台接口申请' && widgets.some(widget => widget.name === '开发环境' && widget.type === 'radioV2');
    }
    return [0, 1].includes(applyTypeCode) && ['艾服务软件授权', '常规软件授权流程'].includes(name) &&
      widgets.some(widget => widget.name === '申请类型' && widget.type === 'radioV2');
  }

  /**
   * Historical parameter names are not evidence of a workflow's business meaning.
   * Resolve only an existing definition of the requested type, without modifying it.
   */
  private async definitionFor(applyTypeCode: number) {
    if (!(applyTypeCode in APPROVAL_CODE_KEYS)) throw new BadRequestException('申请类型无效');
    const keys = [...new Set([APPROVAL_CODE_KEYS[applyTypeCode], ...Object.values(APPROVAL_CODE_KEYS)])];
    const seen = new Set<string>();
    const mismatches: string[] = [];
    for (const key of keys) {
      const type = Number(Object.keys(APPROVAL_CODE_KEYS).find(candidate => APPROVAL_CODE_KEYS[Number(candidate)] === key));
      const code = (await this.approvalCodeFor(type)).trim();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      const definition = await this.readDefinition(code);
      if (this.definitionMatches(applyTypeCode, definition.approvalName, definition.widgets)) return definition;
      mismatches.push(definition.approvalName);
    }
    throw new ConflictException(
      `「${APPROVAL_TYPE_LABEL[applyTypeCode]}」缺少匹配的飞书审批定义` +
      (mismatches.length ? `，现有配置实际为「${mismatches.join('」「')}」` : '') +
      '，请管理员核对原系统审批流程配置',
    );
  }

  async definitionFields(applyTypeCode: number): Promise<{
    approvalName: string; fields: Array<Record<string, unknown>>; warnings: string[];
  }> {
    const definition = await this.definitionFor(applyTypeCode);
    return { approvalName: definition.approvalName, fields: approvalFieldDescriptors(definition.widgets), warnings: [] };
  }

  async preflight(applyTypeCode: number, payload: Record<string, unknown>, identity: ApprovalIdentity & { applicantUserId?: string }) {
    if (identity.applicantUserId) await this.assertApplicantIdentity(identity.applicantUserId);
    const definition = await this.definitionFor(applyTypeCode);
    const built = buildLicenseApprovalForm(definition.widgets, {
      ...payload,
      approval_file_codes: Array.isArray(payload.file_list) ? payload.file_list.map(() => 'preflight-verified-file') : [],
    }, {
      ...identity, licenseCode: identity.licenseCode || '待生成申请编号', createdAt: identity.createdAt ?? new Date(),
    });
    return { approvalName: definition.approvalName, fields: built.fields, missing: built.missing, errors: built.errors };
  }

  /**
   * Approval attachment codes belong to the approval upload API. A storage URL,
   * Drive token or IM file_key cannot be passed to attachmentV2.
   */
  private async approvalAttachmentCodes(payload: Record<string, unknown>, ownerId: string): Promise<string[]> {
    const error = licenseAttachmentsError(payload.file_list, licenseUploadPrefix(ownerId));
    if (error) throw new BadRequestException(error);
    const attachments = (payload.file_list ?? []) as LicenseAttachment[];
    if (attachments.length && !this.files) throw new ConflictException('申请文件存储服务尚未就绪');
    const codes: string[] = [];
    for (const attachment of attachments) {
      const metadata = await this.files!.getFileMetadata(attachment.filePath);
      if (!metadata || metadata.filePath !== attachment.filePath ||
        Number(metadata.metadata?.contentLength) !== attachment.size) {
        throw new BadRequestException('申请文件存储信息已变化，请重新上传');
      }
      const url = new URL(metadata.downloadURL);
      if (url.protocol !== 'https:') throw new BadRequestException('申请文件下载地址无效');
      const downloaded = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!downloaded.ok) throw new ConflictException('申请文件读取失败，请重试');
      const bytes = await downloaded.arrayBuffer();
      if (bytes.byteLength !== attachment.size) throw new BadRequestException('申请文件实际大小与存储记录不一致');
      const multipart = new FormData();
      multipart.append('name', attachment.name);
      multipart.append('type', 'attachment');
      multipart.append('content', new Blob([bytes]), attachment.name);
      const encoded = new Request('https://www.feishu.cn/approval/openapi/v2/file/upload', { method: 'POST', body: multipart });
      const body = Buffer.from(await encoded.arrayBuffer());
      const uploaded = await callLarkJson<{ code?: number; data?: { code?: string } }>(
        { operation: 'approval.v2.file.upload', requiredScopes: ['approval:instance'] },
        client => client.request({
          method: 'POST', url: encoded.url,
          headers: { 'Content-Type': encoded.headers.get('content-type')! },
          // SDK request merges data objects. Keep multipart bytes intact at the axios boundary.
          data: {}, transformRequest: [() => body],
          maxBodyLength: body.byteLength, timeout: 30000,
        }),
      );
      if (!uploaded.data?.code) throw new ConflictException('飞书审批文件上传未返回附件标识');
      codes.push(uploaded.data.code);
    }
    return codes;
  }

  // ---------- 审批进度节点 ----------

  private async resolveLarkUserNames(larkIds: string[]): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    const unique = [...new Set(larkIds.filter(id => /^[A-Za-z0-9_-]+$/.test(id)))];
    if (!unique.length) return names;
    const miaodaByLark = new Map<string, string>();
    for (let offset = 0; offset < unique.length; offset += 100) {
      const chunk = unique.slice(offset, offset + 100);
      const converted = await this.auth.getBatchMiaodaUserIds(chunk);
      chunk.forEach((larkId, index) => {
        const miaodaId = converted[index];
        if (miaodaId) miaodaByLark.set(larkId, miaodaId);
      });
    }
    const miaodaIds = [...new Set(miaodaByLark.values())];
    const nameByMiaoda = new Map<string, string>();
    for (let offset = 0; offset < miaodaIds.length; offset += 200) {
      const chunk = miaodaIds.slice(offset, offset + 200);
      const users = await this.auth.listUsersByIds(chunk);
      users.forEach((user, index) => {
        const miaodaId = chunk[index];
        const name = user?.name?.zh_cn || user?.name?.en_us || '';
        if (miaodaId && name) nameByMiaoda.set(miaodaId, name);
      });
    }
    for (const [larkId, miaodaId] of miaodaByLark) {
      const name = nameByMiaoda.get(miaodaId);
      if (name) names.set(larkId, name);
    }
    return names;
  }

  /** 读取飞书审批实例的完整流程节点、审批人与审批时间。 */
  async progressNodes(applyId: string): Promise<LicenseApprovalProgress> {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!row?.feishuInstanceCode) return { nodes: [] };
    const instance = await callLarkJson<{ code?: number; data?: FeishuInstanceProgressData }>(
      { operation: 'approval.v4.instance.get', requiredScopes: ['approval:instance:readonly'] },
      (client) =>
        client.approval.v4.instance.get({
          path: { instance_id: row.feishuInstanceCode as string },
          params: { user_id_type: 'user_id' },
        }),
    );
    const data = instance.data;
    if (!data) return { nodes: [] };
    let previewNodes: FeishuPreviewNode[] = [];
    if (data.approval_code && data.form && data.user_id) {
      try {
        const preview = await callLarkJson<{ code?: number; data?: { preview_nodes?: FeishuPreviewNode[] } }>(
          { operation: 'approval.v4.instance.preview', requiredScopes: ['approval:instance:readonly'] },
          (client) =>
            client.approval.v4.instance.preview({
              params: { user_id_type: 'user_id' },
              data: { approval_code: data.approval_code!, form: data.form!, user_id: data.user_id! },
            }),
        );
        previewNodes = preview.data?.preview_nodes ?? [];
      } catch {
        this.logger.warn(`读取飞书审批流程节点失败：apply=${applyId}`);
      }
    }
    let instanceComments: FeishuInstanceCommentItem[] = [];
    if (data.user_id) {
      try {
        const commentsResult = await callLarkJson<{ code?: number; data?: { comments?: FeishuInstanceCommentItem[] } }>(
          { operation: 'approval.v4.instanceComment.list', requiredScopes: ['approval:instance:readonly'] },
          (client) =>
            client.approval.v4.instanceComment.list({
              path: { instance_id: row.feishuInstanceCode as string },
              params: { user_id_type: 'user_id', user_id: data.user_id as string, page_size: 100 },
            }),
        );
        instanceComments = commentsResult.data?.comments ?? [];
      } catch {
        this.logger.warn(`读取飞书审批评论失败：apply=${applyId}`);
      }
    }
    const actualTasks = data.task_list ?? [];
    const larkIds: string[] = [];
    if (data.user_id) larkIds.push(data.user_id);
    actualTasks.forEach((task) => { if (task.user_id) larkIds.push(task.user_id); });
    previewNodes.forEach((node) => {
      (node.user_id_list ?? []).forEach((id) => larkIds.push(id));
      (node.end_cc_id_list ?? []).forEach((id) => larkIds.push(id));
    });
    (data.comment_list ?? []).forEach((item) => { if (item.user_id) larkIds.push(item.user_id); });
    (data.timeline ?? []).forEach((item) => { if (item.user_id) larkIds.push(item.user_id); });
    instanceComments.forEach((item) => {
      if (item.commentator) larkIds.push(item.commentator);
      (item.replies ?? []).forEach((reply) => { if (reply.commentator) larkIds.push(reply.commentator); });
    });
    const names = await this.resolveLarkUserNames(larkIds);
    const displayName = (id: string): string => names.get(id) ?? id;
    const toIso = (value?: string): string | null => {
      const millis = Number(value);
      return Number.isFinite(millis) && millis > 0 ? new Date(millis).toISOString() : null;
    };
    const normalizeTaskStatus = (status?: string): LicenseApprovalTaskStatus =>
      status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED' ||
      status === 'TRANSFERRED' || status === 'DONE' ? status : 'PENDING';
    const tasksByNode = new Map<string, FeishuApprovalTask[]>();
    actualTasks.forEach((task) => {
      const key = task.node_id || `task:${task.id ?? task.node_name ?? ''}`;
      tasksByNode.set(key, [...(tasksByNode.get(key) ?? []), task]);
    });
    const taskToProgress = (task: FeishuApprovalTask): LicenseApprovalProgressTask => ({
      userId: task.user_id ?? '',
      name: displayName(task.user_id ?? ''),
      status: normalizeTaskStatus(task.status),
      startTime: toIso(task.start_time),
      endTime: toIso(task.end_time),
    });
    const statusFromTasks = (nodeTasks: LicenseApprovalProgressTask[]): LicenseApprovalNodeStatus => {
      if (!nodeTasks.length) return 'WAITING';
      if (nodeTasks.some((task) => task.status === 'REJECTED')) return 'REJECTED';
      if (nodeTasks.some((task) => task.status === 'PENDING')) return 'PENDING';
      if (nodeTasks.every((task) => task.status === 'APPROVED' || task.status === 'DONE')) return 'APPROVED';
      return 'WAITING';
    };
    const withNodeTimes = (
      nodeTasks: LicenseApprovalProgressTask[],
    ): { startTime: string | null; endTime: string | null } => {
      const starts = nodeTasks.map((task) => task.startTime).filter((time): time is string => !!time).sort();
      const ends = nodeTasks.map((task) => task.endTime).filter((time): time is string => !!time).sort();
      return { startTime: starts[0] ?? null, endTime: ends[ends.length - 1] ?? null };
    };
    const nodes: LicenseApprovalProgressNode[] = previewNodes.map((node, index) => {
      const nodeId = node.node_id ?? '';
      const name = node.node_name ?? '';
      const nodeType = node.node_type ?? '';
      if (name === '提交') {
        const submitAt = toIso(data.start_time);
        return {
          nodeId: nodeId || 'submit',
          name,
          kind: 'submit',
          nodeType,
          status: 'APPROVED',
          startTime: submitAt,
          endTime: submitAt,
          tasks: [{
            userId: data.user_id ?? '',
            name: displayName(data.user_id ?? ''),
            status: 'DONE',
            startTime: submitAt,
            endTime: submitAt,
          }],
          ccUsers: [],
          comments: [],
        };
      }
      if (nodeType === 'CC_NODE' || (name.includes('抄送') && !tasksByNode.has(nodeId))) {
        const ccIds = [...new Set([...(node.user_id_list ?? []), ...(node.end_cc_id_list ?? [])])];
        return {
          nodeId,
          name,
          kind: 'cc',
          nodeType,
          status: 'CC',
          startTime: null,
          endTime: null,
          tasks: [],
          ccUsers: ccIds.map((id) => ({ userId: id, name: displayName(id) })),
          comments: [],
        };
      }
      if (name === '结束') {
        return {
          nodeId,
          name,
          kind: 'end',
          nodeType,
          status: 'END',
          startTime: toIso(data.end_time),
          endTime: toIso(data.end_time),
          tasks: [],
          ccUsers: [],
          comments: [],
        };
      }
      const actual = tasksByNode.get(nodeId) ?? [];
      const nodeTasks: LicenseApprovalProgressTask[] = actual.length
        ? actual.map(taskToProgress)
        : (node.user_id_list ?? []).map((userId) => ({
            userId,
            name: displayName(userId),
            status: 'WAITING' as const,
            startTime: null,
            endTime: null,
          }));
      return {
        nodeId,
        name,
        kind: index === 0 && !name ? 'submit' : 'approval',
        nodeType,
        status: statusFromTasks(nodeTasks),
        ...withNodeTimes(nodeTasks),
        tasks: nodeTasks,
        ccUsers: [],
        comments: [],
      };
    });
    const knownNodeIds = new Set(previewNodes.map((node) => node.node_id).filter(Boolean));
    for (const [nodeId, nodeTasksRaw] of tasksByNode) {
      if (knownNodeIds.has(nodeId)) continue;
      const nodeTasks = nodeTasksRaw.map(taskToProgress);
      nodes.push({
        nodeId,
        name: nodeTasksRaw[0]?.node_name ?? '审批节点',
        kind: 'approval',
        status: statusFromTasks(nodeTasks),
        ...withNodeTimes(nodeTasks),
        tasks: nodeTasks,
        ccUsers: [],
        comments: [],
      });
    }
    const pendingIndex = nodes.findIndex((node) => node.status === 'PENDING');
    const rejectedIndex = nodes.findIndex((node) => node.status === 'REJECTED');
    nodes.forEach((node, index) => {
      if (node.kind !== 'approval' || node.status !== 'WAITING' || node.tasks.some((task) => task.startTime)) return;
      if (data.status === 'APPROVED') node.status = 'APPROVED';
      else if (pendingIndex >= 0 && index < pendingIndex) node.status = 'APPROVED';
      else if (rejectedIndex >= 0 && index < rejectedIndex) node.status = 'APPROVED';
    });
    const taskById = new Map<string, FeishuApprovalTask>();
    actualTasks.forEach((task) => { if (task.id) taskById.set(task.id, task); });
    const nodeIdForComment = (userId: string, createTime: string | null, taskId?: string): string => {
      if (taskId) {
        const taskNodeId = taskById.get(taskId)?.node_id;
        if (taskNodeId) return taskNodeId;
      }
      const millis = createTime ? Date.parse(createTime) : NaN;
      if (userId && Number.isFinite(millis)) {
        const matched = actualTasks.find((task) => {
          if (task.user_id !== userId || !task.node_id) return false;
          const start = Number(task.start_time);
          const end = Number(task.end_time);
          return Number.isFinite(start) && start <= millis && (!Number.isFinite(end) || millis <= end + 60000);
        });
        if (matched?.node_id) return matched.node_id;
      }
      if (Number.isFinite(millis)) {
        const reached = nodes.filter((node) => node.startTime && Date.parse(node.startTime) <= millis);
        if (reached.length) return reached[reached.length - 1].nodeId;
        const upcoming = nodes.find((node) => node.startTime && Date.parse(node.startTime) > millis);
        if (upcoming) return upcoming.nodeId;
      }
      const fallback = [...nodes].reverse().find((node) => node.kind === 'approval') ?? nodes[0];
      return fallback?.nodeId ?? '';
    };
    const nodeById = new Map(nodes.map((node) => [node.nodeId, node]));
    const seenApprovalComments = new Set<string>();
    const pushComment = (comment: LicenseApprovalProgressComment, nodeId: string): void => {
      nodeById.get(nodeId)?.comments.push(comment);
    };
    (data.timeline ?? []).forEach((item, index) => {
      const content = (item.comment ?? '').trim();
      if (!content) return;
      const userId = item.user_id ?? '';
      const key = `${userId}|${content}`;
      if (seenApprovalComments.has(key)) return;
      seenApprovalComments.add(key);
      const createTime = toIso(item.create_time);
      pushComment({
        id: `approval-timeline-${index}`,
        userId,
        name: displayName(userId),
        kind: 'approval',
        content,
        createTime,
        replies: [],
      }, nodeIdForComment(userId, createTime, item.task_id));
    });
    (data.comment_list ?? []).forEach((item, index) => {
      const content = (item.comment ?? '').trim();
      if (!content) return;
      const userId = item.user_id ?? '';
      const key = `${userId}|${content}`;
      if (seenApprovalComments.has(key)) return;
      seenApprovalComments.add(key);
      const createTime = toIso(item.create_time);
      pushComment({
        id: item.id ?? `approval-comment-${index}`,
        userId,
        name: displayName(userId),
        kind: 'approval',
        content,
        createTime,
        replies: [],
      }, nodeIdForComment(userId, createTime));
    });
    instanceComments.forEach((item, index) => {
      if (item.is_delete) return;
      const content = (item.content ?? '').trim();
      if (!content) return;
      const userId = item.commentator ?? '';
      const createTime = toIso(item.create_time);
      const replies = (item.replies ?? [])
        .filter((reply) => !reply.is_delete && (reply.content ?? '').trim())
        .map((reply, replyIndex) => ({
          id: reply.id ?? `instance-comment-reply-${index}-${replyIndex}`,
          userId: reply.commentator ?? '',
          name: displayName(reply.commentator ?? ''),
          content: (reply.content ?? '').trim(),
          createTime: toIso(reply.create_time),
        }));
      pushComment({
        id: item.id ?? `instance-comment-${index}`,
        userId,
        name: displayName(userId),
        kind: 'comment',
        content,
        createTime,
        replies,
      }, nodeIdForComment(userId, createTime));
    });
    nodes.forEach((node) => {
      node.comments.sort((a, b) => (a.createTime ?? '').localeCompare(b.createTime ?? ''));
    });
    return {
      approvalName: data.approval_name ?? '',
      instanceStatus: data.status ?? '',
      nodes,
    };
  }

  // ---------- 实例发起 ----------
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
  ): Promise<string> {
    const [saved] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!saved) throw new BadRequestException('授权申请不存在');
    if (saved.applyStatus === 1 && saved.feishuInstanceCode) return saved.feishuInstanceCode;
    if (![0, 5, 6].includes(saved.applyStatus)) throw new ConflictException('当前状态不可发起审批');
    if (saved.applyTypeCode !== applyTypeCode) throw new ConflictException('申请类型已变更，请刷新后重试');
    if (saved.applyUser && saved.applyUser !== applyUserMiaodaId) {
      throw new ConflictException('请由原申请人重新发起审批，不能替换审批申请人身份');
    }
    const definition = await this.definitionFor(applyTypeCode);
    const { approvalCode } = definition;
    const payload = saved.applyPayload as Record<string, unknown>;
    const hasAttachmentWidget = definition.widgets.some(widget => widget.name === '申请文件' && widget.type === 'attachmentV2');
    const approvalFileCodes = hasAttachmentWidget ? await this.approvalAttachmentCodes(payload, applyUserMiaodaId) : [];
    const built = buildLicenseApprovalForm(
      definition.widgets, { ...payload, approval_file_codes: approvalFileCodes },
      { ...values, createdAt: saved.createdAt, licenseCode: saved.licenseCode },
    );
    if (built.missing.length || built.errors.length) {
      throw new BadRequestException([
        ...(built.missing.length ? [`请补充审批必填信息「${built.missing.join('」「')}」`] : []), ...built.errors,
      ].join('；'));
    }
    const launcherLarkId = await this.assertApplicantIdentity(applyUserMiaodaId);
    const result = await callLarkJson<{ code?: number; data?: { instance_code?: string } }>(
      { operation: 'approval.v4.instance.create', requiredScopes: ['approval:instance'] },
      (client) =>
        client.approval.v4.instance.create({
          data: {
            approval_code: approvalCode,
            user_id: launcherLarkId,
            form: JSON.stringify(built.items),
            // Stable across HTTP/local persistence failures, new after a rejected/canceled instance.
            uuid: createHash('sha256').update(`${applyId}:${saved.feishuInstanceCode ?? 'initial'}`).digest('hex'),
            // No approver, cc or node override is sent.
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
  async syncInstance(applyId: string, options: { forceBackfill?: boolean } = {}): Promise<{ changed: boolean; status: string }> {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (!row.feishuInstanceCode) return { changed: false, status: 'not_launched' };
    const result = await callLarkJson<{
      code?: number;
      msg?: string;
      data?: {
        status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELED' | 'DELETED';
        form?: string;
      };
    }>(
      { operation: 'approval.v4.instance.get', requiredScopes: ['approval:instance:readonly'] },
      (client) =>
        client.approval.v4.instance.get({
          path: { instance_id: row.feishuInstanceCode as string },
        }),
    );
    const status = result.data?.status ?? '';
    const [latest] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!latest || latest.feishuInstanceCode !== row.feishuInstanceCode ||
      latest.applyStatus !== row.applyStatus || latest.feishuStatus !== row.feishuStatus)
      return { changed: false, status: 'stale' };
    if (row.applyStatus === 6 || (row.applyStatus === 3 && status !== 'APPROVED'))
      return { changed: false, status: row.feishuStatus ?? 'not_pending' };
    if (!['PENDING', 'APPROVED', 'REJECTED', 'CANCELED', 'DELETED'].includes(status) || status === row.feishuStatus)
    {
      if (status === 'APPROVED' && this.parkCodes &&
        (options.forceBackfill || this.parkCodes.requiresAutomaticWork(latest)))
        await this.parkCodes.processApproved(latest, result.data?.form);
      return { changed: false, status };
    }
    const now = new Date();
    const patch: Partial<typeof licenseApply.$inferInsert> = { feishuStatus: status, updatedAt: now };
    let action = 'sync';
    const nodeName = '飞书审批';
    let opinion = `实例状态：${status}`;
    if (status === 'APPROVED') {
      // Approval success alone is insufficient evidence that the license was issued.
      if (row.applyStatus !== 3) {
        patch.applyStatus = 1;
        patch.auditStatus = 3;
      }
      action = 'approved';
      opinion = '飞书审批全部通过，等待核实实际授权结果';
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
    if (changed && status === 'APPROVED' && this.parkCodes) {
      const [approvedRow] = await this.db.select().from(licenseApply)
        .where(eq(licenseApply.id, applyId)).limit(1);
      if (approvedRow?.feishuInstanceCode === row.feishuInstanceCode &&
        approvedRow.feishuStatus === 'APPROVED') {
        try {
          await this.parkCodes.processApproved(approvedRow, result.data?.form);
        } catch {
          this.logger.warn(`同步ParkCode回填失败：apply=${applyId}，将在下轮补偿`);
        }
      }
    }
    return { changed, status: changed ? status : 'stale' };
  }

  /** 批量同步审批中的申请（定时任务用）。 */
  async syncPending(batch = 50): Promise<number> {
    const rows = await this.db
      .select({ id: licenseApply.id })
      .from(licenseApply)
      .where(sql`(
        ${licenseApply.applyStatus} = 1 AND ${licenseApply.feishuStatus} = 'PENDING'
        OR ${licenseApply.feishuStatus} = 'APPROVED' AND ${licenseApply.feishuInstanceCode} IS NOT NULL
        AND COALESCE(${licenseApply.applyPayload} -> 'parkcode_backfill' ->> 'status', '') IN ('', 'in_progress', 'failed', 'partial')
      )`)
      .orderBy(asc(licenseApply.updatedAt), asc(licenseApply.id))
      .limit(batch);
    let changed = 0;
    for (const row of rows) {
      try {
        const result = await this.syncInstance(row.id);
        if (result.changed) changed += 1;
      } catch {
        // 单条失败不阻断批次；失败详情由 lark-openapi 统一输出脱敏日志。
        this.logger.warn(`同步授权审批状态失败：apply=${row.id}，将在下轮重试`);
      } finally {
        try {
          await this.db.update(licenseApply).set({ updatedAt: new Date() })
            .where(eq(licenseApply.id, row.id));
        } catch {
          this.logger.warn(`审批扫描时间记录失败：apply=${row.id}`);
        }
      }
    }
    return changed;
  }

  /** 撤回：调飞书作废实例并回写本地状态。 */
  async cancelInstance(applyId: string, operatorName: string, operatorMiaodaId: string): Promise<void> {
    const [row] = await this.db.select().from(licenseApply).where(eq(licenseApply.id, applyId));
    if (!row) throw new BadRequestException('授权申请不存在');
    if (row.applyStatus !== 1 || row.feishuStatus !== 'PENDING' || !row.feishuInstanceCode)
      throw new ConflictException('仅审批中的申请可以撤回');
    if (row.applyUser && row.applyUser !== operatorMiaodaId) {
      throw new ConflictException('仅原申请人可以撤回自己的飞书审批');
    }
    const instance = await callLarkJson<{
      code?: number; data?: { approval_code?: string; status?: string };
    }>(
      { operation: 'approval.v4.instance.get', requiredScopes: ['approval:instance:readonly'] },
      client => client.approval.v4.instance.get({ path: { instance_id: row.feishuInstanceCode! } }),
    );
    if (instance.data?.status !== 'PENDING') throw new ConflictException('飞书审批状态已变化，请刷新后重试');
    const approvalCode = instance.data.approval_code;
    if (!approvalCode) throw new ConflictException('飞书实例未返回原审批定义，无法安全撤回');
    const larkIds = await this.toLarkUserIds([operatorMiaodaId]);
    const operatorLarkId = larkIds.get(operatorMiaodaId);
    if (!operatorLarkId) throw new ConflictException('当前账号无法关联飞书用户，无法撤回审批');
    await callLarkJson<{ code?: number }>(
      { operation: 'approval.v4.instance.cancel', requiredScopes: ['approval:instance'] },
      (client) =>
        client.approval.v4.instance.cancel({
          params: { user_id_type: 'user_id' },
          data: {
            approval_code: approvalCode,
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
