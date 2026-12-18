import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { toast } from 'sonner';
import type { DebugTransferDocument } from '@shared/delivery-source/debugging-transfer';
import { Button } from '@client/src/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

export default function DebuggingTransferActions({ ticketId, refresh, blocked = false }: { ticketId: string; refresh: () => Promise<void>; blocked?: boolean }) {
  const [staffId, setStaffId] = useState('');
  const [direction, setDirection] = useState<'internal' | 'external' | ''>('');
  const cache = useQueryClient();
  const url = '/api/delivery-migrated/debugging/tickets/' + ticketId + '/transfer';
  const queryKey = ['debugging-transfer', ticketId];
  const transfer = useQuery({
    queryKey,
    queryFn: async () => (await http.get<DebugTransferDocument>(url)).data,
    retry: false,
    refetchInterval: query => ['pending', 'sending', 'failed'].includes(query.state.data?.externalState ?? '') ? 8000 : false,
  });
  const command = useMutation({
    mutationFn: async (direction: 'internal' | 'external') => {
      await http.post(url + '/' + direction, { revision: transfer.data!.revision, ...(direction === 'internal' ? { staffId } : {}) });
      return direction;
    },
    onSuccess: async direction => {
      setStaffId('');
      setDirection('');
      toast.success(direction === 'internal' ? '调试服务商已变更，任务通知已提交' : '外部转派申请已提交');
      await Promise.all([
        refresh(),
        cache.invalidateQueries({ queryKey }),
        cache.invalidateQueries({ queryKey: ['debugging-execution', ticketId] }),
      ]);
    },
    onError: async error => {
      toast.error(getErrorMessage(error, '调试转派失败'));
      await cache.invalidateQueries({ queryKey });
    },
  });
  const info = transfer.data;
  if (transfer.isLoading) return <p role="status" className="text-sm text-muted-foreground">正在读取转派权限…</p>;
  if (transfer.isError || !info?.canTransfer) return <div className="space-y-2 border-t pt-3">
    <h4 className="text-sm font-semibold">调试转派</h4>
    <p role="alert" className="text-sm text-destructive">{transfer.isError
      ? getErrorMessage(transfer.error, '转派权限读取失败，请重试')
      : info?.reason || '未获取到转派原因，请重试'}</p>
    <Button variant="outline" onClick={() => transfer.refetch()}>重新读取</Button>
  </div>;
  const externalStatus = info.externalState;
  const externalText = externalStatus === 'sent' ? '已发送到施工组飞书群，等待施工组回填' :
    externalStatus === 'failed' ? '发送失败。请核对施工组群配置后重试。' :
    externalStatus ? '外部转派通知正在发送' : '';
  return <div className="space-y-3 border-t pt-3">
    <h4 className="text-sm font-semibold">调试转派</h4>
    <fieldset className="space-y-2" disabled={blocked || command.isPending}>
      <legend className="text-sm font-medium">是否转派给内部调试服务商</legend>
      <div className="flex flex-wrap gap-4">
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="mobile-debug-transfer-direction" checked={direction === 'internal'} onChange={() => { setDirection('internal'); setStaffId(''); }} />是</label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="mobile-debug-transfer-direction" checked={direction === 'external'} onChange={() => { setDirection('external'); setStaffId(''); }} />否，外部转派</label>
      </div>
    </fieldset>
    {direction === 'internal' && <label className="block space-y-1 text-sm">
      <span>新的内部调试服务商</span>
      <Select value={staffId} onValueChange={setStaffId} disabled={command.isPending}>
        <SelectTrigger className="w-full" aria-label="新的内部调试服务商">
          <SelectValue placeholder="请选择" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">请选择</SelectItem>
          {info.internalOptions.map(person => <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>}
    {direction === 'external' && <p className="text-sm">提交后推送到施工组飞书群，由施工组填写新的外部调试服务商。</p>}
    <Button disabled={blocked || !direction || (direction === 'internal' && !staffId) || command.isPending || (direction === 'external' && ['pending', 'sending', 'sent'].includes(externalStatus ?? ''))} onClick={() => { if (direction) command.mutate(direction); }}>{command.isPending ? '正在提交…' : '确认并推送'}</Button>
    {blocked && <p className="text-sm text-muted-foreground">请先保存当前资料或等待操作完成，再转派。</p>}
    {externalText && <p className="text-sm text-muted-foreground" role="status">{externalText}</p>}
  </div>;
}
