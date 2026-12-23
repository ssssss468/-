import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { AuthNPaasService, AuthorizationSDK } from '@lark-apaas/fullstack-nestjs-core';
import { callLarkJson } from '../../../../../common/lark-openapi';

export interface LicenseApplicantDirectoryInfo {
  phone: string;
  departmentName: string;
  departments?: string[];
}

/** 飞书详情读取手机号和部门ID；平台目录只提供当前身份的部门名。 */
@Injectable()
export class LicenseApplicantDirectoryService {
  private readonly logger = new Logger(LicenseApplicantDirectoryService.name);

  constructor(
    private readonly directory: AuthorizationSDK,
    private readonly auth: AuthNPaasService,
  ) {}

  private async searchProfile(query: string, miaodaId: string) {
    const response = await this.directory.search.search({
      query,
      includeExternalUser: false,
      pageSize: 20,
      userID: miaodaId,
      filters: { userParam: { commonParam: { searchable: true, pageSize: 20 } } },
    });
    return (response.result.userResult?.items ?? []).filter(item =>
      (item.miaodaUserID || item.userID) === miaodaId);
  }

  private async directoryDepartmentName(query: string, miaodaId: string): Promise<string> {
    try {
      let matches = await this.searchProfile(query, miaodaId);
      if (!matches.length) {
        const [person] = await this.auth.listUsersByIds([miaodaId]);
        const canonicalName = person?.name?.zh_cn || person?.name?.en_us || '';
        if (canonicalName && canonicalName !== query) matches = await this.searchProfile(canonicalName, miaodaId);
      }
      const profile = matches[0];
      return profile?.department?.name?.zh_cn || profile?.department?.name?.en_us || '';
    } catch (error) {
      this.logger.warn(`申请人目录查询失败：${error instanceof Error ? error.message : String(error)}`);
      return '';
    }
  }

  private async larkDepartmentName(departmentId: string): Promise<string> {
    if (!departmentId) return '';
    try {
      const result = await callLarkJson<{ code?: number; data?: { department?: { name?: string } } }>(
        { operation: 'contact.v3.department.get', requiredScopes: ['contact:department.base:readonly'] },
        client => client.contact.v3.department.get({
          path: { department_id: departmentId },
          params: { department_id_type: 'open_department_id' },
        }),
      );
      return result.data?.department?.name?.trim() || '';
    } catch (error) {
      this.logger.warn(`飞书部门名称读取失败：${error instanceof Error ? error.message : String(error)}`);
      return '';
    }
  }

  async searchCurrent(userId: string, userName: string): Promise<LicenseApplicantDirectoryInfo> {
    const query = userName.trim();
    if (!query || query.length > 80) throw new ConflictException('申请人姓名无效，请核对当前登录身份');
    const miaodaId = userId.trim();
    const appOpenId = process.env.LARK_APP_ID;
    const [openId] = appOpenId ? await this.auth.getBatchOpenIds([miaodaId], { feishuClientId: appOpenId }) : [];
    if (!openId) throw new ConflictException('申请人账号无法关联飞书用户，请核对当前登录身份');
    const result = await callLarkJson<{
      code?: number;
      msg?: string;
      data?: { user?: { mobile?: string; department_ids?: string[] } };
    }>(
      { operation: 'contact.user.get', requiredScopes: ['contact:user.base:readonly', 'contact:user.employee:readonly'] },
      client => client.contact.v3.user.get({
        path: { user_id: openId },
        params: { user_id_type: 'open_id', department_id_type: 'open_department_id' },
      }),
    );
    const mobile = result.data?.user?.mobile?.trim();
    const departments = result.data?.user?.department_ids ?? [];
    if (!mobile) throw new ConflictException('飞书通讯录未返回申请人手机号，请管理员核对手机号可见性');
    const departmentName = await this.directoryDepartmentName(query, miaodaId)
      || await this.larkDepartmentName(departments[0] || '');
    return { phone: mobile, departmentName, departments };
  }
}
