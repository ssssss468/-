import { PermissionDeniedError, type I18nText } from '@client/src/delivery/legacy/api/settings';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

/** 平台返回的 name 可能是字符串或 { zh_cn, en_us }，统一取展示文案 */
export const readI18nText = (
  value: I18nText | string | null | undefined,
  fallback = '',
): string => {
  if (typeof value === 'string') {
    return value.trim() === '' ? fallback : value;
  }
  if (!value) return fallback;
  const zh = value.zh_cn ?? '';
  if (zh.trim() !== '') return zh;
  const en = value.en_us ?? '';
  if (en.trim() !== '') return en;
  return fallback;
};

/** 无权限访问给出可解释文案，其余走统一错误提取 */
export const getSettingsErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof PermissionDeniedError
    ? '无权限访问，请联系管理员分配「管理员」角色'
    : getErrorMessage(error, fallback);

export const isPermissionDenied = (error: unknown): boolean =>
  error instanceof PermissionDeniedError;
