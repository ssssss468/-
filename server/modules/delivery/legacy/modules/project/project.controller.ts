import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { NeedLogin,CanRole } from '@lark-apaas/fullstack-nestjs-core';

import type {
  Contract,
  Device,
  PageResponse,
  Project,
  TicketItem,
} from '@shared/delivery-source/api.interface';

import {
  CreateProjectDto,
  ProjectQueryDto,
  UpdateProjectDto,
  UpdateProjectStatusDto,
} from './project.dto';
import { ProjectService } from './project.service';

@Controller(['api/delivery-migrated/projects', 'openapi/employee/delivery-migrated/projects'])
@NeedLogin()
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Get()
  @CanRole(['aiservice_admin','delivery_manager'])
  async listProjects(
    @Query() query: ProjectQueryDto,
  ): Promise<PageResponse<Project>> {
    return this.projectService.listProjects(query);
  }

  @Post()
  @CanRole(['aiservice_admin','delivery_manager'])
  async createProject(@Body() dto: CreateProjectDto): Promise<Project> {
    return this.projectService.createProject(dto);
  }

  @Get(':id/contracts')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listProjectContracts(
    @Param('id') id: string,
  ): Promise<Contract[]> {
    return this.projectService.listContractsByProject(id);
  }

  @Get(':id/devices')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listProjectDevices(@Param('id') id: string): Promise<Device[]> {
    return this.projectService.listDevicesByProject(id);
  }

  @Get(':id/tickets')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listProjectTickets(@Param('id') id: string): Promise<TicketItem[]> {
    return this.projectService.listTicketsByProject(id);
  }

  @Get(':id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async getProject(@Param('id') id: string): Promise<Project> {
    return this.projectService.getProject(id);
  }

  @Patch(':id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateProject(
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ): Promise<Project> {
    return this.projectService.updateProject(id, dto);
  }

  @Delete(':id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async deleteProject(@Param('id') id: string): Promise<void> {
    await this.projectService.deleteProject(id);
  }

  @Post(':id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async changeStatus(
    @Param('id') id: string,
    @Body() dto: UpdateProjectStatusDto,
  ): Promise<Project> {
    return this.projectService.changeStatus(id, dto.status);
  }
}
