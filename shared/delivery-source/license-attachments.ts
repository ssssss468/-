export const LICENSE_FILE_MAX_BYTES = 40 * 1024 * 1024;

export interface LicenseAttachment {
  name: string;
  url: string;
  filePath: string;
  size: number;
}

export function licenseFileSizeError(size: number): string | null {
  if (!Number.isSafeInteger(size) || size <= 0) return '不能上传0KB或空文件';
  if (size > LICENSE_FILE_MAX_BYTES) return '单个申请文件不能超过40MB';
  return null;
}

export function licenseAttachmentsError(value: unknown, ownerPrefix?: string): string | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return '申请文件格式不正确';
  for (const file of value) {
    if (!file || typeof file !== 'object' || typeof file.name !== 'string' || !file.name.trim() || file.name.length > 255)
      return '申请文件名称不正确';
    const error = licenseFileSizeError(file.size);
    if (error) return error;
    if (typeof file.url !== 'string' || file.url.length > 4000 || !/^https?:\/\//i.test(file.url))
      return '申请文件地址不正确';
    if (typeof file.filePath !== 'string' || file.filePath.length > 2000 ||
      !file.filePath.startsWith(ownerPrefix ?? 'software-licenses/') || file.filePath.split('/').some((part: string) => part === '..' || part === '.'))
      return '申请文件必须从当前申请人的上传入口添加';
  }
  const paths = value.map(file => file.filePath);
  if (new Set(paths).size !== paths.length) return '申请文件重复，请移除重复文件';
  return null;
}

export function licenseUploadPrefix(userId: string): string {
  return 'software-licenses/' + encodeURIComponent(userId) + '/';
}
