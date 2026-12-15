import {Injectable, ServiceUnavailableException} from '@nestjs/common';
import {BASE_TOKEN, TABLES} from '../service-center/service-center.config';
import type {BaseRow} from '../service-center/base-value';
import type {BaseFilter} from '../service-center/base.repository';
import { BRIEFING_DOCUMENT, SURVEY_APPROVAL_SOURCES } from './survey-approval-source.config';

type DirectoryKey = 'projects' | 'staff' | 'providers' | 'grids' | 'contracts' | keyof typeof SURVEY_APPROVAL_SOURCES;
interface Rows {items?: BaseRow[]; records?: BaseRow[]; has_more?: boolean; page_token?: string}

/** Delivery-only read transport. No Base writes, no change to existing module clients. */
@Injectable()
export class DeliveryBaseReader {
  private cached?: {token: string; expires: number};
  private readonly tables = {...TABLES, contracts: 'tbl8FkJyOBhBTfXl'};

  private async json(path: string, body: unknown, token?: string): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      const domain = process.env.FORCE_FRAMEWORK_ENVIRONMENT === 'boe' ? 'https://open.feishu-boe.cn' : 'https://open.feishu.cn';
      response = await fetch(domain + '/open-apis/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})},
        body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new ServiceUnavailableException('交付基础资料读取超时或环境未配置，请重试或联系管理员');
    }
    let result: Record<string, unknown>;
    try {result = await response.json() as Record<string, unknown>;} catch {
      throw new ServiceUnavailableException('交付基础资料返回格式异常');
    }
    if (!response.ok || result.code !== 0) {
      if (response.status === 401) this.cached = undefined;
      throw new ServiceUnavailableException('交付基础资料读取失败（飞书错误码 ' + String(result.code ?? response.status) + '）');
    }
    return result;
  }

  private async token() {
    if (this.cached && this.cached.expires > Date.now()) return this.cached.token;
    if (!process.env.LARK_APP_ID || !process.env.LARK_APP_SECRET)
      throw new ServiceUnavailableException('交付基础资料应用配置未就绪');
    const result = await this.json('auth/v3/tenant_access_token/internal', {
      app_id: process.env.LARK_APP_ID, app_secret: process.env.LARK_APP_SECRET,
    });
    if (typeof result.tenant_access_token !== 'string' || typeof result.expire !== 'number')
      throw new ServiceUnavailableException('交付基础资料身份配置异常');
    this.cached = {token: result.tenant_access_token, expires: Date.now() + Math.max(0, result.expire - 60) * 1000};
    return this.cached.token;
  }

  async briefingFiles(section?: string) {
    const files = new Map<string, string>();
    const visited = new Set<string>();
    let cursor = '';
    let heading = '';
    do {
      if (visited.has(cursor)) throw new ServiceUnavailableException('交底资料分页异常');
      visited.add(cursor);
      const query = new URLSearchParams({page_size: '500'});
      if (cursor) query.set('page_token', cursor);
      const result = await this.json('docx/v1/documents/' + BRIEFING_DOCUMENT + '/blocks?' + query, undefined, await this.token());
      const data = result.data as {items?: BriefingBlock[]; has_more?: boolean; page_token?: string} | undefined;
      if (!Array.isArray(data?.items) || (data.has_more && !data.page_token))
        throw new ServiceUnavailableException('交底资料返回格式异常');
      for (const block of data.items) {
        const elements = (block.heading1 ?? block.text)?.elements ?? [];
        const title = elements.map(e => e.text_run?.content).join('').trim();
        if (block.heading1 || /^[一二三四五六七八九十]+、/.test(title)) heading = title;
        if (section && !heading.includes(section)) continue;
        for (const {mention_doc: file} of elements) {
          if (file?.obj_type === 12) addFile(file.title, file.url);
        }
        if (block.file?.token) addFile(block.file.name, 'https://akeparking.feishu.cn/file/' + block.file.token);
      }
      cursor = data.has_more ? data.page_token! : '';
    } while (cursor);
    return Array.from(files, ([name, url]) => ({id: name, name, url}));

    function addFile(title?: string, url?: string) {
      const name = title?.trim();
      if (!name || !url || !/^https:\/\/([a-z0-9-]+\.)*feishu\.cn\/file\/[a-z0-9]+(?:[?#]|$)/i.test(url)) return;
      if (files.has(name) && files.get(name) !== url)
        throw new ServiceUnavailableException('交底资料存在同名文件，请联系管理员重命名');
      files.set(name, url);
    }
  }

  async search(key: DirectoryKey, fields: string[], filter?: BaseFilter, cursor?: string, pageSize = 100): Promise<Rows> {
    const query = new URLSearchParams({page_size: String(pageSize)});
    if (cursor) query.set('page_token', cursor);
    const source = key in SURVEY_APPROVAL_SOURCES ? SURVEY_APPROVAL_SOURCES[key as keyof typeof SURVEY_APPROVAL_SOURCES] : null;
    const result = await this.json(`bitable/v1/apps/${source?.base ?? BASE_TOKEN}/tables/${source?.table ?? this.tables[key as keyof typeof this.tables]}/records/search?${query}`, {
      ...(fields.length ? {field_names: fields} : {}), filter, automatic_fields: false,
    }, await this.token());
    const data = result.data as Rows | undefined;
    if (!data || !Array.isArray(data.items)) throw new ServiceUnavailableException('交付基础资料返回格式异常');
    return data;
  }

  async batchGet(key: DirectoryKey, recordIds: string[]): Promise<BaseRow[]> {
    if (!recordIds.length) return [];
    const source = key in SURVEY_APPROVAL_SOURCES ? SURVEY_APPROVAL_SOURCES[key as keyof typeof SURVEY_APPROVAL_SOURCES] : null;
    const result = await this.json(`bitable/v1/apps/${source?.base ?? BASE_TOKEN}/tables/${source?.table ?? this.tables[key as keyof typeof this.tables]}/records/batch_get`, {
      record_ids: recordIds, automatic_fields: false,
    }, await this.token());
    const data = result.data as Rows | undefined;
    if (!data || !Array.isArray(data.records)) throw new ServiceUnavailableException('交付基础资料返回格式异常');
    return data.records;
  }
}

interface BriefingText {
  elements?: {
    text_run?: {content?: string};
    mention_doc?: {obj_type: number; title?: string; url?: string};
  }[];
}
interface BriefingBlock {
  heading1?: BriefingText;
  text?: BriefingText;
  file?: {name?: string; token?: string};
}
