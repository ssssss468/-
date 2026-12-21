import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { isEntityKey, PROJECT_RESOURCE_KEYS, type EntityKey, type ProjectResourceKey } from '@shared/api.interface';
import { adminAccess, canManageAdminAccess, requireAdminAccess, sectionForEntity } from './admin-access';
import { ProjectResourcesService } from './project-resources.service';
import { ServiceCenterService } from './service-center.service';
import { HandoverDto, ListQueryDto, SaveRecordDto } from './service-center.dto';
import { CreateResponsibilityBatchDto, ContractResponsibilityBatchQueryDto, ContractResponsibilityQueryDto, ResponsibilityClauseQueryDto, ResponsibilityLedgerQueryDto } from './responsibility-query.dto';
import { ResponsibilityLedgerService } from './responsibility-ledger.service';
import { ContractResponsibilitiesService } from './contract-responsibilities.service';
import { StaffAccountsService } from './staff-accounts.service';
import { ResponsibilityBatchCreateService } from './responsibility-batch-create.service';
import { ProjectSetupService } from './project-setup.service';
import { ProjectAddressQueryDto } from './project-setup.dto';

function authorizedEntity(req: Request, value: string, action: 'read' | 'write' = 'read'): EntityKey {
  if (!isEntityKey(value)) throw new BadRequestException('资料类型不存在');
  requireAdminAccess(req, sectionForEntity(value), action);
  return value;
}

@Controller(['api/service-center', 'openapi/employee/service-center'])
@NeedLogin()
export class ServiceCenterController {
  constructor(
    private readonly service: ServiceCenterService,
    private readonly resources: ProjectResourcesService,
    private readonly ledger: ResponsibilityLedgerService,
    private readonly staffAccounts: StaffAccountsService,
    private readonly contractResponsibilities: ContractResponsibilitiesService,
    private readonly batchCreate: ResponsibilityBatchCreateService,
    private readonly projectSetup: ProjectSetupService,
  ) {}

  @Get('projects/resolve-address')
  @Header('Cache-Control', 'private, no-store')
  resolveProjectAddress(@Req() req: Request, @Query() query: ProjectAddressQueryDto) {
    requireAdminAccess(req, 'projects', 'write');
    return this.projectSetup.resolve(query.address, query.demo);
  }

  @Get('projects/area-counts')
  @Header('Cache-Control', 'private, no-store')
  projectAreaCounts(@Req() req: Request, @Query() query: ListQueryDto) {
    requireAdminAccess(req, 'projects');
    requireAdminAccess(req, 'grids');
    return this.service.projectAreaCounts(query.demo);
  }

  @Get('staff/feishu-users')
  @Header('Cache-Control', 'private, no-store')
  searchStaffAccounts(@Req() req: Request, @Query('query') query?: string) {
    requireAdminAccess(req, 'staff', 'write');
    return this.staffAccounts.search(query);
  }

  /** staff/grids 已改为妙搭 PG 读写，不再依赖 Base 写入环境开关 */
  private static readonly PG_WRITE_SECTIONS: readonly string[] = ['staff', 'grids'];

  @Get('metadata')
  metadata(@Req() req: Request) {
    const access = adminAccess(req);
    const data = this.service.metadata();
    const baseWrites: boolean = data.writesEnabled;
    const writeSections: string[] = access.write as string[];
    const canPgWrite: boolean = writeSections.some((section: string) =>
      ServiceCenterController.PG_WRITE_SECTIONS.includes(section));
    return {
      ...data,
      access,
      responsibilityBatchCreatesEnabled: Boolean(data.responsibilityBatchCreatesEnabled && canManageAdminAccess(req)),
      writesEnabled: (baseWrites || canPgWrite) && access.write.length > 0,
      entities: data.entities.filter((item) => access.read.includes(sectionForEntity(item.key))).map((item) => {
        const section: string = sectionForEntity(item.key);
        const writable: boolean = writeSections.includes(section) &&
          (ServiceCenterController.PG_WRITE_SECTIONS.includes(section) || baseWrites);
        return { ...item, readOnly: item.readOnly || !writable };
      }),
    };
  }

