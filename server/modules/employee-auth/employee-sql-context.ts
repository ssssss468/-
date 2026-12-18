import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { SqlExecutionContextMiddleware } from '@lark-apaas/fullstack-nestjs-core';
import { Observable, type Subscription } from 'rxjs';
import type { Request, Response } from 'express';

/** Credential verification is a narrow server operation. It never changes the HTTP user's identity. */
export function employeeCredentialSql<T>(operation: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    new SqlExecutionContextMiddleware().use(
      { headers: {}, userContext: { isSystemAccount: true, userType: 'employee_credential_verification' } } as Request,
      {} as Response,
      () => { Promise.resolve().then(operation).then(resolve, reject); },
    );
  });
}

@Injectable()
export class EmployeeSqlContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<Request>();
    if (!req.userContext?.extraInfo?.employeeSms) return next.handle();
    // SDK middleware captured the anonymous identity before guards. Scope the verified actor to this request.
    return new Observable(subscriber => {
      let subscription: Subscription | undefined;
      new SqlExecutionContextMiddleware().use(req, context.switchToHttp().getResponse<Response>(), () => {
        subscription = next.handle().subscribe(subscriber);
      });
      return () => subscription?.unsubscribe();
    });
  }
}
