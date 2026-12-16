import { Module } from '@nestjs/common';
import { PlatformModule } from '@lark-apaas/fullstack-nestjs-core';
import { PortalApiController, PortalViewController, PortalAssetsController, PortalUploadGuard } from './portal.controller';

@Module({
  imports: [PlatformModule.forRoot()],
  controllers: [PortalApiController, PortalAssetsController, PortalViewController],
  providers: [PortalUploadGuard],
})
export class AppModule {}
