import { useEffect, useMemo, useState } from 'react';
import './debug-transfer-dialog.css';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { resolveConstructionBriefingFiles, resolveDebugBriefingFiles } from '@shared/delivery-source/delivery-fields';
import { briefingFile } from '@client/src/delivery/BriefingFile';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import type { DeliveryFieldDocument } from '@shared/delivery-source/api.interface';
import type { DebugTransferDocument } from '@shared/delivery-source/debugging-transfer';
import type { ProviderAssignmentDocument } from '@shared/provider-assignment';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { SearchableOptionSelect } from '@client/src/delivery/SearchableOptionSelect';
import BriefingChecklistField, { type BriefingOption } from './BriefingChecklistField';

type Option = { id: string; name: string; phone?: string; unavailableReason?: string };
type ProviderOptionPage = { items: Option[]; hasMore?: boolean };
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
  value: React.ReactNode;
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

function CancelButton({ disabled = false }: { disabled?: boolean }) {
  return <DialogClose asChild><Button type="button" variant="outline" disabled={disabled}>取消</Button></DialogClose>;
}

function OptionSelect({ value, disabled, placeholder, ariaLabel, options, onChange, emptyHint }: {
  value: string;
  disabled?: boolean;
  placeholder: string;
  ariaLabel: string;
  options: Option[];
  onChange: (value: string) => void;
  emptyHint: string;
}) {
  return (
    <SearchableOptionSelect
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      ariaLabel={ariaLabel}
      options={options}
      onChange={onChange}
      emptyText={emptyHint}
    />
  );
}

async function providerOptionPage(base: string, path: string, params: URLSearchParams): Promise<ProviderOptionPage> {
  return (await http.get<ProviderOptionPage>(base + path, { params })).data;
}

function providerPageParam(lastPage: ProviderOptionPage, allPages: ProviderOptionPage[]) {
  return lastPage.hasMore ? allPages.length + 1 : undefined;
}

