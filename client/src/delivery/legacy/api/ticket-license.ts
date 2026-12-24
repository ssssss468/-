import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  TicketLicenseApplicationList,
  TicketLicenseApplicationProgress,
} from '@shared/delivery-source/license.interface';

export async function getTicketLicenseApplications(
  ticketId: string,
): Promise<TicketLicenseApplicationList> {
  const response = await axiosForBackend.get<TicketLicenseApplicationList>(
    `/api/delivery-migrated/tickets/${ticketId}/license-applications`,
  );
  if (response.status === 403) throw new Error('当前账号无权查看本工单的软件授权申请');
  return response.data;
}

export async function getTicketLicenseProgress(
  ticketId: string,
  applyId: string,
): Promise<TicketLicenseApplicationProgress> {
  const response = await axiosForBackend.get<TicketLicenseApplicationProgress>(
    `/api/delivery-migrated/tickets/${ticketId}/license-applications/${applyId}/progress`,
  );
  if (response.status === 403) throw new Error('当前账号无权查看本工单的软件授权申请');
  return response.data;
}
