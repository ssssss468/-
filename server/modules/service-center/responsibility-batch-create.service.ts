import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { needsOutboundNo } from '../../../shared/contract-responsibility';
import type { BusinessRecord, CreateResponsibilityBatchRequest, FieldValue } from '@shared/api.interface';
import { BaseRepository } from './base.repository';
import { ContractResponsibilitiesService } from './contract-responsibilities.service';
import { date, ids, projectRow, text, type BaseRow } from './base-value';
import { RESPONSIBILITY_CLAUSE_FIELDS, RESPONSIBILITY_FIELDS } from './project-resource-values';

function validDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01' && value <= '9999-12-31'
    && date(Date.parse(value + 'T00:00:00+08:00')) === value;
}

@Injectable()
export class ResponsibilityBatchCreateService {
  constructor(private readonly base: BaseRepository, private readonly contracts: ContractResponsibilitiesService) {}

  async create(body: CreateResponsibilityBatchRequest, actorId: string): Promise<BusinessRecord> {
    if (!actorId) throw new BadRequestException('缺少当前操作人');
    if (!validDay(body.startDate) || !validDay(body.endDate)) throw new BadRequestException('开始和结束时间必须为有效日期');
    if (body.endDate < body.startDate) throw new BadRequestException('结束时间不能早于开始时间');
    if (!body.startRule.trim()) throw new BadRequestException('请填写起算规则');
    const outboundNo = body.outboundNo?.trim() || '';
    if (needsOutboundNo(body.startRule) && !outboundNo) throw new BadRequestException('请填写出库单号');
    if (outboundNo && (!needsOutboundNo(body.startRule) || /[\s,，、;；:：]/.test(outboundNo)))
      throw new BadRequestException('发货或签收起算的批次只能填写一个出库单号');
    const clause: BaseRow | undefined = await this.base.get('responsibilityClauses', body.clauseId);
    if (!clause) throw new NotFoundException('合同条款不存在，请刷新后重试');
    const selected: BusinessRecord = projectRow(clause, { nameField: '条款名称', fields: RESPONSIBILITY_CLAUSE_FIELDS });
    const contractNo: string = text(selected.values['合同号']).trim();
    if (!contractNo || contractNo !== body.contractNo.trim()) throw new BadRequestException('合同与条款不匹配，请刷新后重试');
    if (body.projectId) await this.checkProject(body.projectId, contractNo);
    const matches = await this.base.search('responsibilityClauses', ['合同号'],
      { conjunction: 'and', conditions: [{ field_name: '合同号', operator: 'is', value: [contractNo] }] }, undefined, 2);
    if (matches.items?.length !== 1 || matches.items[0].record_id !== body.clauseId)
      throw new ConflictException('合同条款不唯一或已变更，请刷新后重试');
    if (selected.values['条款核实状态'] === '已停用') throw new BadRequestException('合同条款已停用，不能新增批次');
    const type: string = text(selected.values['服务责任类型']);
    if (!['质保', '维保'].includes(type)) throw new BadRequestException('请先明确合同的服务责任类型');
    const key: string = 'manual:' + body.requestId;
    const previous = await this.base.search('responsibilities', ['合同号','合同服务条款','批次号','起算规则','服务开始日期','服务结束日期'],
      { conjunction: 'and', conditions: [{ field_name: '责任生成键', operator: 'is', value: [key] }] }, undefined, 2);
    if (previous.items?.length) {
      const row: BaseRow = previous.items[0];
      if (text(row.fields['合同号']) !== contractNo || !ids(row.fields['合同服务条款']).includes(body.clauseId)
        || text(row.fields['批次号']) !== outboundNo
        || text(row.fields['起算规则']) !== body.startRule.trim()
        || date(row.fields['服务开始日期']) !== body.startDate || date(row.fields['服务结束日期']) !== body.endDate)
        throw new ConflictException('本次提交内容已变化，请关闭后重新新增');
      const saved: BaseRow = await this.base.get('responsibilities', row.record_id || '') || row;
      this.contracts.recordCreated(saved);
      return this.result(saved);
    }
    const values: Record<string, FieldValue> = {
      ...(outboundNo ? { '批次号': outboundNo } : {}),
      '服务责任名称': `${contractNo}｜人工批次｜${body.startDate}～${body.endDate}`,
      '合同号': contractNo, '合同服务条款': [body.clauseId], '起算规则': body.startRule.trim(),
      '服务开始日期': Date.parse(body.startDate + 'T00:00:00+08:00'),
      '服务结束日期': Date.parse(body.endDate + 'T00:00:00+08:00'),
      '责任类型': type === '质保' ? '设备质保' : '维保服务',
      '记录来源': '人工补录', '来源系统': '艾服务人工补录', '来源事件ID': body.requestId, '责任生成键': key,
      '资料核实状态': selected.values['条款核实状态'] === '已核实' ? '已核实' : '待核实',
      '条款版本': text(selected.values['条款版本']),
      '条款快照': JSON.stringify(selected.values), '备注': '人工新增操作人：' + actorId,
    };
    const row: BaseRow = await this.base.createResponsibilityBatch(values, body.requestId);
    const saved: BaseRow | undefined = await this.base.get('responsibilities', row.record_id || '');
    if (!saved) throw new NotFoundException('已提交但暂未读到记录，请保留当前表单并重试');
    if (text(saved.fields['批次号']) !== outboundNo || text(saved.fields['起算规则']) !== body.startRule.trim() || date(saved.fields['服务开始日期']) !== body.startDate
      || date(saved.fields['服务结束日期']) !== body.endDate)
      throw new ConflictException('本次请求已保存不同内容，请刷新核对后重新新增');
    this.contracts.recordCreated(saved);
    return this.result(saved);
  }

  private result(row: BaseRow): BusinessRecord {
    return projectRow(row, { nameField: '服务责任名称', fields: RESPONSIBILITY_FIELDS.filter((field) =>
      ['合同号','起算规则','出库单号','服务开始日期','服务结束日期','记录来源'].includes(field.key)) });
  }

  private async checkProject(projectId: string, contractNo: string): Promise<void> {
    const project: BaseRow | undefined = await this.base.get('projects', projectId);
    if (!project) throw new NotFoundException('项目不存在或无权访问');
    const relations: BaseRow[] = await this.base.batchGet('contracts', ids(project.fields['项目合同关联']));
    if (!relations.some((row: BaseRow) => ids(row.fields['关联项目']).includes(projectId)
      && text(row.fields['合同号']).trim() === contractNo)) throw new NotFoundException('项目未关联该合同');
  }
}
