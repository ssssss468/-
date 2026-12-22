import { Body, Controller, Get, Header, Param, Post, Query, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { GridAssociationCreateService } from './grid-association-create.service';

@Controller(['api/delivery-migrated/project-association', 'openapi/employee/delivery-migrated/project-association'])
@NeedLogin()
export class GridAssociationCreateController {
  constructor(private readonly service: GridAssociationCreateService) {}

  @Get(':id/create-options')
  @Header('Cache-Control', 'private, no-store')
  options(@Param('id') id: string, @Query('kind') kind: string | undefined, @Query('projectId') projectId: string | undefined, @Req() req: Request) {
    return this.service.options(id, req.userContext.userId, req.userContext.roles || [], kind, projectId);
  }

  @Get(':id/resolve-project-address')
  @Header('Cache-Control', 'private, no-store')
  resolveProjectAddress(@Param('id') id: string, @Query('address') address: string, @Req() req: Request) {
    return this.service.resolveProjectAddress(id, address, req.userContext.userId, req.userContext.roles || []);
  }

  @Post(':id/create-project')
  @Header('Cache-Control', 'private, no-store')
  project(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.createProject(id, body, req.userContext.userId, req.userContext.roles || []);
  }

  @Post(':id/create-subsystem')
  @Header('Cache-Control', 'private, no-store')
  subsystem(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.createSubsystem(id, body, req.userContext.userId,
      req.userContext.roles || [], req.userContext.userName);
  }
}