  @Get('responsibilities')
  responsibilities(@Req() req: Request, @Query() query: ResponsibilityLedgerQueryDto) {
    requireAdminAccess(req, 'responsibilities');
    return this.ledger.list(query);
  }

  @Get('responsibility-clauses')
  @Header('Cache-Control', 'private, no-store')
  responsibilityClauses(@Req() req: Request, @Query() query: ResponsibilityClauseQueryDto) {
    requireAdminAccess(req, 'responsibilities');
    return this.ledger.clauses(query);
  }

  @Get('responsibility-contracts')
  @Header('Cache-Control', 'private, no-store')
  responsibilityContracts(@Req() req: Request, @Query() query: ContractResponsibilityQueryDto) {
    requireAdminAccess(req, query.projectId ? 'projects' : 'responsibilities');
    return this.contractResponsibilities.list(query);
  }

  @Get('responsibility-contracts/batches')
  @Header('Cache-Control', 'private, no-store')
  responsibilityContractBatches(@Req() req: Request, @Query() query: ContractResponsibilityBatchQueryDto) {
    requireAdminAccess(req, query.projectId ? 'projects' : 'responsibilities');
    return this.contractResponsibilities.batches(query);
  }

  @Post('responsibility-contracts/batches')
  @Header('Cache-Control', 'private, no-store')
  createResponsibilityBatch(@Req() req: Request, @Body() body: CreateResponsibilityBatchDto) {
    requireAdminAccess(req, body.projectId ? 'projects' : 'responsibilities');
    if (!canManageAdminAccess(req)) throw new ForbiddenException('仅管理员可以新增批次服务责任');
    return this.batchCreate.create(body, req.userContext.userId);
  }

  @Get('responsibility-contracts/clauses/:clauseId')
  @Header('Cache-Control', 'private, no-store')
  responsibilityContractClause(@Req() req: Request, @Param('clauseId') clauseId: string,
    @Query() query: ContractResponsibilityQueryDto) {
    requireAdminAccess(req, query.projectId ? 'projects' : 'responsibilities');
    return this.contractResponsibilities.clause(clauseId, query);
  }

  @Get('projects/:id/resources/:kind')
  projectResources(@Req() req: Request, @Param('id') id: string, @Param('kind') kind: string, @Query() query: ListQueryDto) {
    requireAdminAccess(req, 'projects');
    if (!(PROJECT_RESOURCE_KEYS as readonly string[]).includes(kind))
      throw new BadRequestException('项目资料类型不存在');
    return this.resources.read(id, kind as ProjectResourceKey, query);
  }

  @Post('projects/:id/handover')
  handover(@Req() req: Request, @Param('id') id: string, @Body() body: HandoverDto) {
    requireAdminAccess(req, 'projects', 'write');
    return this.service.handover(id, body);
  }

  @Get('records/:key')
  list(@Req() req: Request, @Param('key') key: string, @Query() query: ListQueryDto) {
    const entity = authorizedEntity(req, key);
    if (query.gridIds !== undefined) requireAdminAccess(req, 'grids');
    return this.service.list(entity, query);
  }

  @Get('records/:key/:id')
  get(@Req() req: Request, @Param('key') key: string, @Param('id') id: string) {
    return this.service.get(authorizedEntity(req, key), id);
  }

  @Post('records/:key')
  create(@Req() req: Request, @Param('key') key: string, @Query() query: ListQueryDto, @Body() body: SaveRecordDto) {
    const entity = authorizedEntity(req, key, 'write');
    if (body.projectContact) requireAdminAccess(req, 'contacts', 'write');
    if (query.demo && !this.service.metadata().demoWritesOnly) {
      throw new BadRequestException('当前使用正式资料管理，请在正式模式下新增。');
    }
    return this.service.save(entity, body, undefined, query.demo);
  }

  @Patch('records/:key/:id')
  update(@Req() req: Request, @Param('key') key: string, @Param('id') id: string, @Body() body: SaveRecordDto) {
    const entity = authorizedEntity(req, key, 'write');
    if (body.projectContact) requireAdminAccess(req, 'contacts', 'write');
    return this.service.save(entity, body, id);
  }
}
