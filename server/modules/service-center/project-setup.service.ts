import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { matchProjectGrid, type ProjectAddressResolution, type ProjectGridCandidate, type FieldValue } from '@shared/api.interface';
import { resolveServiceAddress, hasAmbiguousPoi } from '../delivery/legacy/modules/ticket/amap-geocode';
import { BaseRepository } from './base.repository';
import { PgDirectoryService } from './pg-directory.service';
import { ids, text, type BaseRow } from './base-value';

@Injectable()
export class ProjectSetupService {
  constructor(
    private readonly base: BaseRepository,
    private readonly directory: PgDirectoryService,
  ) {}

  async resolve(address: string, demo = false): Promise<ProjectAddressResolution> {
    if (typeof address !== 'string' || !address.trim() || address.length > 200)
      throw new BadRequestException('请填写200字以内的详细地址，包含城市、区县及街道门牌或项目地点');
    const resolved = await resolveServiceAddress(address);
    if (await hasAmbiguousPoi(address))
      throw new BadRequestException('该地址存在多个同名地点，请补充城市、区县或镇街后重试');
    const rows: BaseRow[] = [];
    let cursor: string | undefined;
    const seen = new Set<string>();
    do {
      const page = await this.base.search('grids',
        ['网格名称', '省', '市', '区／县', '所属镇街', '状态', '演示数据'],
        { conjunction: 'and', conditions: [
          { field_name: '状态', operator: 'is', value: ['有效'] },
          { field_name: '演示数据', operator: 'is', value: [demo ? 'true' : 'false'] },
        ] }, cursor, 500);
      rows.push(...(page.items ?? []));
      if (!page.has_more) break;
      if (!page.page_token || seen.has(page.page_token) || rows.length >= 5000)
        throw new ConflictException('网格资料读取不完整，请稍后重试');
      seen.add(page.page_token);
      cursor = page.page_token;
    } while (cursor);
    const candidates: ProjectGridCandidate[] = rows.map((row) => ({
      id: row.record_id, name: text(row.fields['网格名称']), province: text(row.fields['省']),
      city: text(row.fields['市']), district: text(row.fields['区／县']), town: text(row.fields['所属镇街']),
    }));
    const matched = matchProjectGrid(resolved, candidates);
    return { address: address.trim(), province: resolved.province, city: resolved.city,
      district: resolved.district, town: resolved.town, gridId: matched.grid?.id, gridName: matched.grid?.name,
      issue: matched.grid ? undefined : matched.ambiguous
        ? '该地址对应多个同级服务网格，请联系管理员核对CRM网格配置'
        : '地址已识别，但该区域尚未配置有效服务网格，请联系管理员补充CRM网格' };
  }

  async prepare(
    values: Record<string, FieldValue>, previous: BaseRow | undefined, demo: boolean,
  ): Promise<void> {
    const merged = { ...previous?.fields, ...values };
    if (!previous || ('详细地址' in values && text(values['详细地址']) !== text(previous.fields['详细地址']))) {
      const address = await this.resolve(text(merged['详细地址']), demo);
      if (!address.gridId) throw new BadRequestException(address.issue);
      Object.assign(values, { 省: address.province, 市: address.city, '区／县': address.district,
        所属服务网格: [address.gridId] });
    }
    const owner = text(merged['接单责任归属']);
    if (!previous || ['接单责任归属', '售后负责经销商', '项目指定接单负责人'].some((key) => key in values)) {
      if (!['我方网格负责', '服务商负责'].includes(owner))
        throw new BadRequestException('请选择售后责任归属：总部或经销商');
      if (owner === '我方网格负责') {
        values['售后负责经销商'] = [];
        const switching = previous && text(previous.fields['接单责任归属']) !== owner;
        if (switching && !('项目指定接单负责人' in values))
          values['项目指定接单负责人'] = [];
        const designated = ids({ ...merged, ...values }['项目指定接单负责人']);
        if (designated.length > 1) throw new BadRequestException('项目只能指定一名接单人');
        if (designated.length) {
          const resolved = await this.directory.resolveStaffLinks(designated.slice(0, 1));
          const person = resolved.get(designated[0]);
          if (!person || !person.active)
            throw new BadRequestException('项目指定接单人不可用，请选择在岗服务人员');
        }
      } else {
        const dealers = ids(merged['售后负责经销商']);
        if (dealers.length !== 1) throw new BadRequestException('请选择负责售后的经销商');
        const dealer = await this.base.get('providers', dealers[0]);
        if (!dealer || text(dealer.fields['准入状态']) === '暂停合作'
          || (dealer.fields['演示数据'] === true) !== demo)
          throw new BadRequestException('该经销商不可用，请重新选择');
        if (ids(merged['项目指定接单负责人']).length !== 1)
          throw new BadRequestException('请指定该经销商的售后接单负责人');
      }
    }
  }
}
