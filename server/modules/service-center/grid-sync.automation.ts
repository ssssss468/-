import { Logger } from '@nestjs/common';
import { Automation, BindTrigger } from '@lark-apaas/fullstack-nestjs-core';
import { GridSyncService } from './grid-sync.service';

@Automation()
export class GridSyncAutomation {
  private readonly logger = new Logger(GridSyncAutomation.name);
  constructor(private readonly syncService: GridSyncService) {}

  @BindTrigger('crm-grid-hourly-sync')
  async syncCrmGrid(): Promise<void> {
    try {
      await this.syncService.sync();
    } catch (error: unknown) {
      // 上游集成层已输出脱敏诊断；此处不打印可能含请求配置的异常对象。
      this.logger.error(
        'CRM网格同步失败；未删除项目或网格，待核对脱敏接口日志',
      );
      throw error;
    }
  }
}
