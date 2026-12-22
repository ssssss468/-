import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq } from 'drizzle-orm';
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
      if (projectIds.length !== 1 || !name || !software) throw new BadRequestException('正式子系统项目、名称或软件类型待补充');
      const project = await this.base.get('projects', projectIds[0]);
      const projectName = text(project?.fields['项目名称']).trim();
      if (!project || project.record_id !== projectIds[0] || project.fields['演示数据'] === true || !projectName)
        throw new BadRequestException('正式子系统所属项目不存在或资料待补充');
      const selected = LICENSE_SOFTWARE_TYPE_KNOWN.find(option => option.id === Number(payload.software_type));
      if (!selected || normalizeLicenseSoftwareName(selected.name) !== normalizeLicenseSoftwareName(software))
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
      const requestedSystem = typeof payload.software_system === 'string' ? payload.software_system.trim() : '';
      const archiveSystem = text(row.fields['软件系统']).trim();
      return {
        legacyId: null,
        payload: {
          ...payload, pro_name: name, park_code: parkCode,
          related_project_name: requestedProjectId ? (requestedProjectName || projectName) : projectName,
          related_project_id: requestedProjectId || projectIds[0],
          software_system: requestedSystem || archiveSystem,
          subsystem_ref: { source: 'base', id, projectIds },
        },
      };
    }
    throw new BadRequestException('新申请必须选择正式Base子系统，不能使用历史UUID或自行填写关联');
  }
}
