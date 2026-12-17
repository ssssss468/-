import { Body, Controller, Get, Header, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { EmployeeAuthService, employeeLoginEnabled } from './employee-auth.service';
import { employeeSubject } from './employee-actor';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { employeeSmsGatewayStatus } from '../work-orders/employee-sms-gateway';

@Controller('api/employee-auth')
export class EmployeeAuthController {
  constructor(private readonly access: EmployeeAuthService) {}

  @Get('sms-gateway-status')
  @NeedLogin()
  @CanRole(['aiservice_admin'])
  @Header('Cache-Control', 'private, no-store')
  gatewayStatus() { return employeeSmsGatewayStatus(); }

  @Get('session')
  @Header('Cache-Control', 'private, no-store')
  async session(@Req() req: Request, @Query('mode') mode?: string) {
    if (!employeeLoginEnabled()) return { enabled: false, authenticated: false };
    const person = mode === 'sms' ? await this.access.fromRequest(req) : null;
    return {
      enabled: true,
      authenticated: mode === 'sms' ? !!person : !!req.userContext.userId,
      mode: mode === 'sms' ? 'sms' : 'feishu',
      staffName: mode === 'sms' ? person?.name ?? null : req.userContext.userName || null,
      uploadPrefix: person ? 'employee-uploads/' + (person.platformUserId || employeeSubject(person.id)) + '/' : null,
    };
  }

  @Post('send')
  @Header('Cache-Control', 'private, no-store')
  send(@Req() req: Request, @Body() body: { phone?: unknown }) {
    this.access.mutationOrigin(req);
    return this.access.send(body.phone);
  }

  @Post('login')
  @Header('Cache-Control', 'private, no-store')
  login(@Req() req: Request, @Body() body: { phone?: unknown; code?: unknown }, @Res({ passthrough: true }) res: Response) {
    this.access.mutationOrigin(req);
    return this.access.login(body.phone, body.code, res);
  }

  @Post('logout')
  @Header('Cache-Control', 'private, no-store')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.access.mutationOrigin(req);
    this.access.logout(res);
    return { authenticated: false };
  }
}
