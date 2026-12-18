import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { ArchivePickerList } from '@shared/delivery-source/archive-options';
import { DeliveryArchiveService } from './delivery-archive.service';

@Controller(['api/delivery-migrated/delivery-archives', 'openapi/employee/delivery-migrated/delivery-archives'])
@NeedLogin()
export class DeliveryArchiveController {
  constructor(private readonly service: DeliveryArchiveService) {}

  @Get('parties')
  async parties(@Query('search') search?: string): Promise<ArchivePickerList> {
    return { items: await this.service.parties(search) };
  }

  @Post('parties')
  createParty(@Body() body: unknown) {
    return this.service.createParty(body);
  }

  @Get('contacts')
  async contacts(@Query('search') search?: string): Promise<ArchivePickerList> {
    return { items: await this.service.contacts(search) };
  }

  @Post('contacts')
  createContact(@Body() body: unknown) {
    return this.service.createContact(body);
  }
}
