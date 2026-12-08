import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { WorkAction, WorkCommunication, WorkListItem, WorkOrderDetail, WorkProjectProfile, WorkTransferResult } from '../../../shared/work-orders';

const options = (staff: string) => import.meta.env.DEV ? { 'x-aiservice-demo-staff': staff } : undefined;
const path = (id: string) => '/api/work-orders/' + encodeURIComponent(id);

export async function workList(staff: string): Promise<{ orders: WorkListItem[]; demo: boolean }> {
  return (await axiosForBackend({ url: '/api/work-orders', headers: options(staff) })).data;
}

export async function workProjectProfile(id: string, staff: string): Promise<WorkProjectProfile | { projectId: string }> {
  return (await axiosForBackend({ url: path(id) + '/project', headers: options(staff) })).data;
}

export async function workDetail(id: string, staff: string): Promise<WorkOrderDetail> {
  return (await axiosForBackend({ url: path(id), headers: options(staff) })).data;
}

export async function workAction(id: string, staff: string, data: WorkAction): Promise<WorkOrderDetail | WorkTransferResult> {
  return (await axiosForBackend({ url: path(id) + '/action', method: 'POST', data, headers: options(staff) })).data;
}

export async function closeWork(id: string, staff: string, cause: string, solution: string, files: File[], communication?: WorkCommunication): Promise<WorkOrderDetail> {
  const data = new FormData();
  data.set('cause', cause);
  data.set('solution', solution);
  if (communication) {
    data.set('situation', communication.situation);
    data.set('arrangement', communication.arrangement);
  }
  for (const file of files) data.append('files', file);
  return (await axiosForBackend({ url: path(id) + '/complete', method: 'POST', data, headers: options(staff) })).data;
}

export async function downloadWorkPhoto(url: string, name: string, staff: string) {
  const result = await axiosForBackend({ url, responseType: 'blob', headers: options(staff) });
  const local = URL.createObjectURL(result.data);
  const link = document.createElement('a');
  link.href = local;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(local), 1500);
}
