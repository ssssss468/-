import { useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { BusinessRecord } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Props {
  record: BusinessRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}
export default function DeleteSubsystemDialog({ record, open, onOpenChange, onDeleted }: Props) {
  const cache = useQueryClient();
  const remove = useMutation({
    mutationFn: async () => {
      if (!record) throw new Error('缺少子系统档案');
      return (await http.delete(`/api/delivery-migrated/subsystem-management/${record.id}`)).data;
    },
    retry: false,
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
        cache.invalidateQueries({ queryKey: ['project-resources'] }),
        cache.invalidateQueries({ queryKey: ['subsystem-association'] }),
      ]);
      onDeleted?.();
      onOpenChange(false);
    },
  });
  const changeOpen = (value: boolean) => {
    if (remove.isPending) return;
    onOpenChange(value);
  };
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>删除子系统</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
          <p>确认删除以下子系统档案？删除后不可恢复。</p>
          <div className="space-y-1 rounded-md bg-muted/60 px-3 py-2">
            <p>子系统编号：{String(record?.values['子系统编号'] ?? '') || '—'}</p>
            <p>子系统名称：{String(record?.values['子系统名称'] ?? '') || record?.name || '—'}</p>
            <p>关联项目：{record?.labels['所属项目']?.[0] || '—'}</p>
          </div>
          {remove.error && <p role="alert" className="text-destructive">{getApiErrorMessage(remove.error)}</p>}
        </div>
        <DialogFooter className="[&_button]:min-h-11">
          <Button variant="outline" disabled={remove.isPending} onClick={() => changeOpen(false)}>取消</Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? '正在删除…' : '确认删除'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
