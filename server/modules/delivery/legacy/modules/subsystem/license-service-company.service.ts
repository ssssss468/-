import { BadGatewayException, BadRequestException, Inject, Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import type { ServiceCompanyDirectory } from '@shared/delivery-source/license.interface';

const COMPANY_LIST_PATH = '/admin/license_apply/get_company_list';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface LegacyCompany {
  name?: unknown;
}

interface LegacyCompanyListResponse {
  code?: unknown;
  data?: { company_list?: unknown };
  company_list?: unknown;
}

@Injectable()
export class LicenseServiceCompanyService {
  constructor(@Optional() @Inject('LICENSE_COMPANY_FETCH') private readonly fetcher: FetchLike = (...arguments_) => fetch(...arguments_)) {}

  async list(): Promise<ServiceCompanyDirectory> {
    const response = await this.request();
    if (!response.ok) {
      throw new BadGatewayException(`服务单位目录读取失败（HTTP ${response.status}），请确认9527服务状态后重试`);
    }
    const payload = await response.json().catch(() => null) as LegacyCompanyListResponse | null;
    if (payload?.code !== undefined && ![0, 20000, '0', '20000'].includes(payload.code as number | string)) {
      throw new BadGatewayException('服务单位目录返回业务错误，请检查9527登录认证或目录服务');
    }
    const rawList = payload?.data?.company_list ?? payload?.company_list;
    if (!Array.isArray(rawList)) {
      throw new BadGatewayException('服务单位目录返回缺少company_list，请核查9527接口版本');
    }
    const rawCompanies = rawList as Array<LegacyCompany | undefined>;
    if (rawCompanies.some(item => {
      const name = item?.name;
      return typeof name !== 'string' || !name.trim();
    })) {
      throw new BadGatewayException('服务单位目录包含空名称，请先在9527源目录修正');
    }
    const companies = rawCompanies.map(item => String(item!.name).trim());
    if (!companies.length) {
      throw new ServiceUnavailableException('服务单位目录为空，无法选择申请主体');
    }
    const duplicates = companies.filter((name, index) => companies.indexOf(name) !== index);
    if (duplicates.length) {
      throw new BadGatewayException(`服务单位目录存在重复名称：${[...new Set(duplicates)].join('、')}`);
    }
    return { source: 'legacy-9527', fetchedAt: new Date().toISOString(), companies };
  }

  async validateSelected(value: unknown): Promise<void> {
    const selected = String(value ?? '').trim();
    if (!selected) throw new BadRequestException('请输入服务单位');
    const directory = await this.list();
    if (!directory.companies.includes(selected)) {
      throw new BadRequestException('所选服务单位不在当前9527目录，请重新选择');
    }
  }

  private async request(): Promise<Response> {
    const timeoutMs = Number(process.env.AISERVICE_LICENSE_COMPANY_TIMEOUT_MS || '8000');
    const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 8000;
    const base = process.env.AISERVICE_LICENSE_COMPANY_BASE_URL?.trim() || 'http://10.12.1.80:9527/api';
    let url: URL;
    try {
      url = new URL(base.replace(/\/+$/, '') + COMPANY_LIST_PATH);
    } catch {
      throw new ServiceUnavailableException('服务单位目录地址配置无效，请联系管理员检查AISERVICE_LICENSE_COMPANY_BASE_URL');
    }
    try {
      return await this.fetcher(url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.AISERVICE_LICENSE_COMPANY_TOKEN?.trim()
            ? { 'X-Token': process.env.AISERVICE_LICENSE_COMPANY_TOKEN.trim() }
            : {}),
        },
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(timeout),
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new ServiceUnavailableException(`服务单位目录读取超时（${Math.round(timeout / 1000)}秒），请重试`);
      }
      throw new ServiceUnavailableException('服务单位目录连接失败，请检查9527内网路由后重试');
    }
  }
}
