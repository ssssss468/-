import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  SysParamItem,
  SysParamListResponse,
  UpdateSysParamRequest,
} from '@shared/delivery-source/api.interface';

/** 平台角色接口返回的国际化文本 */
export interface I18nText {
  [locale: string]: string;
}

export interface RoleUserSimple {
  userID?: string;
  name?: I18nText;
  avatar?: string;
  email?: string;
  department?: { name?: I18nText } | null;
}

export interface RoleDepartmentSimple {
  id?: string;
  name?: I18nText;
}

export interface RoleChatSimple {
  chatID?: string;
  name?: I18nText;
}

/** 角色成员按类型分组 */
export interface RoleMembersData {
  userList?: RoleUserSimple[];
  departmentList?: RoleDepartmentSimple[];
  groupChatList?: RoleChatSimple[];
  allEmployees?: boolean;
  public?: boolean;
  presetGroup?: { isContainsAdmin?: boolean } | null;
}

/** GET /api/settings/roles 的元素 */
export interface RoleInfo {
  createdAt?: string;
  bizID: string;
  apiID?: string;
  name?: string;
  description?: string;
  status?: number;
  roleMembers?: RoleMembersData | null;
}

/** GET /api/settings/roles/:bizID/members */
export interface ListMembersResponse {
  members?: RoleMembersData | null;
  total?: number;
  hasMore?: boolean;
}

export interface RoleSearchUser {
  userID?: string;
  name?: I18nText;
  avatar?: string;
  email?: string;
  department?: { name?: I18nText } | null;
}

/** POST /api/settings/roles/search */
export interface RoleSearchResponse {
  result?: {
    userResult?: { total?: number; items?: RoleSearchUser[] };
  } | null;
}

/** 无权限访问（HTTP 403），由页面转换为明确的无权限提示 */
export class PermissionDeniedError extends Error {
  constructor(message = '无权限访问') {
    super(message);
    this.name = 'PermissionDeniedError';
  }
}

/** axiosForBackend 把 403 作为 fulfilled response 返回，读 data 前必须显式判断 */
const ensureAccessible = (status: number): void => {
  if (status === 403) {
    throw new PermissionDeniedError();
  }
};

export const listSysParams = async (): Promise<SysParamListResponse> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/settings/params');
  ensureAccessible(response.status);
  return response.data;
};

export const updateSysParam = async (
  key: string,
  body: UpdateSysParamRequest,
): Promise<SysParamItem> => {
  const response = await axiosForBackend.patch(
    `/api/delivery-migrated/settings/params/${key}`,
    body,
  );
  ensureAccessible(response.status);
  return response.data;
};

export const listRoles = async (): Promise<RoleInfo[]> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/settings/roles');
  ensureAccessible(response.status);
  return response.data;
};

export const getRole = async (bizID: string): Promise<RoleInfo> => {
  const response = await axiosForBackend.get(`/api/delivery-migrated/settings/roles/${bizID}`);
  ensureAccessible(response.status);
  return response.data;
};

export const listMembers = async (
  bizID: string,
  params: { page?: number; pageSize?: number } = {},
): Promise<ListMembersResponse> => {
  const response = await axiosForBackend.get(
    `/api/delivery-migrated/settings/roles/${bizID}/members`,
    { params },
  );
  ensureAccessible(response.status);
  return response.data;
};

export const searchMembers = async (
  query: string,
  pageSize = 20,
): Promise<RoleSearchResponse> => {
  const response = await axiosForBackend.post(
    '/api/delivery-migrated/settings/roles/search',
    { query, pageSize },
  );
  ensureAccessible(response.status);
  return response.data;
};

export const addMembers = async (
  bizID: string,
  userIds: string[],
): Promise<void> => {
  const response = await axiosForBackend.post(
    `/api/delivery-migrated/settings/roles/${bizID}/members`,
    { members: { userList: userIds.map((userID) => ({ userID })) } },
  );
  ensureAccessible(response.status);
};

export const removeMembers = async (
  bizID: string,
  userIds: string[],
): Promise<void> => {
  const response = await axiosForBackend.post(
    `/api/delivery-migrated/settings/roles/${bizID}/members/batch_remove`,
    { members: { userList: userIds.map((userID) => ({ userID })) } },
  );
  ensureAccessible(response.status);
};
