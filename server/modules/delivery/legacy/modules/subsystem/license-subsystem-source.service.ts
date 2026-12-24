import { ErpContractService } from '../../../erp-contract.service';
import { isErpContractApproved } from '@shared/delivery-source/erp-contract-status';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq, or } from 'drizzle-orm';
import { BaseRepository } from '../../../../service-center/base.repository';
import { SubsystemCatalogService } from '../../../../service-center/subsystem-catalog.service';
import { ids, text } from '../../../../service-center/base-value';
import { serviceProject } from '../../database/schema';
import type { ListQuery, ProjectResourceResult } from '@shared/api.interface';
import { LICENSE_SOFTWARE_TYPE_KNOWN, normalizeLicenseSoftwareName } from '@shared/delivery-source/license.interface';

const UUID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const BASE_RECORD_PATTERN = /^rec[a-zA-Z0-9]+$/;
const EMPTY_SUBSYSTEMS: ProjectResourceResult = { items: [], total: 0, hasMore: false, nextCursor: undefined, warnings: [] };

@Injectable()
export class LicenseSubsystemSourceService {
  constructor(
    private readonly base: BaseRepository,
    private readonly catalog: SubsystemCatalogService,
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly contracts: ErpContractService,
  ) {}

  /** 后台项目列表（PG 项目表）→ 艾服务 Base 项目档案 record_id 的对应关系。 */
  private async linkedBaseProject(projectId: string): Promise<{ recordId?: string; name: string } | undefined> {
    if (!UUID_PATTERN.test(projectId)) return undefined;
    const rows = await this.db.select({ name: serviceProject.name, projectNo: serviceProject.projectNo, source: serviceProject.source })
      .from(serviceProject).where(eq(serviceProject.id, projectId)).limit(1);
    const row = rows[0];
    if (!row) return undefined;
    const matched = /^target_base:(rec[A-Za-z0-9]+)$/.exec(row.source ?? '');
    const recordId = matched?.[1] ?? /^BASE-(rec[A-Za-z0-9]+)$/.exec(row.projectNo)?.[1];
    return { recordId, name: row.name };
  }

  async list(query: ListQuery): Promise<ProjectResourceResult> {
    const projectId = query.projectId?.trim();
    if (!projectId) return this.catalog.list({ ...query, demo: false });
    if (BASE_RECORD_PATTERN.test(projectId)) return this.catalog.list({ ...query, projectId, demo: false });
    const project = await this.linkedBaseProject(projectId);
    if (!project?.recordId) return EMPTY_SUBSYSTEMS;
    return this.catalog.list({ ...query, projectId: project.recordId, demo: false });
  }

  async context(id: string) {
    if (!BASE_RECORD_PATTERN.test(id)) throw new BadRequestException('请选择正式子系统');
    const row = await this.base.get('subsystems', id);
    if (!row || row.record_id !== id || row.fields['演示数据'] === true) throw new BadRequestException('子系统档案不可用');
    const projects = ids(row.fields['所属项目']);
    if (projects.length > 1) throw new BadRequestException('子系统所属项目不唯一，请先核对档案');
    const baseId = projects[0];
    const [project] = baseId ? await this.db.select({ id: serviceProject.id, name: serviceProject.name })
      .from(serviceProject).where(or(eq(serviceProject.source, 'target_base:' + baseId),
        eq(serviceProject.projectNo, 'BASE-' + baseId))).limit(1) : [];
    const linked = project ? (await this.contracts.searchByProject(project.id, 1, 100)).items : [];
    const contracts = linked.filter(item => isErpContractApproved(item.approvalStatus));
    const preferred = text(row.fields['合同编号']).trim();
    const current = contracts.find(item => item.docNo === preferred) ?? contracts[0];
    const owner = (current?.salesName || current?.owner || '').trim();
    return {
      related_project_id: baseId, related_project_name: project?.name,
      pro_name: text(row.fields['子系统名称']).trim() || text(row.fields['业务系统名称']).trim(),
      park_code: text(row.fields['业务系统parkcode']).trim(), software: text(row.fields['软件类型']).trim(),
      seller_user: text(row.fields['销售负责人']).trim() || owner,
      service_company: text(row.fields['服务单位']).trim(), contracts, current,
    };
  }

