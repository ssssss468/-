import { Controller, Get, Post, Put, Body, Param, Req, Inject, BadRequestException, NotFoundException } from '@nestjs/common';
import { NeedLogin, CanRole, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { eq, desc } from 'drizzle-orm';
import { subsystemInput } from '@shared/delivery-source/subsystem-rules';
import { serviceSubsystem, serviceProject, contract } from '../../database/schema';
import { DeliveryDirectoryService } from '../../../directory.service';
const input = subsystemInput;
@Controller('api/delivery-migrated/subsystem-management')
@NeedLogin()
export class SubsystemController {
    constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase, private readonly directory: DeliveryDirectoryService) { }
    @CanRole(['aiservice_admin', 'delivery_manager'])
    @Get()
    async list() { return this.db.select().from(serviceSubsystem).orderBy(desc(serviceSubsystem.createdAt)); }
    @CanRole(['aiservice_admin', 'delivery_manager'])
    @Get('options')
    async options() { const directory = this.directory.start(); return { directory, projects: await this.db.select({ id: serviceProject.id, name: serviceProject.name }).from(serviceProject), contracts: await this.db.select({ id: contract.id, name: contract.docNo }).from(contract) }; }
    async validate(body: unknown) { const result = input.safeParse(body); if (!result.success)
        throw new BadRequestException('请完整填写子系统名称、关联项目、销售合同、软件系统、所属平台'); const value = result.data; if (value.productType === '人行门禁系统')
        value.parkingSpaceCount = null; if (value.productType !== '停车收费系统')
        value.channelCount = null; const projects = await this.db.select({ id: serviceProject.id }).from(serviceProject).where(eq(serviceProject.id, value.projectId)); const contracts = await this.db.select({ id: contract.id }).from(contract).where(eq(contract.id, value.contractId)); if (!projects.length || !contracts.length)
        throw new BadRequestException('关联项目或合同不存在'); return value; }
    @CanRole(['aiservice_admin', 'delivery_manager'])
    @Post()
    async create(
    @Body()
    body: unknown,
    @Req()
    req: Request) { const value = await this.validate(body); if (value.parkcode)
        throw new BadRequestException('创建子系统时车场编码必须为空'); return (await this.db.insert(serviceSubsystem).values({ ...value, parkcode: null, createdBy: req.userContext.userId, updatedBy: req.userContext.userId }).returning())[0]; }
    @CanRole(['aiservice_admin', 'delivery_manager'])
    @Put(':id')
    async update(
    @Param('id')
    id: string,
    @Body()
    body: unknown,
    @Req()
    req: Request) { const value = await this.validate(body); const before = await this.db.select().from(serviceSubsystem).where(eq(serviceSubsystem.id, id)).limit(1); if (!before.length)
        throw new NotFoundException('子系统不存在'); if ((value.parkcode || '') !== (before[0].parkcode || ''))
        throw new BadRequestException('云车场同步接口尚未接入，无法校验车场编码；请先确认编码正确，原数据未改动'); const rows = await this.db.update(serviceSubsystem).set({ ...value, updatedBy: req.userContext.userId, updatedAt: new Date() }).where(eq(serviceSubsystem.id, id)).returning(); if (!rows.length)
        throw new NotFoundException('子系统不存在'); return rows[0]; }
}
