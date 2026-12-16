import { EmployeeFileResponseInterceptor } from './modules/employee-auth/employee-files';
import {DeliveryModule} from './modules/delivery/delivery.module';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { PlatformModule } from '@lark-apaas/fullstack-nestjs-core';

import { GlobalExceptionFilter } from './common/filters/exception.filter';
import { ViewModule } from './modules/view/view.module';
import { WorkOrdersModule } from './modules/work-orders/work-orders.module';
import { ServiceCenterModule } from './modules/service-center/service-center.module';
import { ResponsibilitySyncModule } from './modules/responsibility-sync/responsibility-sync.module';
import { EmployeeAuthModule } from './modules/employee-auth/employee-auth.module';
import { EmployeeIdentityGuard } from './modules/employee-auth/employee-identity.guard';
import { EmployeeSqlContextInterceptor } from './modules/employee-auth/employee-sql-context';

@Module({
  imports: [
    // 平台 Module，提供平台能力
    PlatformModule.forRoot(),
    // ====== @route-section: business-modules START ======
    ServiceCenterModule,
    ResponsibilitySyncModule,
    EmployeeAuthModule,
    WorkOrdersModule,
    DeliveryModule,
    // Place all business modules here.Do NOT add fallback modules here.
    // ====== @route-section: business-modules END ======

    // ⚠️ @route-order: last
    // ViewModule is the fallback route module, must be registered last.
    ViewModule,
  ],
  providers: [
    { provide: APP_GUARD, useExisting: EmployeeIdentityGuard },
    { provide: APP_INTERCEPTOR, useClass: EmployeeSqlContextInterceptor },
    { provide: APP_INTERCEPTOR, useExisting: EmployeeFileResponseInterceptor },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
