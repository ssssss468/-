import { useMemo } from 'react';
import { Alert, Button, Modal, Skeleton } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getDeliveryFields } from '@client/src/delivery/legacy/api/delivery-fields';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import LicenseCreateForm from '../licenses/LicenseCreateForm';
import {
  LICENSE_SOFTWARE_TYPE_FALLBACK,
  normalizeLicenseSoftwareName,
  type LicenseOptionData,
} from '@shared/delivery-source/license.interface';
import type { DeliveryFieldDocument, DeliverySubsystem } from '@shared/delivery-source/delivery-fields';

interface DeliveryLicenseApplyDialogProps {
  ticketId: string;
  customerName?: string | null;
  onClose: () => void;
}

interface SoftwareTypeOption {
  id: number;
  name: string;
}

function formalSubsystem(subsystem: DeliverySubsystem): boolean {
  return subsystem.source === 'base' && subsystem.id.startsWith('base:');
}

function buildInitialValues(
  fields: DeliveryFieldDocument,
  softwareTypes: SoftwareTypeOption[],
  ticketId: string,
  customerName?: string | null,
): Record<string, unknown> {
  const subsystems = fields.subsystems.filter(formalSubsystem);
  const subsystem = subsystems[0];
  const recordId = subsystem ? subsystem.id.replace(/^base:/, '') : '';
  const softwareTypeId = subsystem
    ? softwareTypes.find(
        option =>
          normalizeLicenseSoftwareName(option.name) ===
          normalizeLicenseSoftwareName(subsystem.systemSoftware),
      )?.id
    : undefined;
  const salesName = fields.salesDisplayName || fields.source.salesName || undefined;
  return {
    apply_type: 0,
    related_project_id: fields.projectId ?? undefined,
    related_project_name: fields.projectName ?? undefined,
    ...(subsystem && recordId
      ? {
          subsystem_id: recordId,
          subsystem_ref: { source: 'base', id: recordId },
          pro_name: subsystem.name,
          ...(subsystem.softwareSystem ? { software_system: subsystem.softwareSystem } : {}),
          ...(softwareTypeId !== undefined ? { software_type: softwareTypeId } : {}),
        }
      : {}),
    contract_code: fields.contractNo ?? undefined,
    contract_customer: customerName ?? undefined,
    contract_pro_name: fields.contractName ?? undefined,
    erp_pro_name: fields.contractName ?? undefined,
    seller_user: salesName,
    contract_seller: salesName,
    source_ticket_id: ticketId,
  };
}

export default function DeliveryLicenseApplyDialog({
  ticketId,
  customerName,
  onClose,
}: DeliveryLicenseApplyDialogProps) {
  const fieldsQuery = useQuery({
    queryKey: ['delivery-license-apply-fields', ticketId],
    queryFn: () => getDeliveryFields(ticketId),
    retry: false,
    staleTime: Infinity,
  });
  const optionsQuery = useQuery({
    queryKey: ['delivery-license-apply-options'],
    queryFn: async () => {
      const response = await http.post<{ data: LicenseOptionData }>(
        '/api/delivery-migrated/software-licenses/options',
        { apply_type: 0, refresh: false },
      );
      return response.data.data;
    },
    retry: false,
    staleTime: Infinity,
  });
  const fields = fieldsQuery.data;
  const initialValues = useMemo(
    () =>
      fields
        ? buildInitialValues(
            fields,
            optionsQuery.data?.software_type ?? LICENSE_SOFTWARE_TYPE_FALLBACK,
            ticketId,
            customerName,
          )
        : undefined,
    [fields, optionsQuery.data, ticketId, customerName],
  );
  const loading = fieldsQuery.isLoading || optionsQuery.isLoading;
  const formalSubsystems = fields?.subsystems.filter(formalSubsystem) ?? [];
  const notice =
    fields && !formalSubsystems.length
      ? '该工单尚未关联正式子系统，请在表单中手动选择。'
      : formalSubsystems.length > 1
        ? `该工单关联了 ${formalSubsystems.length} 个正式子系统，已默认带入第一个，可在表单中调整。`
        : '';

  return (
    <Modal
      open
      title="创建软件授权申请"
      width={960}
      footer={null}
      onCancel={onClose}
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 10 }} />
      ) : fieldsQuery.isError || !fields ? (
        <div className="space-y-3 py-4">
          <Alert
            type="error"
            showIcon
            message={getErrorMessage(fieldsQuery.error, '工单信息读取失败，请重试')}
          />
          <Button onClick={() => void fieldsQuery.refetch()}>重试</Button>
        </div>
      ) : (
        <div className="space-y-3">
          {notice && <Alert type="info" showIcon message={notice} />}
          <LicenseCreateForm initialValues={initialValues} onSaved={onClose} />
        </div>
      )}
    </Modal>
  );
}
