import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';

import type { ArchivePickerItem, ArchivePickerList } from '@shared/delivery-source/archive-options';
import type {
  Contract,
  Customer,
  Device,
  Grid,
  PageResponse,
  Project,
  ProjectListParams,
  ProjectStatus,
  SaveProjectRequest,
  TicketItem,
} from '@shared/delivery-source/api.interface';

const unwrapList = <T,>(data: PageResponse<T> | T[]): T[] => {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.items) ? data.items : [];
};

const ensureOk = <T,>(response: { status: number; data: T }): T => {
  if (response.status === 403) {
    throw new Error('没有访问项目档案的权限，请联系管理员');
  }
  return response.data;
};

export const listProjects = async (
  params: ProjectListParams,
): Promise<PageResponse<Project>> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/projects', { params });
  return ensureOk<PageResponse<Project>>(response);
};

export const getProject = async (id: string): Promise<Project> => {
  const response = await axiosForBackend.get(`/api/delivery-migrated/projects/${id}`);
  return ensureOk<Project>(response);
};

export const createProject = async (
  body: SaveProjectRequest,
): Promise<Project> => {
  const response = await axiosForBackend.post('/api/delivery-migrated/projects', body);
  return ensureOk<Project>(response);
};

export const updateProject = async (
  id: string,
  body: Partial<SaveProjectRequest>,
): Promise<Project> => {
  const response = await axiosForBackend.patch(`/api/delivery-migrated/projects/${id}`, body);
  return ensureOk<Project>(response);
};

export const deleteProject = async (id: string): Promise<void> => {
  const response = await axiosForBackend.delete(`/api/delivery-migrated/projects/${id}`);
  ensureOk<unknown>(response);
};

export const changeProjectStatus = async (
  id: string,
  status: ProjectStatus,
): Promise<Project> => {
  const response = await axiosForBackend.post(`/api/delivery-migrated/projects/${id}/status`, {
    status,
  });
  return ensureOk<Project>(response);
};

export const listProjectContracts = async (
  id: string,
): Promise<Contract[]> => {
  const response = await axiosForBackend.get(`/api/delivery-migrated/projects/${id}/contracts`);
  return ensureOk<Contract[]>(response);
};

export const listProjectDevices = async (id: string): Promise<Device[]> => {
  const response = await axiosForBackend.get(`/api/delivery-migrated/projects/${id}/devices`);
  return ensureOk<Device[]>(response);
};

export const listProjectTickets = async (id: string): Promise<TicketItem[]> => {
  const response = await axiosForBackend.get(`/api/delivery-migrated/projects/${id}/tickets`);
  return ensureOk<TicketItem[]>(response);
};

export const listCustomerOptions = async (): Promise<Customer[]> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/archive/customers', {
    params: { page: 1, pageSize: 100 },
  });
  return unwrapList<Customer>(response.data);
};

export const listContactOptions = async (): Promise<ArchivePickerItem[]> => {
  const response = await ensureOk<ArchivePickerList>(
    await axiosForBackend.get('/api/delivery-migrated/delivery-archives/contacts'),
  );
  return Array.isArray(response?.items) ? response.items : [];
};

export const listGridOptions = async (): Promise<Grid[]> => {
  const response = await axiosForBackend.get('/api/delivery-migrated/archive/grids');
  return unwrapList<Grid>(response.data);
};