export function ConstructionTransferDialog({ document, refresh }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
}) {
  const [providerId, setProviderId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [debugProviderId, setDebugProviderId] = useState('');
  const [debugStaffId, setDebugStaffId] = useState('');
  const [checklist, setChecklist] = useState('');
  const [constructionProjects, setConstructionProjects] = useState<BriefingOption[]>([]);
  const [debugProjects, setDebugProjects] = useState<BriefingOption[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [formError, setFormError] = useState('');
  const cache = useQueryClient();
  const allowed = document.constructionTransferState.canTransfer;
  const base = '/api/delivery-migrated/provider-assignment/' + document.ticketId;
  const assignment = useQuery({
    queryKey: ['provider-assignment', document.ticketId],
    queryFn: async () => (await http.get<ProviderAssignmentDocument>(base)).data,
    enabled: allowed,
    retry: false,
  });
  const needsDebug = assignment.data?.needsDebug ?? deliveryRequirementVisibility(document).debugging;
  const allProviders = useInfiniteQuery({
    queryKey: ['provider-transfer-all-providers', document.ticketId],
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<ProviderOptionPage> => {
      const params = new URLSearchParams(pageParam > 1 ? { page: String(pageParam) } : {});
      return providerOptionPage(base, '/providers', params);
    },
    initialPageParam: 1,
    getNextPageParam: providerPageParam,
    enabled: allowed,
  });
  useEffect(() => {
    if (allowed && allProviders.hasNextPage && !allProviders.isFetchingNextPage) void allProviders.fetchNextPage();
  }, [allowed, allProviders.hasNextPage, allProviders.isFetchingNextPage, allProviders.fetchNextPage]);
  const allStaff = useInfiniteQuery({
    queryKey: ['provider-transfer-all-staff', document.ticketId, providerId],
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<ProviderOptionPage> => {
      const params = new URLSearchParams({ providerId });
      if (pageParam > 1) params.set('page', String(pageParam));
      return providerOptionPage(base, '/provider-staff', params);
    },
    initialPageParam: 1,
    getNextPageParam: providerPageParam,
    enabled: allowed && !!providerId,
  });
  useEffect(() => {
    if (providerId && allStaff.hasNextPage && !allStaff.isFetchingNextPage) void allStaff.fetchNextPage();
  }, [providerId, allStaff.hasNextPage, allStaff.isFetchingNextPage, allStaff.fetchNextPage]);
  const debugStaff = useInfiniteQuery({
    queryKey: ['provider-transfer-all-staff', document.ticketId, debugProviderId],
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<ProviderOptionPage> => {
      const params = new URLSearchParams({ providerId: debugProviderId });
      if (pageParam > 1) params.set('page', String(pageParam));
      return providerOptionPage(base, '/provider-staff', params);
    },
    initialPageParam: 1,
    getNextPageParam: providerPageParam,
    enabled: allowed && needsDebug && !!debugProviderId,
  });
  useEffect(() => {
    if (allowed && needsDebug && debugProviderId && debugStaff.hasNextPage && !debugStaff.isFetchingNextPage)
      void debugStaff.fetchNextPage();
  }, [allowed, needsDebug, debugProviderId, debugStaff.hasNextPage, debugStaff.isFetchingNextPage, debugStaff.fetchNextPage]);
  const briefingOptions = useQuery({
    queryKey: ['delivery-briefing-options', document.ticketId],
    queryFn: async () => (await http.get<{ construction: BriefingOption[]; debugging: BriefingOption[] }>(
      '/api/delivery-migrated/delivery/tickets/' + document.ticketId + '/briefing-options',
    )).data,
    enabled: allowed,
    retry: false,
  });
  useEffect(() => {
    const data = assignment.data;
    if (!data || initialized) return;
    const selected = new Map(data.selectedStaff.map(person => [person.id, person]));
    const constructionPerson = selected.get(data.constructionStaffId);
    const debugPerson = data.debugExternal ? selected.get(data.debugStaffId) : undefined;
    setProviderId(constructionPerson?.providerId ?? '');
    setStaffId(constructionPerson?.id ?? '');
    setDebugProviderId(debugPerson?.providerId ?? '');
    setDebugStaffId(debugPerson?.id ?? '');
    setChecklist(data.constructionChecklistUrl ?? '');
    setConstructionProjects(
      data.constructionProjectLists?.length
        ? data.constructionProjectLists.map(file => ({ name: file.name, url: file.url }))
        : resolveConstructionBriefingFiles({
            constructionProjectList: data.constructionProjectList,
            constructionProjectListUrl: data.constructionProjectListUrl,
          }).map(file => ({ name: file.name, url: file.url })),
    );
    setDebugProjects(
      data.debugProjectLists?.length
        ? data.debugProjectLists.map(file => ({ name: file.name, url: file.url }))
        : resolveDebugBriefingFiles({
            debugProjectList: data.debugProjectList,
            debugProjectListUrl: data.debugProjectListUrl,
          }).map(file => ({ name: file.name, url: file.url })),
    );
    setInitialized(true);
  }, [assignment.data, initialized]);
  const providerOptions = useMemo<Option[]>(() => {
    const options = allProviders.data?.pages.flatMap(page => page.items) ?? [];
    for (const person of assignment.data?.selectedStaff ?? []) {
      if (person.providerId && !options.some(option => option.id === person.providerId)) {
        options.push({ id: person.providerId, name: person.providerName || person.providerId });
      }
    }
    return options;
  }, [allProviders.data, assignment.data]);
  const staffOptions = useMemo<Option[]>(() => {
    const options = allStaff.data?.pages.flatMap(page => page.items) ?? [];
    const selected = assignment.data?.selectedStaff.find(person => person.id === staffId);
    if (selected && !options.some(option => option.id === selected.id)) {
      options.push({ id: selected.id, name: selected.name });
    }
    return options;
  }, [allStaff.data, assignment.data, staffId]);
  const debugStaffOptions = useMemo<Option[]>(() => {
    const options = debugStaff.data?.pages.flatMap(page => page.items) ?? [];
    const selected = assignment.data?.selectedStaff.find(person => person.id === debugStaffId);
    if (selected && !options.some(option => option.id === selected.id)) {
      options.push({ id: selected.id, name: selected.name });
    }
    return options;
  }, [debugStaff.data, assignment.data, debugStaffId]);
  const transfer = useMutation({
    mutationFn: async () => (await http.put<DeliveryFieldDocument>(
      '/api/delivery-migrated/delivery/tickets/' + document.ticketId + '/construction-provider',
      {
        constructionProviderId: providerId,
        constructionStaffId: staffId,
        constructionChecklistUrl: checklist.trim(),
        constructionProjectListIds: constructionProjects.map(file => file.name),
        debugProviderId: needsDebug ? debugProviderId : '',
        debugStaffId: needsDebug ? debugStaffId : '',
        debugProjectListIds: needsDebug ? debugProjects.map(file => file.name) : [],
        revision: document.revision,
      },
    )).data,
    onSuccess: async () => {
      toast.success('施工服务商已派单，工单已进入待施工');
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['provider-assignment', document.ticketId] }),
        cache.invalidateQueries({ queryKey: ['delivery-fields', document.ticketId] }),
        cache.invalidateQueries({ queryKey: ['ticket', document.ticketId] }),
        cache.invalidateQueries({ queryKey: ['tickets'] }),
      ]);
      await refresh();
    },
    onError: error => toast.error(getErrorMessage(error, '施工服务商派单失败')),
  });
  const submit = () => {
    setFormError('');
    if (!providerId || !staffId) { setFormError('请选择施工服务商和施工人员'); return; }
    if (!checklist.trim()) { setFormError('请填写施工清单'); return; }
    if (!/^https?:\/\//i.test(checklist.trim())) { setFormError('施工清单请填写 http(s) 链接'); return; }
    if (constructionProjects.length === 0) { setFormError('请选择施工交底资料'); return; }
    if (needsDebug) {
      if (debugProviderId && !debugStaffId) { setFormError('请选择调试人员'); return; }
      if (debugStaffId && !debugProviderId) { setFormError('请选择调试服务商'); return; }
      if (debugStaffId && debugProjects.length === 0) { setFormError('请选择调试交底资料'); return; }
    }
    transfer.mutate();
  };
  const briefingError = briefingOptions.isError ? (
    <p role="alert" className="text-sm text-destructive">
      {getErrorMessage(briefingOptions.error, '交底资料读取失败')}{' '}
      <Button variant="ghost" size="sm" onClick={() => void briefingOptions.refetch()}>重试</Button>
    </p>
  ) : null;
  return (
    <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-2xl">
      <DialogHeader className={headerClass}>
        <DialogTitle>施工派单</DialogTitle>
        <DialogDescription>选择施工服务商并填写施工资料，提交后工单进入待施工并同步飞书卡片。</DialogDescription>
      </DialogHeader>
      <div className={bodyClass}>
      {!allowed ? <p role="status" className="text-sm text-muted-foreground">{document.constructionTransferState.reason || '当前施工阶段不可派单'}</p> : <>
      {assignment.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(assignment.error, '派单信息读取失败')} <Button variant="ghost" size="sm" onClick={() => void assignment.refetch()}>重试</Button></p>}
      <label className="block space-y-2">
        <span className="text-sm font-medium">施工服务商 *</span>
          <OptionSelect
            value={providerId}
            placeholder="请选择施工服务商"
            ariaLabel="施工服务商单位"
            options={providerOptions}
            onChange={value => { setProviderId(value); setStaffId(''); }}
            emptyHint="暂无可选服务商"
          />
      </label>
      {allProviders.isLoading && <p role="status" className="text-sm text-muted-foreground">正在读取服务商…</p>}
      {allProviders.isFetchingNextPage && <p role="status" className="text-sm text-muted-foreground">正在读取更多服务商…</p>}
      {allProviders.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(allProviders.error, '服务商读取失败')} <Button variant="ghost" size="sm" onClick={() => void allProviders.refetch()}>重试</Button></p>}
      <label className="block space-y-2">
        <span className="text-sm font-medium">施工人员 *</span>
          <OptionSelect
            value={staffId}
            disabled={!providerId}
            placeholder={providerId ? '请选择施工人员' : '请先选择施工服务商'}
            ariaLabel="施工实际执行人员"
            options={staffOptions}
            onChange={setStaffId}
            emptyHint="该服务商暂无可选施工人员"
          />
      </label>
      {allStaff.isFetching && <p role="status" className="text-sm text-muted-foreground">正在读取施工人员…</p>}
      {allStaff.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(allStaff.error, '施工人员读取失败')} <Button variant="ghost" size="sm" onClick={() => void allStaff.refetch()}>重试</Button></p>}
      {providerId && allStaff.isSuccess && !(allStaff.data?.pages.some(page => page.items.length)) && <p className="text-sm text-muted-foreground">该服务商暂无可选施工人员，请选择其他服务商。</p>}
      {needsDebug && <>
        <label className="block space-y-2">
          <span className="text-sm font-medium">调试服务商（可选）</span>
          <OptionSelect
            value={debugProviderId}
            placeholder="请选择调试服务商"
            ariaLabel="调试服务商单位"
            options={providerOptions}
            onChange={value => { setDebugProviderId(value); setDebugStaffId(''); setDebugProjects([]); }}
            emptyHint="暂无可选服务商"
          />
        </label>
        {debugProviderId && <label className="block space-y-2">
          <span className="text-sm font-medium">调试人员 *</span>
          <OptionSelect
            value={debugStaffId}
            placeholder="请选择调试人员"
            ariaLabel="调试实际执行人员"
            options={debugStaffOptions}
            onChange={setDebugStaffId}
            emptyHint="该服务商暂无可选调试人员"
          />
        </label>}
        {debugStaff.isFetching && <p role="status" className="text-sm text-muted-foreground">正在读取调试人员…</p>}
        {debugStaff.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(debugStaff.error, '调试人员读取失败')} <Button variant="ghost" size="sm" onClick={() => void debugStaff.refetch()}>重试</Button></p>}
        {debugProviderId && debugStaffId && (
          <div className="min-w-0 space-y-2">
            <BriefingChecklistField
              label="调试交底资料 *"
              options={briefingOptions.data?.debugging ?? []}
              value={debugProjects}
              onChange={setDebugProjects}
              loading={briefingOptions.isLoading}
            />
          </div>
        )}
        <p className="text-sm text-muted-foreground">不选择外派调试服务商时，调试任务由项目负责人办理。</p>
      </>}
      <div className="space-y-2">
        <label htmlFor="construction-dispatch-checklist" className="text-sm font-medium">施工清单（飞书在线文档链接） *</label>
        <Input
          id="construction-dispatch-checklist"
          type="url"
          inputMode="url"
          placeholder="https://xxx.feishu.cn/docs/..."
          value={checklist}
          onChange={event => setChecklist(event.target.value)}
        />
      </div>
      <div className="min-w-0 space-y-2">
        <BriefingChecklistField
          label="施工交底资料 *"
          options={briefingOptions.data?.construction ?? []}
          value={constructionProjects}
          onChange={setConstructionProjects}
          loading={briefingOptions.isLoading}
        />
        {briefingError}
      </div>
      {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
      </>}
      </div>
      <div className={footerClass}>
        <CancelButton disabled={transfer.isPending} />
        {allowed && <Button type="button" disabled={!providerId || !staffId || transfer.isPending} onClick={submit}>
          {transfer.isPending ? '正在提交…' : '确认派单并推送'}
        </Button>}
      </div>
    </DialogContent>
  );
}

