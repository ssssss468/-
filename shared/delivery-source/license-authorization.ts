import { licenseAttachmentsError, type LicenseAttachment } from './license-attachments';
import { licenseChannelsVisible } from './license.interface';

export interface LicenseAuthorizationChannel {
  id?: string;
  channel_id?: string;
  channel_name?: string;
  channel_mac: string;
  file_list: LicenseAttachment[];
}

export interface LicenseAuthorizationResult {
  requestId: string;
  kind: 'file' | 'channels' | 'platform';
  files: LicenseAttachment[];
  channels: LicenseAuthorizationChannel[];
  explanation: string;
  completedAt: string;
  operatorName: string;
  operatorId: string;
}

export function licenseChannelKey(channel: Record<string, unknown>): string {
  return String(channel.channel_id ?? channel.id ?? channel.channel_mac ?? '');
}

export function licenseAuthorizationError(
  result: Record<string, unknown>,
  requested: Record<string, unknown>,
  applyType: number,
  softwareType: number | null,
): string | null {
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(String(result.request_id ?? '')))
    return '授权办理请求标识无效，请重新打开';
  if (String(result.explain ?? '').length > 2000) return '授权说明不能超过2000字';
  if (String(result.activation_code ?? '').length > 4000) return '授权激活码过长';
  if (applyType === 2) return result.confirm_opened === true ? null : '请确认已完成本次申请的平台功能开通';
  if (licenseChannelsVisible(applyType, softwareType) &&
      (softwareType !== 11 || (Array.isArray(requested.channel_result) && requested.channel_result.length))) {
    const channels = result.channel_result;
    const original = requested.channel_result;
    if (!Array.isArray(original) || !original.length) return '原申请缺少通道，无法登记授权结果';
    if (!Array.isArray(channels) || channels.length !== original.length) return '请为每个申请通道上传授权文件';
    const seen = new Set<string>();
    for (const channel of channels) {
      if (!channel || typeof channel !== 'object') return '通道授权结果格式不正确';
      const key = licenseChannelKey(channel);
      const expected = original.find(item => item && typeof item === 'object' && licenseChannelKey(item) === key);
      if (!key || seen.has(key) || !expected || channel.channel_mac !== expected.channel_mac)
        return '授权结果通道与原申请不一致';
      seen.add(key);
      const error = licenseAttachmentsError(channel.file_list);
      if (error) return error;
      if (!Array.isArray(channel.file_list) || channel.file_list.length !== 1) return '每个通道需要一份授权文件';
    }
    return null;
  }
  const error = licenseAttachmentsError(result.file_list);
  if (error) return error;
  return Array.isArray(result.file_list) && result.file_list.length === 1 ? null : '请上传一份真实授权文件';
}
