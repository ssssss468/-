import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { NeedLogin,CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type {
  Contact,
  Contract,
  Customer,
  Device,
  Grid,
  PageResponse,
  Project,
  Provider,
  Staff,
} from '@shared/delivery-source/api.interface';
import {
  ArchiveQueryDto,
  ArchiveStatusDto,
  ContractQueryDto,
  DeviceStatusDto,
  SaveContactDto,
  SaveContractDto,
  SaveCustomerDto,
  SaveDeviceDto,
  SaveGridDto,
  SaveProviderDto,
  SaveStaffDto,
} from './archive.dto';
import { ArchiveService, type ArchiveWriteResult } from './archive.service';

/** 档案层：客户 / 联系人 / 商机合同 / 设备 / 网格 / 人员 / 服务商 */
@Controller(['api/delivery-migrated/archive', 'openapi/employee/delivery-migrated/archive'])
@NeedLogin()
export class ArchiveController {
  constructor(private readonly archiveService: ArchiveService) {}

  // ==================== 客户 ====================
  @Get('customers')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listCustomers(@Query() query: ArchiveQueryDto): Promise<PageResponse<Customer>> {
    return this.archiveService.listCustomers(query);
  }

  @Get('customers/options')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listCustomerOptions(): Promise<Customer[]> {
    return this.archiveService.listCustomerOptions();
  }

  @NeedLogin()
  @Post('customers')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createCustomer(@Body() dto: SaveCustomerDto): Promise<ArchiveWriteResult> {
    return this.archiveService.createCustomer(dto);
  }

  @NeedLogin()
  @Patch('customers/:id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateCustomerStatus(
    @Param('id') id: string,
    @Body() dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateCustomerStatus(id, dto);
  }

  @NeedLogin()
  @Patch('customers/:id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateCustomer(
    @Param('id') id: string,
    @Body() dto: SaveCustomerDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateCustomer(id, dto);
  }

  // ==================== 联系人 ====================
  @Get('contacts')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listContacts(@Query() query: ArchiveQueryDto): Promise<PageResponse<Contact>> {
    return this.archiveService.listContacts(query);
  }

  @NeedLogin()
  @Post('contacts')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createContact(@Body() dto: SaveContactDto): Promise<ArchiveWriteResult> {
    return this.archiveService.createContact(dto);
  }

  @NeedLogin()
  @Patch('contacts/:id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateContactStatus(
    @Param('id') id: string,
    @Body() dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateContactStatus(id, dto);
  }

  @NeedLogin()
  @Patch('contacts/:id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateContact(
    @Param('id') id: string,
    @Body() dto: SaveContactDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateContact(id, dto);
  }

  // ==================== 商机 / 合同 ====================
  @Get('contracts')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listContracts(@Query() query: ContractQueryDto): Promise<PageResponse<Contract>> {
    return this.archiveService.listContracts(query);
  }

  @Get('contracts/options')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listContractOptions(): Promise<Contract[]> {
    return this.archiveService.listContractOptions();
  }

  @NeedLogin()
  @Post('contracts')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createContract(@Body() dto: SaveContractDto): Promise<ArchiveWriteResult> {
    return this.archiveService.createContract(dto);
  }

  @NeedLogin()
  @Patch('contracts/:id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateContractStatus(
    @Param('id') id: string,
    @Body() dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateContractStatus(id, dto);
  }

  @NeedLogin()
  @Patch('contracts/:id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateContract(
    @Param('id') id: string,
    @Body() dto: SaveContractDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateContract(id, dto);
  }

  // ==================== 设备台账 ====================
  @Get('devices')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listDevices(@Query() query: ArchiveQueryDto): Promise<PageResponse<Device>> {
    return this.archiveService.listDevices(query);
  }

  @NeedLogin()
  @Post('devices')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createDevice(@Body() dto: SaveDeviceDto): Promise<ArchiveWriteResult> {
    return this.archiveService.createDevice(dto);
  }

  @NeedLogin()
  @Patch('devices/:id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateDeviceStatus(
    @Param('id') id: string,
    @Body() dto: DeviceStatusDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateDeviceStatus(id, dto);
  }

  @NeedLogin()
  @Patch('devices/:id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateDevice(
    @Param('id') id: string,
    @Body() dto: SaveDeviceDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateDevice(id, dto);
  }

  // ==================== 服务网格 ====================
  @Get('grids')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listGrids(@Query() query: ArchiveQueryDto): Promise<PageResponse<Grid>> {
    return this.archiveService.listGrids(query);
  }

  @Get('grids/options')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listGridOptions(): Promise<Grid[]> {
    return this.archiveService.listGridOptions();
  }

  @NeedLogin()
  @Post('grids')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createGrid(@Body() dto: SaveGridDto): Promise<ArchiveWriteResult> {
    return this.archiveService.createGrid(dto);
  }

  @NeedLogin()
  @Patch('grids/:id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateGridStatus(
    @Param('id') id: string,
    @Body() dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateGridStatus(id, dto);
  }

  @NeedLogin()
  @Patch('grids/:id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateGrid(
    @Param('id') id: string,
    @Body() dto: SaveGridDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateGrid(id, dto);
  }

  // ==================== 人员档案 ====================
  @Get('staffs')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listStaffs(@Query() query: ArchiveQueryDto): Promise<PageResponse<Staff>> {
    return this.archiveService.listStaffs(query);
  }

  @Get('staffs/options')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listStaffOptions(): Promise<Staff[]> {
    return this.archiveService.listStaffOptions();
  }

  @NeedLogin()
  @Post('staffs')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createStaff(@Body() dto: SaveStaffDto): Promise<ArchiveWriteResult> {
    return this.archiveService.createStaff(dto);
  }

  @NeedLogin()
  @Patch('staffs/:id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateStaffStatus(
    @Param('id') id: string,
    @Body() dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateStaffStatus(id, dto);
  }

  @NeedLogin()
  @Patch('staffs/:id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateStaff(
    @Param('id') id: string,
    @Body() dto: SaveStaffDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateStaff(id, dto);
  }

  // ==================== 服务商 ====================
  @Get('providers')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listProviders(@Query() query: ArchiveQueryDto): Promise<PageResponse<Provider>> {
    return this.archiveService.listProviders(query);
  }

  @Get('providers/options')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listProviderOptions(): Promise<Provider[]> {
    return this.archiveService.listProviderOptions();
  }

  @NeedLogin()
  @Post('providers')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createProvider(@Body() dto: SaveProviderDto): Promise<ArchiveWriteResult> {
    return this.archiveService.createProvider(dto);
  }

  @NeedLogin()
  @Patch('providers/:id/status')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateProviderStatus(
    @Param('id') id: string,
    @Body() dto: ArchiveStatusDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateProviderStatus(id, dto);
  }

  @NeedLogin()
  @Patch('providers/:id')
  @CanRole(['aiservice_admin','delivery_manager'])
  async updateProvider(
    @Param('id') id: string,
    @Body() dto: SaveProviderDto,
  ): Promise<ArchiveWriteResult> {
    return this.archiveService.updateProvider(id, dto);
  }

  // ==================== 项目下拉 ====================
  @Get('projects/options')
  @CanRole(['aiservice_admin','delivery_manager'])
  async listProjectOptions(): Promise<Project[]> {
    return this.archiveService.listProjectOptions();
  }
}
