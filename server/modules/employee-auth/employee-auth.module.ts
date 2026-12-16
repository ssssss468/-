import { Module } from '@nestjs/common';
import { DeliveryDirectoryModule } from '../delivery/directory.module';
import { WorkOrdersModule } from '../work-orders/work-orders.module';
import { EmployeeAuthService } from './employee-auth.service';
import { EmployeeAuthController } from './employee-auth.controller';
import { EmployeeIdentityGuard } from './employee-identity.guard';
import { EmployeeBridgeAuthController } from './employee-bridge-auth.controller';
import { EmployeeUiController } from './employee-ui.controller';

@Module({
  imports: [DeliveryDirectoryModule, WorkOrdersModule],
  controllers: [EmployeeAuthController, EmployeeBridgeAuthController, EmployeeUiController],
  providers: [EmployeeAuthService, EmployeeIdentityGuard],
  exports: [EmployeeAuthService, EmployeeIdentityGuard],
})
export class EmployeeAuthModule {}
