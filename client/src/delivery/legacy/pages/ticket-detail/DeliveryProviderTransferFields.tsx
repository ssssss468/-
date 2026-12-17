import { useState } from 'react';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { toast } from 'sonner';
import type { DeliveryFieldDocument } from '@shared/delivery-source/api.interface';
import type { DebugTransferDocument } from '@shared/delivery-source/debugging-transfer';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

type Option = { id: string; name: string };
type AssistInfo = {
  ticketId: string;
  revision: number;
  canAssist: boolean;
  assistBlockedReason?: string;
  debugStaffName: string | null;
  assistDebugStaffName: string | null;
  options: Option[];
};

function FieldRow({ label, value, action }: {
  label: string;
  value: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="min-h-6 whitespace-pre-wrap break-words text-sm leading-6">{value}</div>
      </div>
      {action}
    </div>
  );
}

function TransferButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="mt-5 shrink-0"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onClick}
    >
      转派
    </Button>
  );
}

function ConstructionTransferDialog({ document, refresh }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
}) {
  const [providerId, setProviderId] = useState('');
  const [staffId, setStaffId] = useState('');
  const cache = useQueryClient();
  const base = '/api/delivery-migrated/provider-assignment/' + document.ticketId;
  const providers = useQuery({
    queryKey: ['provider-transfer-providers', document.ticketId],
    queryFn: async () => (await http.get<{ items: Option[] }>(base + '/providers')).data,
    retry: false,
  });
  const staff = useQuery({
    queryKey: ['provider-transfer-staff', document.ticketId, providerId],
    queryFn: async () => (await http.get<{ items: Option[] }>(base + '/provider-staff', {
      params: { providerId },
    })).data,
    enabled: !!providerId,
    retry: false,
  });
  const transfer = useMutation({
    mutationFn: async () => (await http.put<DeliveryFieldDocument>(
      '/api/delivery-migrated/delivery/tickets/' + document.ticketId + '/construction-provider',
      { staffId, revision: document.revision },
    )).data,
    onSuccess: async () => {
      toast.success('施工服务商已回填，执行工单通知已排队');
      await refresh();
    },
    onError: error => toast.error(getErrorMessage(error, '施工服务商转派失败')),
  });
  return (
    <DialogContent className="max-w-sm space-y-4">
      <DialogHeader>
        <DialogTitle>转派施工服务商</DialogTitle>
        <DialogDescription>选择服务商和实际联系人，明确提交后回写工单并推送执行入口。</DialogDescription>
      </DialogHeader>
      <label className="block space-y-2">
        <span className="text-sm font-medium">服务商</span>
        <Select value={providerId} onValueChange={value => { setProviderId(value); setStaffId(''); }}>
          <SelectTrigger aria-label="施工服务商单位"><SelectValue placeholder="请选择服务商" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">请选择服务商</SelectItem>
            {providers.data?.items.map(option => (
              <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="block space-y-2">
        <span className="text-sm font-medium">实际执行人员</span>
        <Select value={staffId} onValueChange={setStaffId} disabled={!providerId}>
          <SelectTrigger aria-label="施工实际执行人员">
            <SelectValue placeholder={providerId ? '请选择实际执行人员' : '请先选择服务商'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">请选择实际执行人员</SelectItem>
            {staff.data?.items.map(option => (
              <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={transfer.isPending} onClick={() => refresh}>取消</Button>
        <Button type="button" disabled={!staffId || transfer.isPending} onClick={() => transfer.mutate()}>
          {transfer.isPending ? '正在提交…' : '确认转派并推送'}
        </Button>
      </div>
    </DialogContent>
  );
}

function DebugTransferDialog({ document, refresh }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
}) {
  const [staffId, setStaffId] = useState('');
  const [externalOpen, setExternalOpen] = useState(false);
  const cache = useQueryClient();
  const url = '/api/delivery-migrated/debugging/tickets/' + document.ticketId + '/transfer';
  const queryKey = ['delivery-field-debug-transfer', document.ticketId];
  const transfer = useQuery({
    queryKey,
    queryFn: async () => (await http.get<DebugTransferDocument>(url)).data,
    enabled: true,
    retry: false,
  });
  const command = useMutation({
    mutationFn: async (direction: 'internal' | 'external') => {
      await http.post(url + '/' + direction, {
        revision: transfer.data!.revision,
        ...(direction === 'internal' ? { staffId } : {}),
      });
      return direction;
    },
    onSuccess: async direction => {
      setStaffId('');
      setExternalOpen(false);
      toast.success(direction === 'internal' ? '调试服务商已变更，任务通知已提交' : '外部转派申请已提交');
      await Promise.all([refresh(), cache.invalidateQueries({ queryKey })]);
    },
    onError: error => toast.error(getErrorMessage(error, '调试服务商转派失败')),
  });
  const info = transfer.data;
  return (
    <DialogContent className="max-w-sm space-y-4">
      <DialogHeader>
        <DialogTitle>转派调试服务商</DialogTitle>
        <DialogDescription>内部转派直接回写并推送；外部转派先推送施工组待办。</DialogDescription>
      </DialogHeader>
      {transfer.isLoading ? <p className="text-sm text-muted-foreground">正在读取转派权限…</p> : null}
      {transfer.isError || !info?.canTransfer ? (
        <p className="text-sm text-destructive">{getErrorMessage(transfer.error, '当前状态或权限不可转派')}</p>
      ) : (
        <>
          <label className="block space-y-2">
            <span className="text-sm font-medium">新的内部调试服务商</span>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger aria-label="新的内部调试服务商"><SelectValue placeholder="请选择" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">请选择</SelectItem>
                {info.internalOptions.map(option => (
                  <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setExternalOpen(value => !value)}>
              外部转派
            </Button>
            <Button type="button" disabled={!staffId || command.isPending} onClick={() => command.mutate('internal')}>
              {command.isPending ? '正在提交…' : '确认内部转派并推送'}
            </Button>
          </div>
          {externalOpen && (
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm">将待办发送到施工组飞书群，由施工组填写新的外部调试服务商。</p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setExternalOpen(false)}>取消</Button>
                <Button type="button" disabled={command.isPending} onClick={() => command.mutate('external')}>
                  确认发送施工组
                </Button>
              </div>
            </div>
          )}
          {info.externalState === 'failed' && <p className="text-sm text-destructive">外部转派通知发送失败，可重试。</p>}
          {['pending', 'sending', 'sent'].includes(info.externalState ?? '') && (
            <p className="text-sm text-muted-foreground">外部转派待办已发送到施工组，等待回填。</p>
          )}
        </>
      )}
      <input type="hidden" value={document.revision} readOnly />
    </DialogContent>
  );
}

function AssistTransferDialog({ document, refresh }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
}) {
  const [staffId, setStaffId] = useState('');
  const cache = useQueryClient();
  const key = ['delivery-field-assist-transfer', document.ticketId];
  const url = '/api/delivery-migrated/debugging/tickets/' + document.ticketId + '/assist-debug';
  const info = useQuery({
    queryKey: key,
    queryFn: async () => (await http.get<AssistInfo>(url)).data,
    retry: false,
  });
  const assign = useMutation({
    mutationFn: async () => (await http.post<AssistInfo>(url, {
      revision: info.data!.revision,
      staffId,
    })).data,
    onSuccess: async () => {
      setStaffId('');
      toast.success('协助调试服务商已回填并触发通知');
      await Promise.all([refresh(), cache.invalidateQueries({ queryKey: key })]);
    },
    onError: error => toast.error(getErrorMessage(error, '协助调试服务商指派失败')),
  });
  return (
    <DialogContent className="max-w-sm space-y-4">
      <DialogHeader>
        <DialogTitle>指派协助调试服务商</DialogTitle>
        <DialogDescription>每次明确提交都会独立推送协助任务通知。</DialogDescription>
      </DialogHeader>
      {info.isLoading ? <p className="text-sm text-muted-foreground">正在读取协助派单信息…</p> : null}
      {info.isError || !info.data?.canAssist ? (
          <p role="alert" className="text-sm text-destructive">{getErrorMessage(info.error, info.data?.assistBlockedReason || '无法确认协助调试指派条件，请刷新后重试')}</p>
      ) : (
        <>
          <label className="block space-y-2">
            <span className="text-sm font-medium">协助调试服务商</span>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger aria-label="协助调试服务商"><SelectValue placeholder="请选择" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">请选择</SelectItem>
                {info.data.options.map(option => (
                  <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={assign.isPending} onClick={() => refresh}>取消</Button>
            <Button type="button" disabled={!staffId || assign.isPending} onClick={() => assign.mutate()}>
              {assign.isPending ? '正在提交…' : '确认指派并推送'}
            </Button>
          </div>
        </>
      )}
    </DialogContent>
  );
}

export default function DeliveryProviderTransferFields({ document, refresh }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
}) {
  const [dialog, setDialog] = useState<'construction' | 'debug' | 'assist' | null>(null);
  const { providerStaffNames: names, constructionTransferState: construction } = document;
  const visible = deliveryRequirementVisibility(document);
  const close = () => setDialog(null);
  if (!visible.construction && !visible.debugging) return null;
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {visible.construction && <FieldRow
        label="施工服务商"
        value={names.constructionStaffName || (construction.reason === '无需施工' ? '无需施工' : '未指定')}
        action={construction.canTransfer && (
          <TransferButton open={dialog === 'construction'} onClick={() => setDialog('construction')} />
        )}
      />}
      {visible.debugging && <FieldRow
        label="调试服务商"
        value={names.debugStaffName || '未指定'}
        action={document.debugMode !== 'none' && (
          <TransferButton open={dialog === 'debug'} onClick={() => setDialog('debug')} />
        )}
      />}
      {visible.debugging && <FieldRow
        label="协助调试服务商"
        value={names.assistDebugStaffName || '未指定'}
        action={document.debugMode !== 'none' && (
          <TransferButton open={dialog === 'assist'} onClick={() => setDialog('assist')} />
        )}
      />}
      {visible.construction && dialog === 'construction' && construction.canTransfer && (
        <Dialog open onOpenChange={value => { if (!value) close(); }}>
          <ConstructionTransferDialog document={document} refresh={async () => { close(); await refresh(); }} />
        </Dialog>
      )}
      {visible.debugging && dialog === 'debug' && (
        <Dialog open onOpenChange={value => { if (!value) close(); }}>
          <DebugTransferDialog document={document} refresh={async () => { close(); await refresh(); }} />
        </Dialog>
      )}
      {visible.debugging && dialog === 'assist' && (
        <Dialog open onOpenChange={value => { if (!value) close(); }}>
          <AssistTransferDialog document={document} refresh={async () => { close(); await refresh(); }} />
        </Dialog>
      )}
    </div>
  );
}
