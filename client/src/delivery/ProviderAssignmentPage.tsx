import { useCallback, useEffect, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { X } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { ProviderAssignmentDetails as Details, ProviderAssignmentDocument } from '@shared/provider-assignment';
import { briefingFile } from './BriefingFile';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ProviderAssignmentDetails from './ProviderAssignmentDetails';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  BaseCombobox,
  BaseComboboxItem,
  ItemPill,
} from '@client/src/components/business-ui/entity-combobox';
import { getApiErrorMessage } from '@/lib/api-error';

const api = '/api/delivery-migrated/provider-assignment';
type DirectoryOption = { id: string; name: string; unavailableReason?: string };
type DirectoryValue = { id: string; name: string; unavailableReason?: string };

async function fetchDirectoryOptions(url: string, keyword: string) {
  return (await http.get<{ items: DirectoryOption[] }>(url, { params: { keyword } })).data;
}

const directoryValue = (item: DirectoryOption): DirectoryValue => ({
  id: item.id,
  name: item.name,
});

function renderDirectoryItem(item: DirectoryOption, isSelected: boolean, className?: string) {
  return (
    <BaseComboboxItem item={item} getItemValue={directoryValue} isSelected={isSelected} className={className}>
      {item.name}{item.unavailableReason ? `（${item.unavailableReason}）` : ''}
    </BaseComboboxItem>
  );
}

