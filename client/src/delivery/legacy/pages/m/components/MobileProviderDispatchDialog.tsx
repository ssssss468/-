import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getDeliveryFields } from '../../../api/delivery-fields';
import { ConstructionTransferDialog, DebugTransferDialog } from '../../ticket-detail/DeliveryProviderTransferFields';
import { getErrorMessage } from '../../../utils/api-error';

export default function MobileProviderDispatchDialog({ ticketId, kind, onClose, refresh }: {
  ticketId: string;
  kind: 'construction' | 'debugging';
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const fields = useQuery({
    queryKey: ['mobile-provider-dispatch', ticketId, kind],
    queryFn: () => getDeliveryFields(ticketId),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const allowed = !fields.isPending && !fields.isError &&
    fields.data?.availableActions?.includes(`${kind}:transfer`);
  const TransferDialog = kind === 'construction' ? ConstructionTransferDialog : DebugTransferDialog;
  const title = kind === 'construction' ? '施工派单' : '调试派单';
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    {allowed && fields.data ? <TransferDialog document={fields.data} refresh={async () => {
      await refresh();
      onClose();
    }}/> : <DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
      {fields.isPending ? <p role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden="true"/>正在读取派单权限…</p> : <>
        <p role="alert">{fields.isError ? getErrorMessage(fields.error, '派单资料读取失败')
          : '当前账号或工单状态不允许派单，请刷新工单核对。'}</p>
        <Button variant="outline" disabled={fields.isFetching} onClick={() => void fields.refetch()}>{fields.isFetching ? '正在读取…' : '重新读取'}</Button>
      </>}
    </DialogContent>}
  </Dialog>;
}
