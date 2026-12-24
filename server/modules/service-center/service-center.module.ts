import { Module } from '@nestjs/common';
import { AdminPermissionsController } from './admin-permissions.controller';
import { PermissionAuditService } from './permission-audit.service';
import { ServiceCenterController } from './service-center.controller';
import { ServiceCenterService } from './service-center.service';
import { BaseRepository } from './base.repository';
import { ProjectResourcesService } from './project-resources.service';
import { ResponsibilityLedgerService } from './responsibility-ledger.service';
import { GridSyncService } from './grid-sync.service';
import { GridSyncAutomation } from './grid-sync.automation';
import { StaffAccountsService } from './staff-accounts.service';
import { PgDirectoryService } from './pg-directory.service';
import { SubsystemCatalogService } from './subsystem-catalog.service';
import { ContractResponsibilitiesService } from './contract-responsibilities.service';
import { ResponsibilityBatchCreateService } from './responsibility-batch-create.service';
import { ProjectSetupService } from './project-setup.service';
import { ProjectDirectoryIndexService } from './project-directory-index.service';
import { SubsystemCreateService } from './subsystem-create.service';
import { SubsystemManageService } from './subsystem-manage.service';
import { SubsystemNumberService } from './subsystem-number.service';
@Module({
  controllers: [ServiceCenterController, AdminPermissionsController],
  exports: [BaseRepository, PgDirectoryService, SubsystemCatalogService, SubsystemCreateService, SubsystemManageService, SubsystemNumberService, ProjectSetupService],
  providers: [
    PermissionAuditService,
    ServiceCenterService,
    BaseRepository,
    ProjectResourcesService,
    SubsystemCatalogService,
    SubsystemCreateService,
    SubsystemManageService,
    SubsystemNumberService,
    ResponsibilityLedgerService,
    ContractResponsibilitiesService,
    ResponsibilityBatchCreateService,
    GridSyncService,
    GridSyncAutomation,
    StaffAccountsService,
    PgDirectoryService,
    ProjectSetupService,
    ProjectDirectoryIndexService,
  ],
})
export class ServiceCenterModule {}