export function DebugTransferDialog({ document, refresh }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
}) {
  const [staffId, setStaffId] = useState('');
  const [direction, setDirection] = useState<'internal' | 'external' | ''>('');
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
      setDirection('');
      toast.success(direction === 'internal' ? '调试服务商已变更，任务通知已提交' : '外部转派申请已提交');
      await Promise.all([refresh(), cache.invalidateQueries({ queryKey })]);
    },
    onError: error => toast.error(getErrorMessage(error, '调试服务商转派失败')),
  });
  const info = transfer.data;
  return (
    <DialogContent className={dialogClass + ' debug-transfer-dialog'}>
      <DialogHeader className={headerClass}>
        <DialogTitle>转派调试服务商</DialogTitle>
        <DialogDescription>选择转派方式，确认后推送对应办理人。</DialogDescription>
      </DialogHeader>
      <div className={bodyClass}>
      {transfer.isLoading ? <p role="status" className="text-sm text-muted-foreground">正在读取转派权限…</p> : transfer.isError || !info?.canTransfer ? (
        <p role="alert" className="text-sm text-destructive">{transfer.isError
          ? getErrorMessage(transfer.error, '转派权限读取失败，请关闭后重试')
          : info?.reason || '未获取到转派原因，请关闭后重试'}</p>
      ) : (
        <>
          <fieldset className="debug-transfer-method" disabled={command.isPending}>
            <legend className="text-sm font-medium">是否转派给内部调试服务商</legend>
            <div className="debug-transfer-choices">
              <label className={direction === 'internal' ? 'debug-transfer-choice is-selected' : 'debug-transfer-choice'}><input type="radio" name="debug-transfer-direction" checked={direction === 'internal'} onChange={() => { setDirection('internal'); setStaffId(''); }} /><span><strong>是，内部转派</strong><small>选择内部人员接手调试</small></span></label>
              <label className={direction === 'external' ? 'debug-transfer-choice is-selected' : 'debug-transfer-choice'}><input type="radio" name="debug-transfer-direction" checked={direction === 'external'} onChange={() => { setDirection('external'); setStaffId(''); }} /><span><strong>否，外部转派</strong><small>交由施工组安排服务商</small></span></label>
            </div>
          </fieldset>
          {direction === 'internal' && <label className="block space-y-2">
            <span className="text-sm font-medium">新的内部调试服务商</span>
            <OptionSelect
              value={staffId}
              disabled={command.isPending}
              placeholder="请选择"
              ariaLabel="新的内部调试服务商"
              options={info.internalOptions}
              onChange={setStaffId}
              emptyHint="暂无可选内部调试人员"
            />
          </label>}
          {direction === 'external' && (
            <div className="debug-transfer-notice">
              <p>提交后，施工组飞书群将收到转派待办，由施工组填写新的外部调试服务商。</p>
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
        {info?.canTransfer && !transfer.isError && <Button type="button" disabled={!direction || (direction === 'internal' && !staffId) || command.isPending} onClick={() => { if (direction) command.mutate(direction); }}>
          {command.isPending ? '正在提交…' : '确认并推送'}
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
            <OptionSelect
              value={staffId}
              placeholder="请选择"
              ariaLabel="协助调试服务商"
              options={info.data.options}
              onChange={setStaffId}
              emptyHint="暂无可选协助调试人员"
            />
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

export default function DeliveryProviderTransferFields({ document, refresh, showBriefings = false }: {
  document: DeliveryFieldDocument;
  refresh: () => Promise<void>;
  showBriefings?: boolean;
}) {
  const [dialog, setDialog] = useState<'construction' | 'debug' | 'assist' | null>(null);
  const { providerStaffNames: names, constructionTransferState: construction } = document;
  const visible = deliveryRequirementVisibility(document);
  const checklistRaw = document.values.constructionChecklistUrl?.trim() ?? '';
  const checklistUrl = /^https?:\/\//i.test(checklistRaw) ? checklistRaw : undefined;
  const constructionBriefings = resolveConstructionBriefingFiles(document.values);
  const debugBriefings = resolveDebugBriefingFiles(document.values);
  const canReviewConstruction = document.availableActions?.includes('construction:review') ?? false;
  const canReviewDebugging = document.availableActions?.includes('debugging:review') ?? false;
  const canTransferConstruction = document.availableActions?.includes('construction:transfer') ?? true;
  const canTransferDebugging = document.availableActions?.includes('debugging:transfer') ?? true;
  const close = () => setDialog(null);
  if (!visible.construction && !visible.debugging) return null;
  return (
    <div className="space-y-5">
      {(canReviewConstruction || canReviewDebugging) && (
        <nav aria-label="审核操作" className="flex flex-wrap gap-2">
          {canReviewConstruction && (
            <Button variant="outline" size="sm" asChild>
              <Link to={'/delivery/construction-review/' + document.ticketId}>施工审核</Link>
            </Button>
          )}
          {canReviewDebugging && (
            <Button variant="outline" size="sm" asChild>
              <Link to={'/delivery/debugging-review/' + document.ticketId}>外部调试审核</Link>
            </Button>
          )}
        </nav>
      )}
      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {visible.construction && <FieldRow
        label="施工服务商"
        value={names.constructionStaffName || (construction.reason === '无需施工' ? '无需施工' : '未指定')}
        action={canTransferConstruction && (
          <TransferButton open={dialog === 'construction'} onClick={() => setDialog('construction')} />
        )}
      />}
      {visible.construction && showBriefings && <FieldRow
        label="施工清单"
        value={checklistUrl ? (
          <UniversalLink className="break-all text-primary hover:underline" to={checklistUrl} target="_blank" rel="noreferrer">
            点击查看文档
          </UniversalLink>
        ) : (checklistRaw || '—')}
      />}
      {visible.construction && showBriefings && <FieldRow
        label="施工交底资料"
        value={constructionBriefings.length
          ? constructionBriefings.map((file, index) => (
              <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
            ))
          : '—'}
      />}
      {visible.construction && <FieldRow
        label="施工队"
        value={names.constructionTeamName || '—'}
      />}
      {visible.construction && <FieldRow
        label="施工服务商联系方式"
        value={names.constructionContactPhone || '—'}
      />}
      {visible.debugging && <FieldRow
        label="调试服务商"
        value={names.debugStaffName || '未指定'}
        action={canTransferDebugging && document.debugMode !== 'none' && (
          <TransferButton open={dialog === 'debug'} onClick={() => setDialog('debug')} />
        )}
      />}
      {visible.debugging && showBriefings && <FieldRow
        label="调试交底资料"
        value={debugBriefings.length
          ? debugBriefings.map((file, index) => (
              <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
            ))
          : '—'}
      />}
      {visible.debugging && names.debugExternal && <FieldRow
        label="调试队"
        value={names.debugTeamName || '—'}
      />}
      {visible.debugging && names.debugExternal && <FieldRow
        label="调试服务商联系方式"
        value={names.debugContactPhone || '—'}
      />}
      {visible.debugging && <FieldRow
        label="协助调试服务商"
        value={names.assistDebugStaffName || '未指定'}
        action={canTransferDebugging && document.debugMode !== 'none' && (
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
    </div>
  );
}
