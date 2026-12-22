import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { inArray } from 'drizzle-orm';
import type { BusinessRecord, ListQuery } from '@shared/api.interface';
import type { DeliverySubsystem } from '@shared/delivery-source/delivery-fields';
import { formalPhotoCategories, subsystemPhotoRules } from '@shared/delivery-source/subsystem-association';
import { softwareSystemPhotoCategories } from '@shared/delivery-source/software-system';
import { BaseRepository } from '../../../../service-center/base.repository';
import { SubsystemCatalogService } from '../../../../service-center/subsystem-catalog.service';
import { date, ids, text, type BaseRow } from '../../../../service-center/base-value';
import { serviceSubsystem, serviceProject } from '../../database/schema';

type Project = typeof serviceProject.$inferSelect;
type ProjectRef = Pick<Project, 'id' | 'source' | 'projectNo' | 'address'>;
@Injectable()
export class DeliverySubsystemReader {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly base: BaseRepository,
    private readonly catalog: SubsystemCatalogService,
  ) {}
  projectReference(project: Pick<Project, 'source' | 'projectNo'> | null, strict = true): string {
    const source = project?.source?.match(/^target_base:(rec[a-zA-Z0-9]+)$/)?.[1];
    const number = project?.projectNo?.match(/^BASE-(rec[a-zA-Z0-9]+)$/)?.[1];
    if (source && number && source !== number) {
      if (strict) throw new BadRequestException('项目Base映射冲突，请先核实项目档案');
      return '';
    }
    return source || number || '';
  }
  private formal(row: BaseRow, projectId: string, address: string | null): DeliverySubsystem {
    const fields = row.fields, rawTags = fields['解决方案标签'];
    const tags = Array.isArray(rawTags) ? rawTags.map(text).filter(Boolean) : text(rawTags) ? [text(rawTags)] : [];
    const classification = softwareSystemPhotoCategories(text(fields['软件系统']), text(fields['软件类型'])), projects = ids(fields['所属项目']);
    const missingFields = [...classification.missingFields];
    if (!text(fields['软件类型'])) missingFields.push('软件类型');
    if (projects.length !== 1) missingFields.push('所属项目必须唯一');
    const result: DeliverySubsystem = {
      id: 'base:' + row.record_id, name: text(fields['子系统名称']) || text(fields['业务系统名称']) || '子系统名称待补',
      number: text(fields['子系统编号']) || undefined,
      softwareSystem: classification.softwareSystem,
      solutionTags: tags,
      legacyPhotoCategories: formalPhotoCategories(tags).photoCategories,
      projectId, contractId: '', createdAt: '', source: 'base',
      productType: classification.softwareSystem, systemSoftware: text(fields['软件类型']),
      parkcode: text(fields['业务系统parkcode']) || null,
      sourceParkcode: text(fields['来源parkcode']) || null,
      authorizationTime: date(fields['授权有效期']) || null,
      photoCategories: classification.photoCategories, missingFields,
      carparkCount: null, channelCount: Number(fields['通道数']) || null,
      parkingSpaceCount: Number(fields['车位数']) || null, address,
    };
    result.missingFields = subsystemPhotoRules(result).errors;
    return result;
  }
  private missing(id: string, projectId: string, address: string | null, reason: string): DeliverySubsystem {
    return {
      id, projectId, address, source: id.startsWith('base:') ? 'base' : 'legacy',
      name: '子系统档案不可用（' + id + '）', missingFields: [reason], photoCategories: [],
      createdAt: '', contractId: '', productType: '', systemSoftware: '', parkcode: null,
      sourceParkcode: null, authorizationTime: null, carparkCount: null, channelCount: null,
      parkingSpaceCount: null,
    };
  }
  async selected(references: string[], projectId: string, address: string | null, expectedBaseProjectReference?: string): Promise<DeliverySubsystem[]> {
    const legacyIds = references.filter(id => !id.startsWith('base:'));
    const legacy = legacyIds.length ? await this.db.select().from(serviceSubsystem).where(inArray(serviceSubsystem.id, legacyIds)) : [];
    const baseIds = references.filter(id => id.startsWith('base:')).map(id => id.slice(5));
    let formal: BaseRow[] = [], unavailable = false;
    if (baseIds.length) {
      try { formal = await this.base.batchGet('subsystems', baseIds); }
      catch { unavailable = true; }
    }
    return references.map(id => {
      if (id.startsWith('base:')) {
        const row = formal.find(item => item.record_id === id.slice(5));
        if (!row) return this.missing(id, projectId, address, unavailable ? '正式档案读取失败，请刷新重试' : '正式档案已不存在，请核实历史关联');
        const mapped = this.formal(row, projectId, address), projects = ids(row.fields['所属项目']);
        if (row.fields['演示数据'] === true) mapped.missingFields!.push('正式关联已变为演示记录');
        if (!expectedBaseProjectReference || projects.length !== 1 || projects[0] !== expectedBaseProjectReference)
          mapped.missingFields!.push('正式子系统项目归属已变化或工单项目映射缺失');
        return mapped;
      }
      const row = legacy.find(item => item.id === id);
      return row ? { ...row, createdAt: row.createdAt.toISOString(), source: 'legacy', address } : this.missing(id, projectId, address, '历史子系统档案已不存在');
    });
  }
  async candidates(project: ProjectRef | null, query: ListQuery) {
    const projectReference = this.projectReference(project);
    if (!project || !projectReference) throw new BadRequestException('工单项目缺少正式Base项目映射，请先核实项目');
    const page = await this.catalog.list({ ...query, demo: false, projectId: projectReference });
    return { ...page, items: page.items.map((item: BusinessRecord) => this.formal({ record_id: item.id, fields: item.values }, project.id, project.address)) };
  }
  async candidatesByRecord(projectRecordId: string, query: ListQuery) {
    const project = await this.base.get('projects', projectRecordId);
    if (!project || project.fields['演示数据'] === true)
      throw new BadRequestException('所选项目档案不存在或不可用');
    const page = await this.catalog.list({ ...query, demo: false, projectId: projectRecordId });
    const address = text(project.fields['详细地址']) || null;
    return { ...page, items: page.items.map((item: BusinessRecord) => this.formal({ record_id: item.id, fields: item.values }, projectRecordId, address)) };
  }
  async validateForRecord(references: string[], projectRecordId: string, projectId: string, address: string | null) {
    const project: ProjectRef = {
      id: projectId, projectNo: 'BASE-' + projectRecordId,
      source: 'target_base:' + projectRecordId, address: address ?? '',
    };
    return this.validate(references, project, []);
  }
  async validate(references: string[], project: ProjectRef | null, existing: string[]) {
    const legacy = references.filter(id => !id.startsWith('base:'));
    if (legacy.some(id => !existing.includes(id))) throw new BadRequestException('不能新增关联旧SQL子系统，请选择正式档案');
    const baseIds = references.filter(id => id.startsWith('base:')).map(id => id.slice(5));
    if (!baseIds.length) return [];
    const projectReference = this.projectReference(project);
    if (!project || !projectReference) throw new BadRequestException('工单项目缺少正式Base项目映射');
    const rows = await this.base.batchGet('subsystems', baseIds);
    if (rows.length !== baseIds.length) throw new BadRequestException('所选正式子系统已不存在，请刷新');
    const selected: DeliverySubsystem[] = [];
    for (const row of rows) {
      const projects = ids(row.fields['所属项目']);
      if (row.fields['演示数据'] === true || projects.length !== 1 || projects[0] !== projectReference)
        throw new BadRequestException('关联子系统必须唯一属于当前工单的正式项目，不能关联演示记录');
      const mapped = this.formal(row, project.id, project.address);
      if (mapped.missingFields?.length) throw new BadRequestException(mapped.name + '请补齐档案：' + mapped.missingFields.join('、'));
      selected.push(mapped);
    }
    return selected;
  }
}
