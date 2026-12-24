import { LicenseMaterialsService } from './license-materials.service';
import { ErpContractService } from '../../../erp-contract.service';
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { LicenseController } from './license.controller';
import { LicenseApprovalService } from './license-approval.service';
import { LicenseParkCodeBackfillService } from './license-parkcode-backfill.service';
import { SubsystemController } from './subsystem.controller';
import { ServiceCenterModule } from '../../../../service-center/service-center.module';
import { LicenseSubsystemSourceService } from './license-subsystem-source.service';
import { LicenseFilesService } from './license-files.service';
import { LicenseInputSourceService } from './license-input-source.service';
import { LicenseApplicantDirectoryService } from './license-applicant-directory.service';
import { LicenseServiceCompanyService } from './license-service-company.service';
import { LicenseCloudChannelService } from './license-cloud-channel.service';
import { DebugReadinessModule } from '../../../debug-readiness.module';
@Module({
  imports: [HttpModule, ServiceCenterModule, DebugReadinessModule],
  controllers: [SubsystemController, LicenseController],
  providers: [LicenseMaterialsService, ErpContractService, LicenseApprovalService, LicenseParkCodeBackfillService, LicenseSubsystemSourceService, LicenseFilesService, LicenseInputSourceService, LicenseServiceCompanyService, LicenseCloudChannelService, LicenseApplicantDirectoryService],
  exports: [LicenseApprovalService, ErpContractService],
})
export class SubsystemModule {
}
