import { BadGatewayException, BadRequestException, Inject, Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';

export const LICENSE_CLOUD_CHANNEL_FETCH = 'LICENSE_CLOUD_CHANNEL_FETCH';
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface LicenseCloudChannel {
  id: string;
  name: string;
  code: string;
}

export interface LicenseCloudChannelDirectory {
  source: 'legacy-9527';
  parkCode: string;
  fetchedAt: string;
  channels: LicenseCloudChannel[];
}

function channelId(value: unknown): string | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? String(value) : null;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function optionalChannelText(value: unknown): string | null {
  if (value === undefined || value === null) return '';
  return typeof value === 'string' ? value.trim() : null;
}

@Injectable()
export class LicenseCloudChannelService {
  constructor(
    @Optional() @Inject(LICENSE_CLOUD_CHANNEL_FETCH)
    private readonly fetcher: FetchLike = (...arguments_) => fetch(...arguments_),
  ) {}

  async list(value: unknown): Promise<LicenseCloudChannelDirectory> {
    const parkCode = this.parkCode(value);
    const response = await this.request(parkCode);
    if (!response.ok)
      throw new BadGatewayException(`云车场通道读取失败（HTTP ${response.status}），请核查9527权限和服务状态后重试`);
    const payload: unknown = await response.json().catch(() => null);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload))
      throw new BadGatewayException('云车场通道返回格式异常，请核查9527接口版本');
    const body = payload as Record<string, unknown>;
    if (body.code !== 20000 && body.code !== '20000')
      throw new BadGatewayException('云车场通道业务请求未成功，请核查9527登录权限后重试');
    const data = body.data;
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
      !Array.isArray((data as Record<string, unknown>).recordList))
      throw new BadGatewayException('云车场通道返回缺少recordList，请核查9527接口版本');
    const seen = new Set<string>();
    const channels = ((data as Record<string, unknown>).recordList as unknown[]).map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item))
        throw new BadGatewayException('云车场通道记录格式异常，请先核查源目录');
      const row = item as Record<string, unknown>;
      const id = channelId(row.id);
      const name = optionalChannelText(row.entranceName);
      const code = optionalChannelText(row.customCode);
      if (id === null || name === null || code === null)
        throw new BadGatewayException('云车场通道记录缺少稳定ID或字段类型异常，请先核查源目录');
      if (seen.has(id)) throw new BadGatewayException('云车场通道目录存在重复ID，请先核查源目录');
      seen.add(id);
      return { id, name, code };
    });
    if (!channels.length)
      throw new ServiceUnavailableException('当前正式parkcode没有可选云车场通道，请先在源系统补齐');
    return { source: 'legacy-9527', parkCode, fetchedAt: new Date().toISOString(), channels };
  }

  async validateSelected(parkCode: unknown, selectedIds: unknown): Promise<LicenseCloudChannel[]> {
    const canonicalParkCode = this.parkCode(parkCode);
    if (!Array.isArray(selectedIds) || !selectedIds.length)
      throw new BadRequestException('请至少选择一条真实云车场通道');
    const ids = selectedIds.map(channelId);
    if (ids.some(id => id === null))
      throw new BadRequestException('云车场通道选择参数无效，请使用源目录中的通道ID');
    if (new Set(ids).size !== ids.length) throw new BadRequestException('云车场通道选择重复，请移除重复项');
    const directory = await this.list(canonicalParkCode);
    const current = new Map(directory.channels.map(channel => [channel.id, channel]));
    return ids.map(id => {
      const row = current.get(id as string);
      if (!row) throw new BadRequestException('所选云车场通道不属于当前正式parkcode或已移除，请重新选择');
      return { ...row };
    });
  }

  private parkCode(value: unknown): string {
    if (typeof value !== 'string' || !value.trim())
      throw new BadRequestException('正式子系统缺少业务parkcode，无法读取云车场通道');
    return value.trim();
  }

  private async request(parkCode: string): Promise<Response> {
    const configuredTimeout = Number(process.env.AISERVICE_LICENSE_COMPANY_TIMEOUT_MS || '8000');
    const timeout = Number.isSafeInteger(configuredTimeout) && configuredTimeout > 0 &&
      configuredTimeout <= 2_147_483_647 ? configuredTimeout : 8000;
    const base = process.env.LICENSE_LEGACY_READ_BASE_URL?.trim() ||
      process.env.AISERVICE_LICENSE_COMPANY_BASE_URL?.trim() || 'http://10.12.1.80:9527/api';
    const token = process.env.LICENSE_LEGACY_READ_TOKEN?.trim() || process.env.AISERVICE_LICENSE_COMPANY_TOKEN?.trim();
    let url: URL;
    try {
      url = new URL(base.replace(/\/+$/, '') + '/admin/license_apply/get_channel_info');
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
        throw new Error('Invalid directory address');
    } catch {
      throw new ServiceUnavailableException('云车场通道地址配置无效，请联系管理员检查目录地址');
    }
    try {
      return await this.fetcher(url.toString(), {
        method: 'POST', redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Token': token } : {}) },
        body: JSON.stringify({ parkCode }), signal: AbortSignal.timeout(timeout),
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError')
        throw new ServiceUnavailableException(`云车场通道读取超时（${Math.round(timeout / 1000)}秒），请重试`);
      throw new ServiceUnavailableException('云车场通道连接失败，请检查9527内网路由或权限后重试');
    }
  }
}
