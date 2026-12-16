import { Body, Controller, Get, Header, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { EmployeeAuthService, employeeLoginEnabled } from './employee-auth.service';
import { employeeSubject } from './employee-actor';

/** Platform OpenAPI key protected. The portal consumes the token server-side and sets an HttpOnly cookie. */
@Controller('openapi/employee/auth')
export class EmployeeBridgeAuthController {
  constructor(private readonly access: EmployeeAuthService) {}

  @Get('session')
  @Header('Cache-Control', 'private, no-store')
  async session(@Req() req: Request) {
    if (!employeeLoginEnabled()) return { enabled: false, authenticated: false };
    const person = await this.access.fromRequest(req);
    return {
      enabled: true, authenticated: !!person,
      staffName: person?.name ?? null,
      uploadPrefix: person ? 'employee-uploads/' + (person.platformUserId || employeeSubject(person.id)) + '/' : null,
    };
  }

  @Post('send')
  @Header('Cache-Control', 'private, no-store')
  send(@Body() body: { phone?: unknown }) { return this.access.send(body.phone); }

  @Post('login')
  @Header('Cache-Control', 'private, no-store')
  login(@Body() body: { phone?: unknown; code?: unknown }) { return this.access.authenticate(body.phone, body.code); }
}
