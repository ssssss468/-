import { Module } from '@nestjs/common';
import { ServiceCenterModule } from '../service-center/service-center.module';
import { DebugReadinessService } from './debug-readiness.service';

@Module({
  imports: [ServiceCenterModule],
  providers: [DebugReadinessService],
  exports: [DebugReadinessService],
})
export class DebugReadinessModule {}
