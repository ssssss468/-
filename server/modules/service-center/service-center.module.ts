import { Module } from '@nestjs/common';
import { AdminPermissionsController } from './admin-permissions.controller';
import { ServiceCenterController } from './service-center.controller';
import { ServiceCenterService } from './service-center.service';
import { BaseRepository } from './base.repository';
import { ProjectResourcesService } from './project-resources.service';
import { ResponsibilityLedgerService } from './responsibility-ledger.service';
import { GridSyncService } from './grid-sync.service';
import { GridSyncAutomation } from './grid-sync.automation';
@Module({
  controllers: [ServiceCenterController, AdminPermissionsController],
  exports: [BaseRepository],
  providers: [
    ServiceCenterService,
    BaseRepository,
    ProjectResourcesService,
    ResponsibilityLedgerService,
    GridSyncService,
    GridSyncAutomation,
  ],
})
export class ServiceCenterModule {}