  async contractFields(id: string, code: string) {
    if (!code || code.length > 120) throw new BadRequestException('请选择销售合同');
    const info = await this.context(id);
    if (!info.seller_user) throw new BadRequestException('请先完善子系统关联项目的合同销售负责人');
    const item = info.contracts.find(row => row.docNo === code) ??
      (await this.contracts.search(code, 1, 1, true)).items.find(row => row.docNo === code && isErpContractApproved(row.approvalStatus));
    if (!item) throw new BadRequestException('销售合同未通过审核或已失效，请重新选择');
    return { seller_user: info.seller_user, contract_code: item.docNo, contract_pro_name: item.title,
      erp_pro_name: item.title, contract_customer: item.customerName, contract_seller: item.salesName || item.owner };
  }

  async resolve(payload: Record<string, unknown>) {
    const reference = payload.subsystem_ref;
    if (reference && typeof reference === 'object' && 'source' in reference && reference.source === 'base' && 'id' in reference) {
      const id = reference.id;
      if (typeof id !== 'string' || !BASE_RECORD_PATTERN.test(id) || payload.subsystem_id !== id)
        throw new BadRequestException('正式子系统引用无效，请重新选择');
      const row = await this.base.get('subsystems', id);
      if (!row || row.record_id !== id || row.fields['演示数据'] === true) throw new BadRequestException('正式子系统不存在或不可用于申请');
      const projectIds = ids(row.fields['所属项目']);
      const name = text(row.fields['子系统名称']).trim() || text(row.fields['业务系统名称']).trim();
      const software = text(row.fields['软件类型']).trim();
      if (projectIds.length > 1 || !name || !software) throw new BadRequestException('正式子系统项目、名称或软件类型待补充');
      const project = projectIds.length ? await this.base.get('projects', projectIds[0]) : undefined;
      const projectName = text(project?.fields['项目名称']).trim();
      if (projectIds.length && (!project || project.record_id !== projectIds[0] || project.fields['演示数据'] === true || !projectName))
        throw new BadRequestException('正式子系统所属项目不存在或资料待补充');
      const selected = LICENSE_SOFTWARE_TYPE_KNOWN.find(option => option.id === Number(payload.software_type));
      if (!selected || !LICENSE_SOFTWARE_TYPE_KNOWN.some(item => normalizeLicenseSoftwareName(item.name) === normalizeLicenseSoftwareName(software)))
        throw new BadRequestException('软件类型与正式档案不一致或缺少字典映射，请先补齐映射');
      const parkCode = text(row.fields['业务系统parkcode']).trim();
      const requestedProjectId = typeof payload.related_project_id === 'string' ? payload.related_project_id.trim() : '';
      let requestedBaseId = requestedProjectId;
      let requestedProjectName = '';
      if (requestedProjectId && !BASE_RECORD_PATTERN.test(requestedProjectId)) {
        const linked = await this.linkedBaseProject(requestedProjectId);
        if (!linked?.recordId) throw new BadRequestException('所选子系统不属于关联项目，请重新选择');
        requestedBaseId = linked.recordId;
        requestedProjectName = linked.name.trim();
      }
      if (requestedBaseId && requestedBaseId !== projectIds[0])
        throw new BadRequestException('所选子系统不属于关联项目，请重新选择');
      const archiveSystem = text(row.fields['软件系统']).trim();
      return {
        legacyId: null,
        payload: {
          ...payload, pro_name: name, park_code: parkCode,
          related_project_name: requestedProjectName || projectName || undefined,
          related_project_id: requestedProjectId || projectIds[0],
          software_system: archiveSystem, archive_software_type: software,
          subsystem_ref: { source: 'base', id, projectIds },
        },
      };
    }
    throw new BadRequestException('新申请必须选择正式Base子系统，不能使用历史UUID或自行填写关联');
  }
}
