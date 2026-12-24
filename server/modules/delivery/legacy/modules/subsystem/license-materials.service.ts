import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { licenseErpAvailable, validApplicationLink } from '@shared/delivery-source/license-validation';
import { LicenseCloudChannelService } from './license-cloud-channel.service';

const str = (value: unknown) => String(value ?? '').trim();

@Injectable()
export class LicenseMaterialsService {
  constructor(private readonly channels: LicenseCloudChannelService) {}

  private async request(path: string, body: object, label: string) {
    const base = process.env.LICENSE_LEGACY_READ_BASE_URL?.trim() ||
      process.env.AISERVICE_LICENSE_COMPANY_BASE_URL?.trim() || 'http://10.12.1.80:9527/api';
    const token = process.env.LICENSE_LEGACY_READ_TOKEN?.trim() || process.env.AISERVICE_LICENSE_COMPANY_TOKEN?.trim();
    try {
      const url = new URL(base.replace(/\/+$/, '') + '/admin/' + path);
      if (!validApplicationLink(url) || url.search || url.hash) throw new Error();
      const response = await fetch(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Token': token } : {}) },
        body: JSON.stringify(body),
      });
      const result = await response.json() as { code: unknown; data?: Record<string, unknown> | unknown[] };
      if (!response.ok || Number(result.code) !== 20000 || !result.data) throw new Error();
      return result.data;
    } catch {
      throw new ServiceUnavailableException(`${label}获取失败，请重试或联系管理员检查9527网络及授权`);
    }
  }

  async openApplication() {
    const response = await this.request('open_platform_apply/get_open_platform_auth', {}, '开放平台申请资料');
    if (Array.isArray(response) || !validApplicationLink(response.applyOnlineUrl) || !str(response.applyCode))
      throw new ServiceUnavailableException('未取得有效申请码或申请表链接，请重试');
    return { applyCode: str(response.applyCode), applyOnlineUrl: str(response.applyOnlineUrl) };
  }

  async orders(code: string, functions: string[]) {
    if (!code || functions.length !== 1 || typeof functions[0] !== 'string' || !licenseErpAvailable(7, functions))
      throw new BadRequestException('请先选择合同及智汇云付费功能');
    const data = await this.request('license_apply/get_license_apply_sale_order_details',
      { code, func_list: functions }, 'ERP订单明细');
    const rows = Array.isArray(data) ? data : data.data;
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('ERP订单明细格式异常');
    return rows.map(row => {
      const item = {
        entry_id: str(row?.FSaleOrderEntry_FEntryID), material_id: str(row?.FMaterialId),
        material_name: str(row?.FMaterialName), erp_number: str(row?.F_ora_Text),
        remaining: Number(row?.FRemainOutQty), useQuantity: 1, selectedChannels: [] as string[],
      };
      if (!item.entry_id || !item.material_id || !item.material_name || !item.erp_number || !Number.isFinite(item.remaining))
        throw new ServiceUnavailableException('ERP明细缺少订单号、分录或物料信息，请核实源数据');
      return item;
    });
  }

  async verifyOrders(payload: Record<string, unknown>) {
    const rows = payload.erp_order_list;
    if (rows == null || (Array.isArray(rows) && !rows.length)) return [];
    if (!Array.isArray(rows) || Number(payload.software_type) !== 7 || !payload.park_code || !Array.isArray(payload.check_func))
      throw new BadRequestException('请重新获取智汇云ERP明细');
    const options = await this.orders(str(payload.contract_code), payload.check_func);
    const seen = new Set<string>();
    return Promise.all(rows.map(async row => {
      const item = options.find(option => option.entry_id === row?.entry_id);
      if (!item || seen.has(item.material_id)) throw new BadRequestException('ERP订单重复或已失效，请重新获取');
      seen.add(item.material_id);
      const channels = item.material_name.includes('移动云对讲')
        ? await this.channels.validateSelected(payload.park_code, row.selectedChannels) : [];
      const qty = channels.length || row.useQuantity;
      if (!Number.isSafeInteger(qty) || qty < 1 || qty > item.remaining) throw new BadRequestException('本次使用数量应为正整数且不能超过剩余数量');
      return { ...item, useQuantity: qty, use_count: qty, selectedChannels: channels.map(c => c.id),
        channel_name: channels.map(c => c.name).join('、'), channel_code: channels.map(c => c.code).join('、') };
    }));
  }
}
