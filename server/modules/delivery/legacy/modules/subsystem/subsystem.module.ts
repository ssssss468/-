import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { LicenseController } from './license.controller';
import { SubsystemController } from './subsystem.controller';
@Module({ imports: [HttpModule], controllers: [SubsystemController, LicenseController] })
export class SubsystemModule {
}
