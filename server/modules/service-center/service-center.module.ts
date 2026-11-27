import { Module } from '@nestjs/common';
import { ServiceCenterController } from './service-center.controller';
import { ServiceCenterService } from './service-center.service';
import { BaseRepository } from './base.repository';
import { ProjectResourcesService } from './project-resources.service';
import { ResponsibilityLedgerService } from './responsibility-ledger.service';
@Module({
  controllers: [ServiceCenterController],
  providers: [
    ServiceCenterService,
    BaseRepository,
    ProjectResourcesService,
    ResponsibilityLedgerService,
  ],
})
export class ServiceCenterModule {}
