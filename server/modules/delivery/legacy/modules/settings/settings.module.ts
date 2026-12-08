import { Module } from '@nestjs/common';
import { RoleManagementController } from './role-management.controller';
import { RoleManagementService } from './role-management.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

@Module({
  controllers: [SettingsController, RoleManagementController],
  providers: [SettingsService, RoleManagementService],
  exports: [SettingsService],
})
export class SettingsModule {}
