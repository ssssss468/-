import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  ActiveStatus,
  Contact,
  Contract,
  Customer,
  Device,
  DeviceStatus,
  Grid,
  PageParams,
  PageResponse,
  Project,
  Provider,
  SaveContactRequest,
  SaveContractRequest,
  SaveCustomerRequest,
  SaveDeviceRequest,
  SaveGridRequest,
  SaveProviderRequest,
  SaveStaffRequest,
  Staff,
} from '@shared/delivery-source/api.interface';

export interface ArchiveListParams extends PageParams {
  keyword?: string;
  status?: string;
  docType?: string;
}

export interface ArchiveWriteResult {
  id: string;
}

class ForbiddenError extends Error {
  readonly response = {
    data: {
      error: {
        code: 'FORBIDDEN',
        message: '没有档案数据的访问权限',
      },
    },
  };

  constructor() {
    super('没有档案数据的访问权限');
    this.name = 'ForbiddenError';
  }
}

const readData = <T>(status: number, data: T): T => {
  if (status === 403) throw new ForbiddenError();
  return data;
};

const getJson = async <T>(
  url: string,
  params?: Record<string, unknown>,
): Promise<T> => {
  const response = await axiosForBackend.get<T>(url, { params });
  return readData(response.status, response.data);
};

const postJson = async <T>(url: string, body: unknown): Promise<T> => {
  const response = await axiosForBackend.post<T>(url, body);
  return readData(response.status, response.data);
};

const patchJson = async <T>(url: string, body: unknown): Promise<T> => {
  const response = await axiosForBackend.patch<T>(url, body);
  return readData(response.status, response.data);
};

const toParams = (params: ArchiveListParams = {}): Record<string, unknown> => ({
  page: params.page,
  pageSize: params.pageSize,
  keyword: params.keyword ? params.keyword : undefined,
  status: params.status ? params.status : undefined,
  docType: params.docType ? params.docType : undefined,
});

// ==================== 客户 ====================
export const listCustomers = (
  params?: ArchiveListParams,
): Promise<PageResponse<Customer>> =>
  getJson<PageResponse<Customer>>('/api/delivery-migrated/archive/customers', toParams(params));

export const listCustomerOptions = (): Promise<Customer[]> =>
  getJson<Customer[]>('/api/delivery-migrated/archive/customers/options');

export const createCustomer = (
  body: SaveCustomerRequest,
): Promise<ArchiveWriteResult> =>
  postJson<ArchiveWriteResult>('/api/delivery-migrated/archive/customers', body);

export const updateCustomer = (
  id: string,
  body: SaveCustomerRequest,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/customers/${id}`, body);

export const updateCustomerStatus = (
  id: string,
  status: ActiveStatus,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/customers/${id}/status`, { status });

// ==================== 联系人 ====================
export const listContacts = (
  params?: ArchiveListParams,
): Promise<PageResponse<Contact>> =>
  getJson<PageResponse<Contact>>('/api/delivery-migrated/archive/contacts', toParams(params));

export const createContact = (
  body: SaveContactRequest,
): Promise<ArchiveWriteResult> =>
  postJson<ArchiveWriteResult>('/api/delivery-migrated/archive/contacts', body);

export const updateContact = (
  id: string,
  body: SaveContactRequest,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/contacts/${id}`, body);

export const updateContactStatus = (
  id: string,
  status: ActiveStatus,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/contacts/${id}/status`, { status });

// ==================== 商机 / 合同 ====================
export const listContracts = (
  params?: ArchiveListParams,
): Promise<PageResponse<Contract>> =>
  getJson<PageResponse<Contract>>('/api/delivery-migrated/archive/contracts', toParams(params));

export const listContractOptions = (): Promise<Contract[]> =>
  getJson<Contract[]>('/api/delivery-migrated/archive/contracts/options');

export const createContract = (
  body: SaveContractRequest,
): Promise<ArchiveWriteResult> =>
  postJson<ArchiveWriteResult>('/api/delivery-migrated/archive/contracts', body);

export const updateContract = (
  id: string,
  body: SaveContractRequest,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/contracts/${id}`, body);

export const updateContractStatus = (
  id: string,
  status: ActiveStatus,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/contracts/${id}/status`, { status });

// ==================== 设备台账 ====================
export const listDevices = (
  params?: ArchiveListParams,
): Promise<PageResponse<Device>> =>
  getJson<PageResponse<Device>>('/api/delivery-migrated/archive/devices', toParams(params));

export const createDevice = (
  body: SaveDeviceRequest,
): Promise<ArchiveWriteResult> =>
  postJson<ArchiveWriteResult>('/api/delivery-migrated/archive/devices', body);

export const updateDevice = (
  id: string,
  body: SaveDeviceRequest,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/devices/${id}`, body);

export const updateDeviceStatus = (
  id: string,
  status: DeviceStatus,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/devices/${id}/status`, { status });

// ==================== 服务网格 ====================
export const listGrids = (
  params?: ArchiveListParams,
): Promise<PageResponse<Grid>> =>
  getJson<PageResponse<Grid>>('/api/delivery-migrated/archive/grids', toParams(params));

export const listGridOptions = (): Promise<Grid[]> =>
  getJson<Grid[]>('/api/delivery-migrated/archive/grids/options');

export const createGrid = (body: SaveGridRequest): Promise<ArchiveWriteResult> =>
  postJson<ArchiveWriteResult>('/api/delivery-migrated/archive/grids', body);

export const updateGrid = (
  id: string,
  body: SaveGridRequest,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/grids/${id}`, body);

export const updateGridStatus = (
  id: string,
  status: ActiveStatus,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/grids/${id}/status`, { status });

// ==================== 人员档案 ====================
export const listStaffs = (
  params?: ArchiveListParams,
): Promise<PageResponse<Staff>> =>
  getJson<PageResponse<Staff>>('/api/delivery-migrated/archive/staffs', toParams(params));

export const listStaffOptions = (): Promise<Staff[]> =>
  getJson<Staff[]>('/api/delivery-migrated/archive/staffs/options');

export const createStaff = (body: SaveStaffRequest): Promise<ArchiveWriteResult> =>
  postJson<ArchiveWriteResult>('/api/delivery-migrated/archive/staffs', body);

export const updateStaff = (
  id: string,
  body: SaveStaffRequest,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/staffs/${id}`, body);

export const updateStaffStatus = (
  id: string,
  status: ActiveStatus,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/staffs/${id}/status`, { status });

// ==================== 服务商 ====================
export const listProviders = (
  params?: ArchiveListParams,
): Promise<PageResponse<Provider>> =>
  getJson<PageResponse<Provider>>('/api/delivery-migrated/archive/providers', toParams(params));

export const listProviderOptions = (): Promise<Provider[]> =>
  getJson<Provider[]>('/api/delivery-migrated/archive/providers/options');

export const createProvider = (
  body: SaveProviderRequest,
): Promise<ArchiveWriteResult> =>
  postJson<ArchiveWriteResult>('/api/delivery-migrated/archive/providers', body);

export const updateProvider = (
  id: string,
  body: SaveProviderRequest,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/providers/${id}`, body);

export const updateProviderStatus = (
  id: string,
  status: ActiveStatus,
): Promise<ArchiveWriteResult> =>
  patchJson<ArchiveWriteResult>(`/api/delivery-migrated/archive/providers/${id}/status`, { status });

// ==================== 项目下拉 ====================
export const listProjectOptions = (): Promise<Project[]> =>
  getJson<Project[]>('/api/delivery-migrated/archive/projects/options');
