import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { LicenseController } from './license.controller';
import { LicenseApprovalService } from './license-approval.service';
import { SubsystemController } from './subsystem.controller';
import { ServiceCenterModule } from '../../../../service-center/service-center.module';
@Module({
  imports: [HttpModule, ServiceCenterModule],
  controllers: [SubsystemController, LicenseController],
  providers: [LicenseApprovalService],
})
export class SubsystemModule {
}
