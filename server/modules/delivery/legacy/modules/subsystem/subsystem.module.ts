import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { LicenseController } from './license.controller';
import { LicenseApprovalService } from './license-approval.service';
import { SubsystemController } from './subsystem.controller';
import { ServiceCenterModule } from '../../../../service-center/service-center.module';
import { LicenseSubsystemSourceService } from './license-subsystem-source.service';
import { LicenseFilesService } from './license-files.service';
import { LicenseInputSourceService } from './license-input-source.service';
@Module({
  imports: [HttpModule, ServiceCenterModule],
  controllers: [SubsystemController, LicenseController],
  providers: [LicenseApprovalService, LicenseSubsystemSourceService, LicenseFilesService, LicenseInputSourceService],
})
export class SubsystemModule {
}
