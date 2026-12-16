import { getDataloom } from '@lark-apaas/client-toolkit/dataloom';
import { getDefaultBucketId } from '@lark-apaas/client-toolkit/tools/storage';
import { licenseAttachmentsError, licenseFileSizeError, type LicenseAttachment } from '@shared/delivery-source/license-attachments';

export async function uploadLicenseAttachment(file: File, prefix: string): Promise<LicenseAttachment> {
  const sizeError = licenseFileSizeError(file.size);
  if (sizeError) throw new Error(sizeError);
  if (!/^software-licenses\/[^/]+\/$/.test(prefix)) throw new Error('上传身份尚未就绪，请重试');
  const name = file.name.replace(/[^\p{L}\p{N}._-]/gu, '_');
  const path = prefix + crypto.randomUUID() + '-' + name;
  const store = await getDataloom();
  const result = await store.storage.from(getDefaultBucketId()).uploadFile(file, { filePath: path });
  if (result.error) throw result.error;
  if (!result.data?.download_url || !result.data.file_path) throw new Error('附件上传未返回有效地址');
  const attachment = { name: file.name, url: result.data.download_url, filePath: result.data.file_path, size: file.size };
  const error = licenseAttachmentsError([attachment], prefix);
  if (error) throw new Error(error);
  return attachment;
}
