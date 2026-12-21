import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { DeliveryRoleSummary } from '../../../../shared/delivery-source/permissions';

export interface DeliveryPermissionMeta {
  code: string;
  group: string;
  label: string;
  description: string;
}

export interface DeliveryStaffOption {
  staffId: string;
  staffNo: string;
  name: string;
  phone: string | null;
  staffType: string;
  providerId?: string | null;
  providerName: string | null;
  status: string;
}

export interface DeliveryRole extends DeliveryRoleSummary {
  members: DeliveryStaffOption[];
}

export interface DeliveryPermissionGroup {
  group: string;
  items: DeliveryPermissionMeta[];
}

export interface DeliveryRolePayload {
  name: string;
  remark: string;
}

export interface DeliveryRoleUpdatePayload extends DeliveryRolePayload {
  permissionCodes: string[];
}

export interface DeliveryMemberPayload {
  roleId: string;
  staffId: string;
  operation: 'add' | 'remove';
}

interface RequestConfig {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  params?: object;
  data?: object;
}

const base = '/api/delivery-migrated/settings/delivery-permissions';

async function request<T>(path: string, config: RequestConfig = {}): Promise<T> {
  const response = await axiosForBackend<T>({
    url: base + path,
    method: config.method ?? 'GET',
    params: config.params,
    data: config.data,
  });
  if (response.status >= 400) {
    throw Object.assign(new Error('交付权限管理暂不可用。'), { response });
  }
  return response.data;
}

export function fetchDeliveryPermissionCatalog(): Promise<DeliveryPermissionMeta[]> {
  return request<DeliveryPermissionMeta[]>('/catalog');
}

export function fetchDeliveryRoles(): Promise<DeliveryRole[]> {
  return request<DeliveryRole[]>('/roles');
}

export async function fetchStaffRoleNames(staffId: string): Promise<string[]> {
  const response = await axiosForBackend<Record<string, string[]>>(
    '/api/delivery-migrated/internal-staff/roles',
    { params: { staffIds: staffId } },
  );
  if (response.status >= 400) {
    throw Object.assign(new Error('角色读取失败'), { response });
  }
  return response.data?.[staffId] ?? [];
}

export function createDeliveryRole(body: DeliveryRolePayload): Promise<DeliveryRole | undefined> {
  return request<DeliveryRole | undefined>('/roles', { method: 'POST', data: body });
}

export function updateDeliveryRole(
  id: string,
  body: DeliveryRoleUpdatePayload,
): Promise<DeliveryRole | undefined> {
  return request<DeliveryRole | undefined>(`/roles/${encodeURIComponent(id)}`, {
    method: 'PUT',
    data: body,
  });
}

export function deleteDeliveryRole(id: string): Promise<void> {
  return request<void>(`/roles/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function changeDeliveryRoleMember(body: DeliveryMemberPayload): Promise<void> {
  return request<void>('/members', { method: 'POST', data: body });
}

export async function searchInternalStaff(query: string): Promise<DeliveryStaffOption[]> {
  const response = await axiosForBackend<DeliveryStaffOption[]>(
    '/api/delivery-migrated/settings/delivery-permissions/internal-staff',
    { params: { query } },
  );
  if (response.status >= 400) {
    throw Object.assign(new Error('人员搜索暂不可用。'), { response });
  }
  return response.data;
}

export function groupDeliveryPermissions(
  catalog: DeliveryPermissionMeta[],
): DeliveryPermissionGroup[] {
  const groups: DeliveryPermissionGroup[] = [];
  for (const item of catalog) {
    const existing = groups.find((group) => group.group === item.group);
    if (existing) existing.items.push(item);
    else groups.push({ group: item.group, items: [item] });
  }
  return groups;
}

export function deliveryPermissionLabelMap(
  catalog: DeliveryPermissionMeta[],
): Map<string, string> {
  return new Map(catalog.map((item) => [item.code, item.label]));
}
