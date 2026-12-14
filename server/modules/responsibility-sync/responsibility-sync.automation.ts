import { Automation, BindTrigger } from '@lark-apaas/fullstack-nestjs-core';
import { ResponsibilitySyncService } from './responsibility-sync.service';

@Automation()
export class ResponsibilitySyncAutomation {
  constructor(private readonly sync: ResponsibilitySyncService) {}
  @BindTrigger('contract-ocr-daily')
  async contractOcr(): Promise<void> { await this.sync.run('documents'); }
  @BindTrigger('contract-batches-daily')
  async contractBatches(): Promise<void> { await this.sync.run('outbounds'); }
}