function renderDirectoryTag(
  value: DirectoryValue,
  onClose: (value: DirectoryValue, event: ReactMouseEvent) => void,
  disabled?: boolean,
) {
  return (
    <ItemPill
      label={value.name}
      disabled={disabled}
      suffix={disabled ? null : (
        <button
          type="button"
          aria-label={'清除' + value.name}
          className="ml-1 rounded-sm opacity-70 transition-opacity hover:opacity-100"
          onClick={(event) => onClose(value, event)}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    />
  );
}

export default function ProviderAssignmentPage() {
  const { id } = useParams(), cache = useQueryClient();
  const [construction, setConstruction] = useState<DirectoryValue | null>(null),
    [debug, setDebug] = useState<DirectoryValue | null>(null),
    [checklist, setChecklist] = useState(''),
    [constructionProject, setConstructionProject] = useState(''),
    [debugProject, setDebugProject] = useState(''),
    [detailsOpen, setDetailsOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const q = useQuery({
    queryKey: ['provider-assignment', id],
    queryFn: async () => (await http.get<ProviderAssignmentDocument>(api + '/' + id)).data,
    retry: false,
  });
  useEffect(() => {
    if (q.data) {
      const selected = new Map(q.data.selectedStaff.map(person => [person.id, person]));
      setConstruction(selected.get(q.data.constructionStaffId) ?? null);
      setDebug(q.data.needsDebug ? selected.get(q.data.debugStaffId) ?? null : null);
      setConstructionProvider(null);
      setDebugProvider(null);
      setChecklist(q.data.constructionChecklistUrl ?? '');
      setConstructionProject(q.data.constructionProjectList ?? '');
      setDebugProject(q.data.debugProjectList ?? '');
    }
  }, [q.data]);
  const constructionProjectLists = useQuery({
    queryKey: ['assignment-project-lists', id, 'construction'],
    queryFn: async () => (await http.get<{ items: { id: string; name: string; url: string }[] }>(
      api + '/' + id + '/project-lists', { params: { purpose: 'construction' } },
    )).data,
    enabled: !!q.data?.canComplete,
    retry: false,
  });
  const debugProjectLists = useQuery({
    queryKey: ['assignment-project-lists', id, 'debugging'],
    queryFn: async () => (await http.get<{ items: { id: string; name: string; url: string }[] }>(
      api + '/' + id + '/project-lists', { params: { purpose: 'debugging' } },
    )).data,
    enabled: !!q.data?.canComplete,
    retry: false,
  });
  const fileUrl = (name: string, source: typeof constructionProjectLists) =>
    source.data?.items.find(file => file.name === name)?.url;
  const briefingRetry = (source: typeof constructionProjectLists, label: string) => (
    <div className="flex items-center gap-2">
      <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(source.error)}</p>
      <Button type="button" size="sm" variant="outline" onClick={() => source.refetch()}>重试{label}</Button>
    </div>
  );
  const fileSelect = (
    label: string,
    name: string,
    onChange: (name: string) => void,
    source: typeof constructionProjectLists,
  ) => (
    <div className="min-w-0 space-y-2">
      <Label>{label} *</Label>
      <Select value={name} onValueChange={onChange}>
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue placeholder={source.isLoading ? '正在加载…' : '请选择' + label} />
        </SelectTrigger>
        <SelectContent className="max-h-60">
          {source.data?.items.map(file => (
            <SelectItem key={file.id} value={file.name}>{file.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {source.isError ? briefingRetry(source, label) : null}
      {name && fileUrl(name, source) && <p className="text-sm">{briefingFile('查看文件', fileUrl(name, source))}</p>}
      {!source.isLoading && !source.isError && source.data?.items.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">暂无{label}，请联系管理员维护来源。</p>
      )}
    </div>
  );
  const [constructionProvider, setConstructionProvider] = useState<DirectoryValue | null>(null),
    [debugProvider, setDebugProvider] = useState<DirectoryValue | null>(null);
  const details = useQuery({
    queryKey: ['provider-assignment-details', id, q.data?.revision],
    queryFn: async () => (await http.get<Details>(api + '/' + id + '/details')).data,
    enabled: detailsOpen && !!q.data,
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
  const providerFetcher = useCallback(
    (keyword: string) => fetchDirectoryOptions(api + '/' + id + '/providers', keyword),
    [id],
  );
  const constructionStaffFetcher = useCallback(
    (keyword: string) => {
      if (!constructionProvider) return Promise.resolve({ items: [] });
      return (async () => (await http.get<{ items: DirectoryOption[] }>(
        api + '/' + id + '/provider-staff',
        { params: { providerId: constructionProvider.id, keyword } },
      )).data)();
    },
    [id, constructionProvider],
  );
  const debugStaffFetcher = useCallback(
    (keyword: string) => {
      if (!debugProvider) return Promise.resolve({ items: [] });
      return (async () => (await http.get<{ items: DirectoryOption[] }>(
        api + '/' + id + '/provider-staff',
        { params: { providerId: debugProvider.id, keyword } },
      )).data)();
    },
    [id, debugProvider],
  );
  const selectedPerson = (personId: string) =>
    q.data?.selectedStaff?.find(person => person.id === personId) ?? null;
  const providerField = (
    label: string,
    value: DirectoryValue | null,
    onChange: (value: DirectoryValue | null) => void,
    required = true,
  ) => (
    <div className="space-y-2">
      <Label>{label.replace('服务商', '') + '服务商'}{required ? ' *' : ''}</Label>
      <BaseCombobox
        triggerType="search"
        fetchFn={providerFetcher}
        fetchEmpty
        multiple={false}
        value={value}
        getItemValue={directoryValue}
        getOptionDisabled={(item) => !!item.unavailableReason}
        renderItem={renderDirectoryItem}
        renderTag={renderDirectoryTag}
        placeholder="请选择或输入名称搜索"
        searchPlaceholder="输入服务商名称搜索"
        emptyText="未找到匹配服务商"
        onChange={onChange}
      />
    </div>
  );
  const staffField = (
    label: string,
    provider: DirectoryValue | null,
    value: DirectoryValue | null,
    onChange: (value: DirectoryValue | null) => void,
    fetchFn: (keyword: string) => Promise<{ items: DirectoryOption[] }>,
    required = true,
  ) => (
    <div className="space-y-2">
      <Label>{label.replace('服务商', '')}人员{required ? ' *' : ''}</Label>
      <BaseCombobox
        triggerType="search"
        fetchFn={fetchFn}
        fetchEmpty={!!provider}
        disabled={!provider}
        multiple={false}
        value={value}
        getItemValue={directoryValue}
        renderItem={renderDirectoryItem}
        renderTag={renderDirectoryTag}
        placeholder={provider ? '请选择或输入姓名搜索' : '请先选择服务商'}
        searchPlaceholder="输入人员姓名搜索"
        emptyText={provider ? '该服务商暂无匹配的启用人员' : '请先选择服务商'}
        onChange={(next) => {
          if (Array.isArray(next)) return;
          onChange(next);
          if (label === '调试服务商') setDebugProject('');
        }}
      />
    </div>
  );
  return (
    <main className="mx-auto max-w-3xl space-y-5 p-6">
      <Link className="text-primary" to="/delivery/tickets/delivery">返回交付工单</Link>
      <Card>
        <CardHeader><CardTitle>确认施工及调试服务商</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          {q.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : q.isError ? (
            <p role="alert">{getApiErrorMessage(q.error)}</p>
          ) : q.data ? (
            <>
              <div className="space-y-2 text-sm">
                <p>工单号：{q.data.ticketNo}</p>
                <p>项目名称：{q.data.projectName}</p>
                <Button type="button" variant="outline" onClick={() => setDetailsOpen(true)}>查看工单</Button>
              </div>
              {q.data.job.state === 'complete' ? (
                <div className="space-y-2">
                  <p className="text-green-700">服务商已确认并回填工单</p>
                  {q.data.needsDebug && (
                    <p>调试服务商：{selectedPerson(q.data.debugStaffId)?.name || '—'}</p>
                  )}
                  <p>施工服务商：{selectedPerson(q.data.constructionStaffId)?.name || '—'}</p>
                  {q.data.constructionChecklistUrl ? (
                    <p>施工清单：<a className="text-primary underline" href={q.data.constructionChecklistUrl} target="_blank" rel="noreferrer">点击查看文档</a></p>
                  ) : null}
                  {q.data.constructionProjectList ? (
                    <p>施工交底资料：{briefingFile(q.data.constructionProjectList, q.data.constructionProjectListUrl)}</p>
                  ) : null}
                  {q.data.needsDebug && q.data.debugProjectList ? (
                    <p>调试交底资料：{briefingFile(q.data.debugProjectList, q.data.debugProjectListUrl)}</p>
                  ) : null}
                </div>
              ) : q.data.canComplete ? (
                <form
                  className="space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError('');
                    if (!constructionProvider || !construction || !checklist.trim() || !constructionProject) {
                      setError('请填写施工服务商、施工人员、施工清单和施工交底资料');
                      return;
                    }
                    if (q.data.needsDebug && debug && (!debugProvider || !debugProject)) {
                      setError('填写了调试人员时，调试服务商和调试交底资料必填');
                      return;
                    }
                    setBusy(true);
                    try {
                      if (checklist && !/^https?:\/\//i.test(checklist.trim())) {
                        setError('施工清单请填写 http(s) 链接');
                        setBusy(false);
                        return;
                      }
                      await http.post(api + '/' + id + '/complete', {
                        constructionProviderId: constructionProvider.id,
                        constructionStaffId: construction.id,
                        debugProviderId: q.data.needsDebug ? debugProvider?.id ?? '' : '',
                        debugStaffId: q.data.needsDebug ? debug?.id ?? '' : '',
                        constructionChecklistUrl: checklist.trim(),
                        constructionProjectList: constructionProject,
                        constructionProjectListUrl: fileUrl(constructionProject, constructionProjectLists),
                        debugProjectListUrl: q.data.needsDebug && debug ? fileUrl(debugProject, debugProjectLists) : undefined,
                        debugProjectList: q.data.needsDebug && debug ? debugProject : '',
                        revision: q.data.revision,
                      });
                      await Promise.all([
                        cache.invalidateQueries({ queryKey: ['provider-assignment', id] }),
                        cache.invalidateQueries({ queryKey: ['tickets'] }),
                        cache.invalidateQueries({ queryKey: ['ticket', id] }),
                      ]);
                    } catch (reason) {
                      setError(getApiErrorMessage(reason));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {q.data.needsDebug ? (
                    providerField('调试服务商', debugProvider, (next) => {
                      setDebugProvider(next);
                      setDebug(null);
                      setDebugProject('');
                    }, false)
                  ) : (
                    <p className="text-sm text-muted-foreground">无需调试</p>
                  )}
                  {providerField('施工服务商', constructionProvider, (next) => {
                    setConstructionProvider(next);
                    setConstruction(null);
                  })}
                  {staffField(
                    '施工服务商',
                    constructionProvider,
                    construction,
                    setConstruction,
                    constructionStaffFetcher,
                  )}
                  {q.data.needsDebug ? staffField(
                    '调试服务商',
                    debugProvider,
                    debug,
                    (next) => {
                      setDebug(next);
                      setDebugProject('');
                    },
                    debugStaffFetcher,
                    false,
                  ) : null}
                  <div className="space-y-2">
                    <Label htmlFor="construction-checklist">施工清单（飞书在线文档链接） *</Label>
                    <Input
                      id="construction-checklist"
                      type="url"
                      inputMode="url"
                      placeholder="https://xxx.feishu.cn/docs/..."
                      value={checklist}
                      onChange={(e) => setChecklist(e.target.value)}
                    />
                    {checklist && /^https?:\/\//i.test(checklist.trim()) && (
                      <p className="text-sm text-muted-foreground">
                        提交后将回填工单，点击可{' '}
                        <a className="text-primary underline" href={checklist.trim()} target="_blank" rel="noreferrer">查看文档</a>
                      </p>
                    )}
                  </div>
                  {fileSelect('施工交底资料', constructionProject, setConstructionProject, constructionProjectLists)}
                  {q.data.needsDebug && debug && fileSelect('调试交底资料', debugProject, setDebugProject, debugProjectLists)}
                  {error && <p role="alert" className="text-destructive">{error}</p>}
                  <Button type="submit" disabled={busy}>{busy ? '提交中…' : '提交并回填工单'}</Button>
                </form>
              ) : (
                <p>请由服务商确认群成员办理。</p>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader><DialogTitle>工单信息</DialogTitle></DialogHeader>
          {details.isFetching ? <Skeleton className="h-64 w-full"/> : details.isError ? <div className="space-y-3"><p role="alert">{getApiErrorMessage(details.error)}</p><Button variant="outline" onClick={()=>void details.refetch()}>重试读取工单</Button></div> : details.data ? <ProviderAssignmentDetails data={details.data}/> : null}
        </DialogContent>
      </Dialog>
    </main>
  );
}
