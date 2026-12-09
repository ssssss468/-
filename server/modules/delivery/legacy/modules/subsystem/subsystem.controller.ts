import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Req,
  Inject,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  NeedLogin,
  CanRole,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { desc, eq } from 'drizzle-orm';
import type { Request } from 'express';
import { serviceSubsystem, serviceProject, contract } from '../../database/schema';
import { subsystemInput } from '@shared/delivery-source/subsystem-rules';

@Controller('api/delivery-migrated/subsystem-management')
@NeedLogin()
export class SubsystemController {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get()
  list() {
    return this.db
      .select()
      .from(serviceSubsystem)
      .orderBy(desc(serviceSubsystem.createdAt));
  }

  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get('options')
  async options() {
    const projects = await this.db
      .select({ id: serviceProject.id, name: serviceProject.name })
      .from(serviceProject);
    const contracts = await this.db
      .select({ id: contract.id, docNo: contract.docNo })
      .from(contract);
    return { projects, contracts };
  }

  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Post()
  async create(@Req() req: Request, @Body() body: unknown) {
    const parsed = subsystemInput.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '参数不正确');
    }
    const v = parsed.data;
    await this.assertProjectAndContract(v.projectId, v.contractId);
    if (v.parkcode && v.parkcode.trim() !== '') {
      throw new BadRequestException('创建时车场编码必须为空');
    }
    const userId = req.userContext.userId;
    const parkingSpaceCount =
      v.productType === '人行门禁系统' ? null : v.parkingSpaceCount ?? null;
    const channelCount =
      v.productType === '停车收费系统' ? v.channelCount ?? null : null;
    const rows = await this.db
      .insert(serviceSubsystem)
      .values({
        name: v.name,
        projectId: v.projectId,
        contractId: v.contractId,
        productType: v.productType,
        systemSoftware: v.systemSoftware,
        authorizationTime: v.authorizationTime ?? null,
        parkcode: '',
        parkingSpaceCount,
        channelCount,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    return rows[0];
  }

  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Put(':id')
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = subsystemInput.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '参数不正确');
    }
    const v = parsed.data;
    const existing = await this.db
      .select()
      .from(serviceSubsystem)
      .where(eq(serviceSubsystem.id, id))
      .limit(1);
    if (!existing.length) throw new NotFoundException('子系统不存在');
    if ((v.parkcode ?? '').trim() !== (existing[0].parkcode ?? '').trim()) {
      throw new BadRequestException('云车场同步接口尚未接入');
    }
    await this.assertProjectAndContract(v.projectId, v.contractId);
    const userId = req.userContext.userId;
    const parkingSpaceCount =
      v.productType === '人行门禁系统' ? null : v.parkingSpaceCount ?? null;
    const channelCount =
      v.productType === '停车收费系统' ? v.channelCount ?? null : null;
    const rows = await this.db
      .update(serviceSubsystem)
      .set({
        name: v.name,
        projectId: v.projectId,
        contractId: v.contractId,
        productType: v.productType,
        systemSoftware: v.systemSoftware,
        authorizationTime: v.authorizationTime ?? null,
        parkingSpaceCount,
        channelCount,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(eq(serviceSubsystem.id, id))
      .returning();
    return rows[0];
  }

  private async assertProjectAndContract(projectId: string, contractId: string) {
    const project = await this.db
      .select({ id: serviceProject.id })
      .from(serviceProject)
      .where(eq(serviceProject.id, projectId))
      .limit(1);
    if (!project.length) throw new BadRequestException('关联项目不存在');
    const contractRow = await this.db
      .select({ id: contract.id })
      .from(contract)
      .where(eq(contract.id, contractId))
      .limit(1);
    if (!contractRow.length) throw new BadRequestException('销售合同不存在');
  }
}
