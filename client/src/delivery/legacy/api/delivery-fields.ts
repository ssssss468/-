import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  ContractDeliverySource,
  CreateDeliverySubsystemRequest,
  DeliveryFieldDocument,
  DeliveryFieldOptions,
  DeliverySubsystem,
  SaveDeliveryFieldsRequest,
} from '@shared/delivery-source/api.interface';

export async function getDeliveryFields(ticketId: string): Promise<DeliveryFieldDocument> {
  const response = await axiosForBackend<DeliveryFieldDocument>({
    url: `/api/delivery-migrated/delivery/tickets/${ticketId}/fields`, method: 'GET',
  });
  return response.data;
}

export async function getDeliveryFieldOptions(ticketId: string): Promise<DeliveryFieldOptions> {
  const response = await axiosForBackend<DeliveryFieldOptions>({
    url: `/api/delivery-migrated/delivery/tickets/${ticketId}/field-options`, method: 'GET',
  });
  return response.data;
}

export async function saveDeliveryFields(
  ticketId: string,
  body: SaveDeliveryFieldsRequest,
): Promise<DeliveryFieldDocument> {
  const response = await axiosForBackend<DeliveryFieldDocument>({
    url: `/api/delivery-migrated/delivery/tickets/${ticketId}/fields`, method: 'PUT', data: body,
  });
  return response.data;
}

export async function saveContractDeliverySource(
  contractId: string,
  source: ContractDeliverySource,
): Promise<void> {
  await axiosForBackend({
    url: `/api/delivery-migrated/delivery/contracts/${contractId}/source-fields`, method: 'PUT', data: { source },
  });
}

export async function listDeliverySubsystems(ticketId: string): Promise<DeliverySubsystem[]> {
  const response = await axiosForBackend<DeliverySubsystem[]>({
    url: `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystems`, method: 'GET',
  });
  return response.data;
}

export async function createDeliverySubsystem(
  ticketId: string,
  body: CreateDeliverySubsystemRequest,
): Promise<DeliverySubsystem> {
  const response = await axiosForBackend<DeliverySubsystem>({
    url: `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystems`, method: 'POST', data: body,
  });
  return response.data;
}
