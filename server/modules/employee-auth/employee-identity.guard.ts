import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { DRIZZLE_DATABASE, PlatformHttpClientService, RequestContextService, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq } from 'drizzle-orm';
import type { Request } from 'express';
import { staff } from '../delivery/legacy/database/schema';
import { customRolePermissions } from '../../../shared/admin-access';
import { EmployeeAuthService, employeeLoginEnabled } from './employee-auth.service';
import { employeeSubject } from './employee-actor';

export const isFeishuContainer = (agent: string) => /(?:Lark|Feishu)\//i.test(agent);

export function employeeTaskApi(path: string, method: string) {
  if (/^\/api\/(?:employee-files|work-orders)(?:\/|$)/.test(path)) return true;
  if (/^\/api\/delivery-migrated\/(?:mobile-work|briefing|construction|debugging|acceptance|project-association|provider-assignment|maps)(?:\/|$)/.test(path)) return true;
  if (['GET', 'PUT'].includes(method) && /^\/api\/delivery-migrated\/delivery\/tickets\/[^/]+\/subsystem-association$/.test(path)) return true;
  return method === 'GET' && [
    '/api/service-center/metadata', '/api/delivery-migrated/access', '/api/delivery-migrated/delivery/map-config',
  ].includes(path);
}

@Injectable()
export class EmployeeIdentityGuard implements CanActivate {
  constructor(
    private readonly access: EmployeeAuthService,
    private readonly context: RequestContextService,
    private readonly http: PlatformHttpClientService,
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async canActivate(execution: ExecutionContext) {
    const req = execution.switchToHttp().getRequest<Request>();
    const rawPath = req.path.replace(/^\/app\/app_[^/]+/, '');
    const bridge = rawPath.startsWith('/openapi/employee/');
    if (bridge && rawPath.startsWith('/openapi/employee/auth/')) return true;
    if (rawPath === '/openapi/employee/ui' || rawPath.startsWith('/openapi/employee/ui/assets/')) return true;
    if (!employeeLoginEnabled()) {
      if (bridge) throw new ServiceUnavailableException('员工手机号登录尚未开通');
      return true;
    }
    const path = bridge ? '/api/' + rawPath.slice('/openapi/employee/'.length) : rawPath;
    if (!path.startsWith('/api/') || path.startsWith('/api/employee-auth/')) return true;
    // These routes authorize a random, ticket-specific customer token in their own service.
    if (req.method === 'GET' && /^\/api\/delivery-migrated\/construction-customer\/[^/]+\/[^/]+$/.test(path)) return true;
    req.userContext ??= {};
    if (req.userContext.isSystemAccount && !bridge) return true;
    const feishu = isFeishuContainer(req.get('user-agent') || '');
    const person = !bridge && feishu && req.userContext.userId ? null : await this.access.fromRequest(req);
    if (bridge && !person) throw new UnauthorizedException('请先完成手机验证码登录');
    if (person) {
      const appId = req.userContext.appId || 'app_17jva2s4uvj';
      // This is an application session verified against the live staff binding, not a platform cookie.
      req.userContext = {
        ...req.userContext, userId: person.platformUserId || employeeSubject(person.id), internalToken: undefined,
        userName: person.name, userNameI18n: { zh_cn: person.name, en_us: person.name },
        isSystemAccount: false, userType: 'employee_sms', roles: [],
        extraInfo: { ...req.userContext.extraInfo, employeeSms: true },
      };
      this.context.setContext({ userId: person.platformUserId || undefined, appId, internalToken: undefined, isSystemAccount: false });
      if (person.platformUserId) {
        const response = await this.http.instance.post(`/app/${appId}/inner/api/v1/permissions/roles`, {
          userID: person.platformUserId,
        }, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new ServiceUnavailableException('账号权限暂时无法读取，请重试');
        const payload = await response.json() as { data?: { roleList?: unknown } };
        const roles = payload.data?.roleList;
        if (!Array.isArray(roles) || roles.some(role => typeof role !== 'string'))
          throw new ServiceUnavailableException('账号权限返回异常，请重试');
        req.userContext.roles = roles;
      }
      const privileged = req.userContext.roles.some(role =>
        ['aiservice_admin', 'delivery_manager'].includes(role) || !!customRolePermissions(role));
      if (!privileged && !employeeTaskApi(path, req.method))
        throw new ForbiddenException('当前账号只能办理本人任务');
      return true;
    }
    if (!req.userContext.userId) throw new UnauthorizedException('请先完成手机验证码登录');
    const roles = req.userContext.roles ?? [];
    if (roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role) || !!customRolePermissions(role))) return true;
    const [active] = await this.db.select({ id: staff.id }).from(staff).where(
      and(eq(staff.platformUserId, req.userContext.userId), eq(staff.status, 'active')),
    ).limit(1);
    if (!active) throw new ForbiddenException('当前账号尚未开通艾服务人员权限');
    return true;
  }
}
