import { Body, Controller, Header, Post } from '@nestjs/common';
import {
  CustomerEvaluationAuthService,
  type CustomerEvaluationLoginInput,
} from './customer-evaluation-auth.service';

@Controller([
  'api/employee-auth/customer-eval/auth',
  'openapi/employee/auth/customer-eval/auth',
])
export class CustomerEvaluationAuthController {
  constructor(private readonly auth: CustomerEvaluationAuthService) {}

  @Post('send')
  @Header('Cache-Control', 'private, no-store')
  send(@Body() body: { phone?: unknown }) {
    return this.auth.sendCode(body?.phone);
  }

  @Post('login')
  @Header('Cache-Control', 'private, no-store')
  login(@Body() body: CustomerEvaluationLoginInput) {
    return this.auth.login(body);
  }
}
