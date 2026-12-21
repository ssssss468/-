import type { AdminAccess } from '../../../shared/admin-access';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  AppMetadata,
  BusinessRecord,
  EntityKey,
  HandoverRequest,
  HandoverResult,
  ListQuery,
  ListResult,
  ProjectResourceKey,
  ProjectResourceResult,
  SaveRecordRequest,
  StaffFeishuUser,
  ResponsibilityLedgerQuery,
  ResponsibilityClauseQuery,
  ContractResponsibilityBatchQuery,
  ContractResponsibilityBatchResult,
  ContractResponsibilityQuery,
  ContractResponsibilityResult,
  CreateResponsibilityBatchRequest,
  ProjectAddressResolution,
  ProjectAreaCounts,
} from '@shared/api.interface';
async function request<T>(
  url: string,
  method: 'GET' | 'POST' | 'PATCH',
  data?: unknown,
  params?: object,
): Promise<T> {
  const response = await axiosForBackend({
    url: '/api/service-center' + url,
    method,
    data,
    params,
  });
  if (response.status === 403)
    throw Object.assign(new Error('无操作权限'), { response });
  return response.data;
}
export const metadata = (): Promise<AppMetadata & { access: AdminAccess }> => request('/metadata', 'GET');
export const projectAreaCounts = (demo = false): Promise<ProjectAreaCounts> =>
  request('/projects/area-counts', 'GET', undefined, { demo });
export const resolveProjectAddress = (address: string, demo = false): Promise<ProjectAddressResolution> =>
  request('/projects/resolve-address', 'GET', undefined, { address, demo });
export const responsibilities = (
  query: ResponsibilityLedgerQuery = {},
): Promise<ListResult> => request('/responsibilities', 'GET', undefined, query);
export const responsibilityClauses = (
  query: ResponsibilityClauseQuery = {},
): Promise<ListResult> => request('/responsibility-clauses', 'GET', undefined, query);
export const responsibilityContracts = (
  query: ContractResponsibilityQuery = {},
): Promise<ContractResponsibilityResult> => request('/responsibility-contracts', 'GET', undefined, query);
export const responsibilityContractBatches = (
  query: ContractResponsibilityBatchQuery,
): Promise<ContractResponsibilityBatchResult> => request('/responsibility-contracts/batches', 'GET', undefined, query);
export const createResponsibilityBatch = (body: CreateResponsibilityBatchRequest): Promise<BusinessRecord> =>
  request('/responsibility-contracts/batches', 'POST', body);
export const responsibilityContractClause = (
  id: string, query: ContractResponsibilityQuery = {},
): Promise<BusinessRecord> => request('/responsibility-contracts/clauses/' + encodeURIComponent(id), 'GET', undefined, query);
export const projectResources = (
  id: string,
  kind: ProjectResourceKey,
  query: ListQuery = {},
): Promise<ProjectResourceResult> =>
  request(
    '/projects/' + encodeURIComponent(id) + '/resources/' + kind,
    'GET',
    undefined,
    query,
  );
export const list = (
  key: EntityKey,
  query: ListQuery = {},
): Promise<ListResult> => request('/records/' + key, 'GET', undefined, query);
export const get = (key: EntityKey, id: string): Promise<BusinessRecord> =>
  request('/records/' + key + '/' + encodeURIComponent(id), 'GET');
export const searchStaffAccounts = (query: string): Promise<StaffFeishuUser[]> =>
  request('/staff/feishu-users', 'GET', undefined, { query });
export const save = (
  key: EntityKey,
  body: SaveRecordRequest,
  id?: string,
  demo = false,
): Promise<BusinessRecord> =>
  request(
    '/records/' + key + (id ? '/' + encodeURIComponent(id) : ''),
    id ? 'PATCH' : 'POST',
    body,
    { demo },
  );
export const handover = (
  id: string,
  body: HandoverRequest,
): Promise<HandoverResult> =>
  request('/projects/' + encodeURIComponent(id) + '/handover', 'POST', body);
