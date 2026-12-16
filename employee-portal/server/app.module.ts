import { Module } from '@nestjs/common';
import { PlatformModule } from '@lark-apaas/fullstack-nestjs-core';
import { PortalApiController, PortalViewController, PortalAssetsController } from './portal.controller';

@Module({
  imports: [PlatformModule.forRoot({ disableSwagger: true })],
  controllers: [PortalApiController, PortalAssetsController, PortalViewController],
})
export class AppModule {}
