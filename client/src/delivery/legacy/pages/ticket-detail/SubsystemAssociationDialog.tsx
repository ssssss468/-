import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { SubsystemAssociationDocument } from '@shared/delivery-source/subsystem-association';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import SubsystemAssociationPanel, {
  type SubsystemSelectionState,
} from '@client/src/delivery/legacy/components/SubsystemAssociationPanel';

const endpoint = (ticketId: string) =>
  `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystem-association`;

export default function SubsystemAssociationDialog({
  ticketId,
  title = '关联子系统',
  onClose,
}: {
  ticketId: string;
  title?: string;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [selection, setSelection] = useState<SubsystemSelectionState>();
  const query = useQuery({
    queryKey: ['subsystem-association', ticketId, '', undefined],
    queryFn: async () => (await http.get<SubsystemAssociationDocument>(endpoint(ticketId), {
      params: { pageSize: 100 },
    })).data,
    retry: false,
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!query.data || !selection) return;
      await http.put(endpoint(ticketId), {
        revision: query.data.revision,
        subsystemIds: selection.ids,
        counts: selection.ids.map(id => ({
          subsystemId: id,
          channelCount: selection.channelCountRequired && selection.channelCount.trim() !== ''
            ? Number(selection.channelCount) : null,
          parkingSpaceCount: selection.parkingSpaceCountRequired && selection.parkingSpaceCount.trim() !== ''
            ? Number(selection.parkingSpaceCount) : null,
        })),
      });
    },
    retry: false,
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['subsystem-association', ticketId] }),
        cache.invalidateQueries({ queryKey: ['delivery-fields', ticketId] }),
        cache.invalidateQueries({ queryKey: ['delivery-subsystems', ticketId] }),
        cache.invalidateQueries({ queryKey: ['ticket', ticketId] }),
        cache.invalidateQueries({ queryKey: ['m-ticket', ticketId] }),
        cache.invalidateQueries({ queryKey: ['tickets', 'list'] }),
        cache.invalidateQueries({ queryKey: ['project-resources'] }),
        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
      ]);
      toast.success('子系统关联已保存');
      onClose();
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '子系统关联保存失败，请重试')),
  });
  const doc = query.data;
  const canSave = !!doc?.canEdit && !!selection && selection.ids.length > 0 && selection.dirty &&
    selection.channelCountValid && selection.parkingSpaceCountValid && !selection.loading;
  return <Dialog open onOpenChange={(open: boolean) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          选择本项目下的子系统并填写车位数、通道数；没有合适的子系统可直接创建，创建后会自动回填到子系统列表。
        </DialogDescription>
      </DialogHeader>
      {query.isLoading && <div className="space-y-2">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-2/3" />
      </div>}
      {query.isError && <div role="alert" className="space-y-2 text-sm">
        <p className="text-destructive">{getErrorMessage(query.error, '子系统关联读取失败，请重试')}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>重试</Button>
      </div>}
      {doc && doc.lockedReason === '请先关联项目' && (
        <div className="space-y-2 rounded-md border border-dashed p-3 text-sm">
          <p className="text-muted-foreground">
            子系统档案挂在项目下，请先为本工单关联项目，再回来选择或新建子系统。
          </p>
          <Button asChild size="sm" variant="outline">
            <Link to={`/delivery/associate/${ticketId}`}>去关联项目</Link>
          </Button>
        </div>
      )}
      {doc && <SubsystemAssociationPanel
        ticketId={ticketId}
        projectRecordId={doc.projectRecordId ?? ''}
        currentProjectRecordId={doc.projectRecordId ?? ''}
        disabled={save.isPending}
        onSelectionChange={setSelection}
      />}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>取消</Button>
        <Button type="button" disabled={!canSave || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? '正在保存…' : '确定关联'}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
