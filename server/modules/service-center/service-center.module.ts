import { Module } from '@nestjs/common';
import { ServiceCenterController } from './service-center.controller';
import { ServiceCenterService } from './service-center.service';
import { BaseRepository } from './base.repository';
@Module({
  controllers: [ServiceCenterController],
  providers: [ServiceCenterService, BaseRepository],
})
export class ServiceCenterModule {}
