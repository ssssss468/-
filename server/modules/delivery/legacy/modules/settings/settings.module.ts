import { Module } from '@nestjs/common';
import {
  DeliveryPermissionController,
  InternalStaffRolesController,
} from './delivery-permission.controller';
import { DeliveryPermissionService } from './delivery-permission.service';
import { RoleManagementController } from './role-management.controller';
import { RoleManagementService } from './role-management.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

@Module({
  controllers: [
    SettingsController,
    RoleManagementController,
    DeliveryPermissionController,
    InternalStaffRolesController,
  ],
  providers: [
    SettingsService,
    RoleManagementService,
    DeliveryPermissionService,
  ],
  exports: [SettingsService, DeliveryPermissionService],
})
export class SettingsModule {}
