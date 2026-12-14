import { Inject, Injectable } from '@nestjs/common';
import { CapabilityService } from '@lark-apaas/fullstack-nestjs-core';
import type { ContractDocumentChange, ExtractedServiceTerms } from '@shared/api.interface';
import { ContractSourceClient } from './contract-source.client';
import { validateTerms } from './responsibility-sync.plan';

@Injectable()
export class ContractOcrService {
  constructor(@Inject(CapabilityService) private readonly capabilities: CapabilityService,
    private readonly source: ContractSourceClient) {}
  async extract(change: ContractDocumentChange): Promise<{ terms: ExtractedServiceTerms; text: string }> {
    if (!change.files.length || change.files.length > 12 || change.files.some((path) => !/\.pdf$/i.test(path)))
      throw new Error('归档PDF缺失、存在非PDF或文件过多，需人工检查');
    const parts: string[] = [];
    for (const path of change.files) {
      const url = await this.source.signedDocument(change.contractNo, path);
      const output: unknown = await this.capabilities.load('responsibility-document-parser')
        .call('parseDocToMarkdown', { fileUrl: [url] });
      if (!output || typeof output !== 'object' || !('content' in output) || typeof output.content !== 'string' || output.content.trim().length < 80)
        throw new Error('PDF解析文本不足，不能当作未约定条款');
      parts.push(`文件：${path}\n${output.content}`);
    }
    const documentText = parts.join('\n\n');
    if (documentText.length > 180000) throw new Error('合同文本过长，暂缓而非截断原文');
    const output: unknown = await this.capabilities.load('responsibility-term-extractor')
      .call('textToJson', { documentText });
    const terms = validateTerms(output);
    if (!terms.evidence.trim()) throw new Error('未找到可追溯的服务责任条款原文');
    return { terms, text: documentText };
  }
}
