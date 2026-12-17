import { useState } from 'react';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { toast } from 'sonner';
import type { DeliveryFieldDocument } from '@shared/delivery-source/api.interface';
import type { DebugTransferDocument } from '@shared/delivery-source/debugging-transfer';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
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
      className="h-9 shrink-0 self-end"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onClick}
    >
      转派
    </Button>
  );
}

const dialogClass = 'grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-lg';
const headerClass = 'border-b px-5 py-5 text-left sm:px-6';
const bodyClass = 'min-h-0 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6';
const footerClass = 'flex flex-wrap justify-end gap-2 border-t bg-muted/20 px-5 py-4 sm:px-6 [&_button]:min-h-11 [&_button]:whitespace-normal';
const selectClass = 'w-full min-w-0 [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate';
const optionsClass = 'max-w-[calc(100vw-3rem)] [&_[data-slot=select-item]]:whitespace-normal [&_[data-slot=select-item]]:break-words';

function CancelButton({ disabled = false }: { disabled?: boolean }) {
  return <DialogClose asChild><Button type="button" variant="outline" disabled={disabled}>取消</Button></DialogClose>;
}

function ConstructionTransferDialog({ document, refresh }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
}) {
  const [providerId, setProviderId] = useState('');
  const [staffId, setStaffId] = useState('');
  const allowed = document.constructionTransferState.canTransfer;
  const base = '/api/delivery-migrated/provider-assignment/' + document.ticketId;
  const providers = useQuery({
    queryKey: ['provider-transfer-providers', document.ticketId],
    queryFn: async () => (await http.get<{ items: Option[] }>(base + '/providers')).data,
    retry: false,
    enabled: allowed,
  });
  const staff = useQuery({
    queryKey: ['provider-transfer-staff', document.ticketId, providerId],
    queryFn: async () => (await http.get<{ items: Option[] }>(base + '/provider-staff', {
      params: { providerId },
    })).data,
    enabled: allowed && !!providerId,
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
    <DialogContent className={dialogClass}>
      <DialogHeader className={headerClass}>
        <DialogTitle>转派施工服务商</DialogTitle>
        <DialogDescription>选择服务商和实际联系人，明确提交后回写工单并推送执行入口。</DialogDescription>
      </DialogHeader>
      <div className={bodyClass}>
      {!allowed ? <p role="status" className="text-sm text-muted-foreground">{document.constructionTransferState.reason || '当前施工阶段不可转派'}</p> : <>
      <label className="block space-y-2">
        <span className="text-sm font-medium">服务商</span>
        <Select value={providerId} onValueChange={value => { setProviderId(value); setStaffId(''); }}>
          <SelectTrigger className={selectClass} aria-label="施工服务商单位"><SelectValue placeholder="请选择服务商" /></SelectTrigger>
          <SelectContent className={optionsClass}>
            <SelectItem value="">请选择服务商</SelectItem>
            {providers.data?.items.map(option => (
              <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      {providers.isLoading && <p role="status" className="text-sm text-muted-foreground">正在读取服务商…</p>}
      {providers.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(providers.error, '服务商读取失败')} <Button variant="ghost" onClick={() => void providers.refetch()}>重试</Button></p>}
      <label className="block space-y-2">
        <span className="text-sm font-medium">实际执行人员</span>
        <Select value={staffId} onValueChange={setStaffId} disabled={!providerId}>
          <SelectTrigger className={selectClass} aria-label="施工实际执行人员">
            <SelectValue placeholder={providerId ? '请选择实际执行人员' : '请先选择服务商'} />
          </SelectTrigger>
          <SelectContent className={optionsClass}>
            <SelectItem value="">请选择实际执行人员</SelectItem>
            {staff.data?.items.map(option => (
              <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      {staff.isFetching && <p role="status" className="text-sm text-muted-foreground">正在读取执行人员…</p>}
      {staff.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(staff.error, '执行人员读取失败')} <Button variant="ghost" onClick={() => void staff.refetch()}>重试</Button></p>}
      {providerId && staff.isSuccess && !staff.data.items.length && <p className="text-sm text-muted-foreground">该服务商暂无可选执行人员，请选择其他服务商。</p>}
      </>}
      </div>
      <div className={footerClass}>
        <CancelButton disabled={transfer.isPending} />
        {allowed && <Button type="button" disabled={!staffId || staff.isFetching || staff.isError || transfer.isPending} onClick={() => transfer.mutate()}>
          {transfer.isPending ? '正在提交…' : '确认转派并推送'}
        </Button>}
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
    <DialogContent className={dialogClass}>
      <DialogHeader className={headerClass}>
        <DialogTitle>转派调试服务商</DialogTitle>
        <DialogDescription>内部转派直接回写并推送；外部转派先推送施工组待办。</DialogDescription>
      </DialogHeader>
      <div className={bodyClass}>
      {transfer.isLoading ? <p role="status" className="text-sm text-muted-foreground">正在读取转派权限…</p> : transfer.isError || !info?.canTransfer ? (
        <p role="alert" className="text-sm text-destructive">{transfer.isError
          ? getErrorMessage(transfer.error, '转派权限读取失败，请关闭后重试')
          : info?.reason || '未获取到转派原因，请关闭后重试'}</p>
      ) : (
        <>
          <label className="block space-y-2">
            <span className="text-sm font-medium">新的内部调试服务商</span>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger className={selectClass} aria-label="新的内部调试服务商"><SelectValue placeholder="请选择" /></SelectTrigger>
              <SelectContent className={optionsClass}>
                <SelectItem value="">请选择</SelectItem>
                {info.internalOptions.map(option => (
                  <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={command.isPending} aria-expanded={externalOpen} onClick={() => setExternalOpen(value => !value)}>
              外部转派
            </Button>
          </div>
          {externalOpen && (
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm">将待办发送到施工组飞书群，由施工组填写新的外部调试服务商。</p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={command.isPending} onClick={() => setExternalOpen(false)}>返回内部转派</Button>
              </div>
            </div>
          )}
          {info.externalState === 'failed' && <p className="text-sm text-destructive">外部转派通知发送失败，可重试。</p>}
          {['pending', 'sending', 'sent'].includes(info.externalState ?? '') && (
            <p className="text-sm text-muted-foreground">外部转派待办已发送到施工组，等待回填。</p>
          )}
        </>
      )}
      </div>
      <div className={footerClass}>
        <CancelButton disabled={command.isPending} />
        {info?.canTransfer && !transfer.isError && <Button type="button" disabled={(!externalOpen && !staffId) || command.isPending} onClick={() => command.mutate(externalOpen ? 'external' : 'internal')}>
          {command.isPending ? '正在提交…' : externalOpen ? '确认发送施工组' : '确认内部转派并推送'}
        </Button>}
      </div>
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
    <DialogContent className={dialogClass}>
      <DialogHeader className={headerClass}>
        <DialogTitle>指派协助调试服务商</DialogTitle>
        <DialogDescription>每次明确提交都会独立推送协助任务通知。</DialogDescription>
      </DialogHeader>
      <div className={bodyClass}>
      {info.isLoading ? <p role="status" className="text-sm text-muted-foreground">正在读取协助派单信息…</p> : info.isError || !info.data?.canAssist ? (
        <p role="alert" className="text-sm text-destructive">{getErrorMessage(info.error, info.data?.assistBlockedReason || '无法确认协助调试指派条件，请刷新后重试')}</p>
      ) : (
        <>
          <label className="block space-y-2">
            <span className="text-sm font-medium">协助调试服务商</span>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger className={selectClass} aria-label="协助调试服务商"><SelectValue placeholder="请选择" /></SelectTrigger>
              <SelectContent className={optionsClass}>
                <SelectItem value="">请选择</SelectItem>
                {info.data.options.map(option => (
                  <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </>
      )}
      </div>
      <div className={footerClass}>
        <CancelButton disabled={assign.isPending} />
        {info.data?.canAssist && !info.isError && <Button type="button" disabled={!staffId || assign.isPending} onClick={() => assign.mutate()}>
          {assign.isPending ? '正在提交…' : '确认指派并推送'}
        </Button>}
      </div>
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
        action={
          <TransferButton open={dialog === 'construction'} onClick={() => setDialog('construction')} />
        }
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
      {visible.construction && dialog === 'construction' && (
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
