import { Module } from '@nestjs/common';
import { ServiceCenterModule } from '../service-center/service-center.module';
import { CustomerPilotBridge } from './customer-pilot-bridge.controller';
import { CustomerAccess } from './customer-access';
import { CustomerSms } from './customer-sms';
import { CustomerProjectContacts } from './customer-project-contacts';
import { CustomerWorkOrdersController } from './customer-work-orders.controller';
import { WorkDirectory } from './work-directory';
import { WorkArchiveController } from './work-archive.controller';
import { WorkOrdersController } from './work-orders.controller';
import { WorkOrdersService } from './work-orders.service';
import { WorkStore } from './work-store';

@Module({
  imports: [ServiceCenterModule],
  controllers: [WorkOrdersController, WorkArchiveController, CustomerWorkOrdersController, CustomerPilotBridge],
  providers: [WorkStore, WorkDirectory, WorkOrdersService, CustomerAccess, CustomerSms, CustomerProjectContacts],
  exports: [CustomerSms],
})
export class WorkOrdersModule {}
