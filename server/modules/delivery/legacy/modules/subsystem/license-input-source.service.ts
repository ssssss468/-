import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { AuthNPaasService, AuthorizationSDK, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq } from 'drizzle-orm';
import { callLarkJson } from '../../../../../common/lark-openapi';
import { sysParam } from '../../database/schema';
import { LICENSE_FUNC_FALLBACK, LICENSE_SOFTWARE_TYPE_FALLBACK, LICENSE_SOFTWARE_TYPE_KNOWN, normalizeLicenseSoftwareName } from '@shared/delivery-source/license.interface';

interface CompanyDirectory {
  items: Array<{ name: string }>;
  source: {
    status: 'ready' | 'unavailable';
    kind: 'legacy-license-company';
    checkedAt: string;
    message: string;
  };
}

/** 只读取旧授权专用目录，不代理旧系统提交，不以施工服务商目录代替。 */
@Injectable()
export class LicenseInputSourceService {
  private companies?: { value: CompanyDirectory; expiresAt: number };
  private companyRequest?: Promise<CompanyDirectory>;
  private dictionary?: { software_type: Array<{ id: number; name: string }>; func_list: string[]; expiresAt: number };
  private departments?: { items: Array<{ value: string; label: string }>; expiresAt: number };

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly directory: AuthorizationSDK,
    private readonly auth: AuthNPaasService,
  ) {}

  /** 返回审批实际需要的租户内标识，界面只显示业务名称。 */
  async approvalDirectory(kind: unknown, search: unknown) {
    if (kind !== 'user' && kind !== 'department') throw new BadRequestException('请选择人员或部门目录');
    const query = typeof search === 'string' ? search.trim() : '';
    if (!query || query.length > 80) throw new BadRequestException('请输入80字以内的姓名或部门名称');
    const response = await this.directory.search.search({
      query, includeExternalUser: false, pageSize: 20,
      filters: kind === 'user'
        ? { userParam: { commonParam: { searchable: true, pageSize: 20 } } }
        : { departmentParam: { commonParam: { searchable: true, pageSize: 20 } } },
    });
    if (kind === 'user') {
      const users = response.result.userResult?.items ?? [];
      const missing = users.filter(user => !user.employeeID && (user.miaodaUserID || user.userID));
      const miaodaIds = missing.map(user => String(user.miaodaUserID || user.userID));
      const converted = miaodaIds.length ? await this.auth.getBatchLarkUserIds(miaodaIds) : [];
      const mapping = new Map(miaodaIds.map((id, index) => [id, converted[index]]));
      const items = users.flatMap(user => {
        const value = user.employeeID || mapping.get(String(user.miaodaUserID || user.userID));
        const label = user.name?.zh_cn || user.name?.en_us;
        return value && label ? [{ value, label }] : [];
      });
      return { items, message: items.length ? '' : '没有可用于审批的匹配人员，请核对姓名或账号关联后重试' };
    }
    const departments = response.result.departmentResult?.items ?? [];
    const candidates = departments.filter(department => department.openDepartmentID?.startsWith('od-'));
    if (!candidates.length) {
      // 平台目录未提供open_department_id时直接读应用可见的飞书部门，不猜全局数字ID。
      const items = (await this.larkDepartments()).filter(item => item.label.toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0, 20);
      return { items, message: items.length ? '' : '没有匹配的可用部门，请修改部门名称重试' };
    }
    const items = await Promise.all(candidates.map(async department => {
      const result = await callLarkJson<{
        code?: number; data?: { department?: { department_id?: string; name?: string } };
      }>(
        { operation: 'contact.v3.department.get', requiredScopes: ['contact:department.base:readonly'] },
        client => client.contact.v3.department.get({
          path: { department_id: department.openDepartmentID! },
          params: { department_id_type: 'open_department_id', user_id_type: 'user_id' },
        }),
      );
      const value = result.data?.department?.department_id;
      const label = result.data?.department?.name || department.name?.zh_cn || department.name?.en_us;
      if (result.code || !value || !label) throw new BadRequestException('部门身份读取失败，请核对通讯录权限后重试');
      return { value, label };
    }));
    return { items, message: items.length ? '' : '没有可用于审批的匹配部门，请核对部门名称或目录关联后重试' };
  }

  private async larkDepartments() {
    if (this.departments && this.departments.expiresAt > Date.now()) return this.departments.items;
    const items: Array<{ value: string; label: string }> = [];
    let cursor: string | undefined;
    const visited = new Set<string>();
    do {
      const result = await callLarkJson<{
        code?: number; data?: {
          items?: Array<{ department_id?: string; name?: string; status?: { is_deleted?: boolean } }>;
          has_more?: boolean; page_token?: string;
        };
      }>(
        { operation: 'contact.v3.department.children', requiredScopes: ['contact:department.base:readonly'] },
        client => client.contact.v3.department.children({
          path: { department_id: '0' },
          params: { department_id_type: 'department_id', user_id_type: 'user_id', fetch_child: true, page_size: 50, page_token: cursor },
        }),
      );
      if (result.code || !Array.isArray(result.data?.items)) throw new BadRequestException('部门目录读取失败，请核对通讯录权限后重试');
      for (const department of result.data.items) {
        if (department.department_id && department.name && department.status?.is_deleted !== true)
          items.push({ value: department.department_id, label: department.name });
      }
      cursor = result.data.has_more ? result.data.page_token : undefined;
      if (result.data.has_more && (!cursor || visited.has(cursor))) throw new BadRequestException('部门目录分页异常，请重试');
      if (cursor) visited.add(cursor);
    } while (cursor);
    this.departments = { items: [...new Map(items.map(item => [item.value, item])).values()], expiresAt: Date.now() + 60000 };
    return this.departments.items;
  }

  async companyOptions(refresh = false): Promise<CompanyDirectory> {
    if (!refresh && this.companies && this.companies.expiresAt > Date.now()) return this.companies.value;
    if (this.companyRequest) return this.companyRequest;
    this.companyRequest = this.readCompanies();
    try {
      const value = await this.companyRequest;
      // 失败不使用旧成功缓存，避免把已停用单位作为当前可申请单位。
      this.companies = { value, expiresAt: Date.now() + (value.source.status === 'ready' ? 60000 : 5000) };
      return value;
    } finally {
      this.companyRequest = undefined;
    }
  }

  private async readCompanies(): Promise<CompanyDirectory> {
    const checkedAt = new Date().toISOString();
    try {
      const base = process.env.LICENSE_LEGACY_READ_BASE_URL || 'http://10.12.1.80:9527/api/';
      const url = new URL('admin/license_apply/get_company_list', base.endsWith('/') ? base : `${base}/`);
      const token = process.env.LICENSE_LEGACY_READ_TOKEN;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Token': token } : {}) },
        body: '{}',
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('directory unavailable');
      const body = await response.json() as { data?: { company_list?: unknown }; company_list?: unknown };
      const raw = body.data?.company_list ?? body.company_list;
      if (!Array.isArray(raw) || !raw.length) throw new Error('directory unavailable');
      const names = raw.map(item => {
        if (!item || typeof item !== 'object' || typeof item.name !== 'string' || !item.name.trim())
          throw new Error('directory invalid');
        return item.name.trim() as string;
      });
      return {
        items: [...new Set(names)].map(name => ({ name })),
        source: { status: 'ready', kind: 'legacy-license-company', checkedAt, message: '服务单位来自授权系统目录' },
      };
    } catch {
      return {
        items: [],
        source: {
          status: 'unavailable', kind: 'legacy-license-company', checkedAt,
          message: '服务单位目录读取失败，请重试。持续失败时请管理员检查旧授权目录连接和只读认证。',
        },
      };
    }
  }

  async resolveServiceCompany(value: unknown): Promise<string> {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name) throw new BadRequestException('请填写服务单位真实名称');
    if (name.length > 200 || /[\u0000-\u001f\u007f]/.test(name))
      throw new BadRequestException('服务单位名称应为200字以内且不含控制字符');
    // 9527 companyChange 明确的唯一名称归一化，不凭此别名创建默认单位。
    return name === '艾科智泊' ? '广东艾科智泊科技股份有限公司' : name;
  }

  /** 审批定义提供当前功能选项，旧软件数字仅使用已被源码证实的对应关系。 */
  async approvalOptions() {
    if (this.dictionary && this.dictionary.expiresAt > Date.now()) return this.dictionary;
    const readOptions = async (key: string, name: string): Promise<string[]> => {
      try {
        const [config] = await this.db.select({ value: sysParam.paramValue }).from(sysParam)
          .where(eq(sysParam.paramKey, key)).limit(1);
        if (!config?.value) throw new Error('not configured');
        const result = await callLarkJson<{ code?: number; data?: { status?: string; form?: string } }>(
          { operation: 'approval.v4.approval.get', requiredScopes: ['approval:approval:readonly'] },
          client => client.approval.v4.approval.get({
            params: { user_id_type: 'user_id' }, path: { approval_code: config.value },
          }),
        );
        if (result.code || result.data?.status !== 'ACTIVE') throw new Error('definition unavailable');
        const widgets = JSON.parse(result.data.form ?? '[]') as Array<{ name?: string; option?: Array<{ text?: string }> }>;
        const options = widgets.find(widget => widget.name === name)?.option;
        return Array.isArray(options) ? options.map(option => option.text?.trim()).filter((text): text is string => Boolean(text)) : [];
      } catch { return []; }
    };
    const [software, functions] = await Promise.all([
      readOptions('license_approval_code_regular', '软件类型'),
      readOptions('license_approval_code_platform', '申请功能'),
    ]);
    this.dictionary = {
      software_type: software.length
        ? LICENSE_SOFTWARE_TYPE_KNOWN.filter(item => software.some(name => normalizeLicenseSoftwareName(name) === normalizeLicenseSoftwareName(item.name)))
        : LICENSE_SOFTWARE_TYPE_FALLBACK,
      func_list: functions.length ? functions : LICENSE_FUNC_FALLBACK,
      expiresAt: Date.now() + 60000,
    };
    return this.dictionary;
  }
}
