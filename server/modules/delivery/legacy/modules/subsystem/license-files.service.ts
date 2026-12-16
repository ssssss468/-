import { BadRequestException, Injectable } from '@nestjs/common';
import { FileService } from '@lark-apaas/fullstack-nestjs-core';
import { licenseAttachmentsError, licenseFileSizeError, licenseUploadPrefix, type LicenseAttachment } from '@shared/delivery-source/license-attachments';

@Injectable()
export class LicenseFilesService {
  constructor(private readonly files: FileService) {}

  async verify(value: unknown, userId: string): Promise<LicenseAttachment[] | undefined> {
    const error = licenseAttachmentsError(value, licenseUploadPrefix(userId));
    if (error) throw new BadRequestException(error);
    if (value === undefined) return undefined;
    const verified: LicenseAttachment[] = [];
    for (const file of value as LicenseAttachment[]) {
      let stored;
      try { stored = await this.files.getFileMetadata(file.filePath); }
      catch { throw new BadRequestException('申请文件存储核验失败，请稍后重试'); }
      if (!stored || stored.filePath !== file.filePath) throw new BadRequestException('申请文件不存在，请重新上传');
      const size = Number(stored.metadata?.contentLength);
      const sizeError = licenseFileSizeError(size);
      if (sizeError) throw new BadRequestException(sizeError);
      if (size !== file.size) throw new BadRequestException('申请文件大小与存储记录不一致，请重新上传');
      const trusted = { ...file, size, url: stored.downloadURL };
      if (licenseAttachmentsError([trusted], licenseUploadPrefix(userId))) throw new BadRequestException('申请文件存储地址无效，请重新上传');
      verified.push(trusted);
    }
    return verified;
  }
}
