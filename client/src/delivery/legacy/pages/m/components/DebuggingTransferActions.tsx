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
  const [showExternal, setShowExternal] = useState(false);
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
      setShowExternal(false);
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
    <label className="block space-y-1 text-sm">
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
    </label>
    <div className="flex flex-wrap gap-2">
      <Button disabled={blocked || !staffId || command.isPending} onClick={() => command.mutate('internal')}>确认内部转派并推送</Button>
      <Button variant="outline" onClick={() => setShowExternal(true)}
        disabled={blocked || command.isPending || externalStatus === 'pending' || externalStatus === 'sending' || externalStatus === 'sent'}>
        {externalStatus === 'failed' ? '重试外部转派通知' : '外部转派'}
      </Button>
    </div>
    {blocked && <p className="text-sm text-muted-foreground">请先保存当前资料或等待操作完成，再转派。</p>}
    {externalText && <p className="text-sm text-muted-foreground" role="status">{externalText}</p>}
    {showExternal && <div className="space-y-2 rounded border p-3">
      <p className="text-sm">将待办发送到施工组飞书群，由施工组填写新的外部调试服务商。</p>
      <div className="flex gap-2">
        <Button disabled={blocked || command.isPending} onClick={() => command.mutate('external')}>确认发送</Button>
        <Button variant="outline" disabled={command.isPending} onClick={() => setShowExternal(false)}>取消</Button>
      </div>
    </div>}
  </div>;
}
