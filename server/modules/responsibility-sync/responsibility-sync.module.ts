import { Module } from '@nestjs/common';
import { ServiceCenterModule } from '../service-center/service-center.module';
import { ContractSourceClient } from './contract-source.client';
import { ContractOcrService } from './contract-ocr.service';
import { ResponsibilitySyncStore } from './sync-store';
import { ResponsibilitySyncService } from './responsibility-sync.service';
import { ResponsibilitySyncAutomation } from './responsibility-sync.automation';
import { ResponsibilitySyncController } from './responsibility-sync.controller';

@Module({ imports: [ServiceCenterModule], controllers: [ResponsibilitySyncController], providers: [ContractSourceClient, ContractOcrService,
  ResponsibilitySyncStore, ResponsibilitySyncService, ResponsibilitySyncAutomation] })
export class ResponsibilitySyncModule {}
