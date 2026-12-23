import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { X } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { ProviderAssignmentDetails as Details, ProviderAssignmentDocument } from '@shared/provider-assignment';
import { briefingFile } from './BriefingFile';
import { resolveConstructionBriefingFiles, resolveDebugBriefingFiles } from '@shared/delivery-source/delivery-fields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ProviderAssignmentDetails from './ProviderAssignmentDetails';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  BaseCombobox,
  BaseComboboxItem,
  ItemPill,
} from '@client/src/components/business-ui/entity-combobox';
import { getApiErrorMessage } from '@/lib/api-error';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const api = '/api/delivery-migrated/provider-assignment';
type DirectoryOption = { id: string; name: string; phone?: string; unavailableReason?: string };
type DirectoryValue = { id: string; name: string; phone?: string; unavailableReason?: string };

function filterDirectoryOptions(options: DirectoryOption[], keyword: string, withPhone = false) {
  const value = keyword.trim().toLocaleLowerCase('zh-Hans-CN');
  if (!value) return options;
  return options.filter((option) =>
    (withPhone ? `${option.name} ${option.phone ?? ''}` : option.name)
      .toLocaleLowerCase('zh-Hans-CN')
      .includes(value));
}

const directoryValue = (item: DirectoryOption): DirectoryValue => ({
  id: item.id,
  name: item.name,
  ...(item.phone ? { phone: item.phone } : {}),
});

const directoryLabel = (value: DirectoryValue): string =>
  value.phone ? `${value.name} ${value.phone}` : value.name;

function renderDirectoryItem(item: DirectoryOption, isSelected: boolean, className?: string) {
  return (
    <BaseComboboxItem item={item} getItemValue={directoryValue} isSelected={isSelected} className={className}>
      {item.name}{item.phone ? <span className="ml-2 text-muted-foreground">{item.phone}</span> : null}{item.unavailableReason ? `（${item.unavailableReason}）` : ''}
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
      label={directoryLabel(value)}
      disabled={disabled}
      suffix={disabled ? null : (
        <button
          type="button"
          aria-label={'清除' + directoryLabel(value)}
          className="ml-1 rounded-sm opacity-70 transition-opacity hover:opacity-100"
          onClick={(event) => onClose(value, event)}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    />
  );
}

function documentBriefingFiles(data: ProviderAssignmentDocument | undefined) {
  if (!data) return [];
  if (data.constructionProjectLists?.length) return data.constructionProjectLists;
  return resolveConstructionBriefingFiles({
    constructionProjectList: data.constructionProjectList,
    constructionProjectListUrl: data.constructionProjectListUrl,
  }).map((file) => ({ id: file.name, name: file.name, url: file.url }));
}

function documentDebugBriefingFiles(data: ProviderAssignmentDocument | undefined) {
  if (!data) return [];
  if (data.debugProjectLists?.length) {
    return data.debugProjectLists.map((file, index) => ({
      id: file.id || file.name || String(index),
      name: file.name,
      url: file.url,
    }));
  }
  return resolveDebugBriefingFiles({
    debugProjectList: data.debugProjectList,
    debugProjectListUrl: data.debugProjectListUrl,
  }).map((file) => ({ id: file.name, name: file.name, url: file.url }));
}

export default function ProviderAssignmentPage() {
  const { id } = useParams(), cache = useQueryClient();
  const [construction, setConstruction] = useState<DirectoryValue | null>(null),
    [constructionProvider, setConstructionProvider] = useState<DirectoryValue | null>(null),
    [debugProvider, setDebugProvider] = useState<DirectoryValue | null>(null),
    [debugStaff, setDebugStaff] = useState<DirectoryValue | null>(null),
    [checklist, setChecklist] = useState(''),
    [constructionProjects, setConstructionProjects] = useState<DirectoryValue[]>([]),
    [debugProjects, setDebugProjects] = useState<DirectoryValue[]>([]),
    [detailsOpen, setDetailsOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [cancelBusy, setCancelBusy] = useState(false),
    [error, setError] = useState('');
  const q = useQuery({
    queryKey: ['provider-assignment', id],
    queryFn: async () => (await http.get<ProviderAssignmentDocument>(api + '/' + id)).data,
    retry: false,
  });
  const directoryRequests = useRef(new Map<string, Promise<DirectoryOption[]>>());
  const loadDirectoryOptions = useCallback((url: string, params: Record<string, string> = {}) => {
    const query = new URLSearchParams({ ...params, pageSize: '200' }).toString();
    const cacheKey = `${url}?${query}`;
    const cached = directoryRequests.current.get(cacheKey);
    if (cached) return cached;
    const request = (async () => {
      const items: DirectoryOption[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const { data } = await http.get<{ items: DirectoryOption[]; hasMore?: boolean }>(url, {
          params: { ...params, page, pageSize: 200 },
        });
        items.push(...data.items);
        if (!data.hasMore) break;
      }
      return items;
    })().catch((error) => {
      directoryRequests.current.delete(cacheKey);
      throw error;
    });
    directoryRequests.current.set(cacheKey, request);
    return request;
  }, []);
  useEffect(() => {
    if (q.data) {
      const selected = new Map(q.data.selectedStaff.map(person => [person.id, person]));
      const constructionPerson = selected.get(q.data.constructionStaffId);
      const debugPerson = q.data.debugExternal ? selected.get(q.data.debugStaffId) : undefined;
      const providerValue = (person: typeof constructionPerson): DirectoryValue | null =>
        person?.providerId ? {
          id: person.providerId,
          name: person.providerName || person.providerId,
        } : null;
      setConstruction(constructionPerson ? directoryValue(constructionPerson) : null);
      setConstructionProvider(providerValue(constructionPerson));
      setDebugStaff(debugPerson ? directoryValue(debugPerson) : null);
      setDebugProvider(providerValue(debugPerson));
      setChecklist(q.data.constructionChecklistUrl ?? '');
      setConstructionProjects(documentBriefingFiles(q.data).map((file) => ({ id: file.id, name: file.name })));
      setDebugProjects(documentDebugBriefingFiles(q.data).map((file) => ({ id: file.id, name: file.name })));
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
    enabled: !!q.data?.canComplete && !!q.data?.needsDebug,
    retry: false,
  });
  const fileUrl = (id: string, name: string) =>
    constructionProjectLists.data?.items.find(file => file.id === id || file.name === name)?.url;
  const briefingRetry = (source: typeof constructionProjectLists, label: string) => (
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(source.error)}</p>
      <Button type="button" size="sm" variant="outline" onClick={() => source.refetch()}>重试{label}</Button>
    </div>
  );
  const constructionProjectFetcher = useCallback(
    async (keyword: string) => {
      const items = constructionProjectLists.data?.items ?? [];
      const kw = keyword.trim().toLowerCase();
      return { items: kw ? items.filter(file => file.name.toLowerCase().includes(kw)) : items };
    },
    [constructionProjectLists.data],
  );
  const debugProjectFetcher = useCallback(
    async (keyword: string) => {
      const items = debugProjectLists.data?.items ?? [];
      const kw = keyword.trim().toLowerCase();
      return { items: kw ? items.filter(file => file.name.toLowerCase().includes(kw)) : items };
    },
    [debugProjectLists.data],
  );
  const documentBriefings = documentBriefingFiles(q.data);
  const documentDebugBriefings = documentDebugBriefingFiles(q.data);
  const debugFileUrl = (fileId: string, name: string) =>
    debugProjectLists.data?.items.find(file => file.id === fileId || file.name === name)?.url ||
    documentDebugBriefings.find(file => file.id === fileId || file.name === name)?.url;
  const details = useQuery({
    queryKey: ['provider-assignment-details', id, q.data?.revision],
    queryFn: async () => (await http.get<Details>(api + '/' + id + '/details')).data,
    enabled: detailsOpen && !!q.data,
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
  const providerFetcher = useCallback(
    async (keyword: string) => ({
      items: filterDirectoryOptions(await loadDirectoryOptions(api + '/' + id + '/providers'), keyword),
    }),
    [id, loadDirectoryOptions],
  );
  const constructionStaffFetcher = useCallback(
    async (keyword: string) => {
      if (!constructionProvider) return { items: [] };
      const items = await loadDirectoryOptions(api + '/' + id + '/provider-staff', {
        providerId: constructionProvider.id,
      });
      return { items: filterDirectoryOptions(items, keyword, true) };
    },
    [id, constructionProvider, loadDirectoryOptions],
  );
  const debugStaffFetcher = useCallback(
    async (keyword: string) => {
      if (!debugProvider) return { items: [] };
      const items = await loadDirectoryOptions(api + '/' + id + '/provider-staff', {
        providerId: debugProvider.id,
      });
      return { items: filterDirectoryOptions(items, keyword, true) };
    },
    [id, debugProvider, loadDirectoryOptions],
  );
  useEffect(() => {
    if (!q.data?.canComplete) return;
    void loadDirectoryOptions(api + '/' + id + '/providers').catch(() => undefined);
  }, [id, q.data?.canComplete, loadDirectoryOptions]);
  useEffect(() => {
    if (!q.data?.canComplete || !constructionProvider) return;
    void loadDirectoryOptions(api + '/' + id + '/provider-staff', {
      providerId: constructionProvider.id,
    }).catch(() => undefined);
  }, [id, q.data?.canComplete, constructionProvider, loadDirectoryOptions]);
  useEffect(() => {
    if (!q.data?.canComplete || !debugProvider) return;
    void loadDirectoryOptions(api + '/' + id + '/provider-staff', {
      providerId: debugProvider.id,
    }).catch(() => undefined);
  }, [id, q.data?.canComplete, debugProvider, loadDirectoryOptions]);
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
        debounce={120}
        className="w-full min-w-0"
        classNames={{ trigger: 'min-h-11 sm:min-h-9', popover: 'w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)]', listItem: 'min-h-11 whitespace-normal [overflow-wrap:anywhere]' }}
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
        debounce={120}
        className="w-full min-w-0"
        classNames={{ trigger: 'min-h-11 sm:min-h-9', popover: 'w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)]', listItem: 'min-h-11 whitespace-normal [overflow-wrap:anywhere]' }}
        fetchFn={fetchFn}
        fetchEmpty={!!provider}
        disabled={!provider}
        multiple={false}
        value={value}
        getItemValue={directoryValue}
        renderItem={renderDirectoryItem}
        renderTag={renderDirectoryTag}
        placeholder={provider ? '请选择或输入姓名搜索' : '请先选择服务商'}
        searchPlaceholder="输入姓名或手机号搜索"
        emptyText={provider ? '该服务商暂无匹配的启用人员' : '请先选择服务商'}
        onChange={(next) => {
          if (Array.isArray(next)) return;
          onChange(next);
        }}
      />
    </div>
  );
  return (
    <main className="mx-auto min-w-0 max-w-3xl space-y-5 p-3 [overflow-wrap:anywhere] sm:p-6">
      <Link className="text-primary" to="/delivery/tickets/delivery">返回交付工单</Link>
      <Card>
        <CardHeader className="p-4 sm:p-6"><CardTitle className="text-xl leading-snug sm:text-2xl">确认施工服务商</CardTitle></CardHeader>
        <CardContent className="space-y-5 p-4 pt-0 sm:p-6 sm:pt-0">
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
              {q.data.needConstruction === false ? (
                <p role="status">本工单无需施工，无需办理施工派单。</p>
              ) : q.data.job.state === 'complete' ? (
                <div className="space-y-2">
                  <p className="text-green-700">服务商已确认并回填工单</p>
                  <p>施工服务商：{selectedPerson(q.data.constructionStaffId)?.name || '—'}</p>
                  {q.data.needsDebug ? (
                    <p>调试办理人：{selectedPerson(q.data.debugStaffId)?.name || '项目负责人'}{q.data.debugExternal ? '（外派）' : '（项目负责人）'}</p>
                  ) : null}
                  {q.data.constructionChecklistUrl ? (
                    <p>施工清单：<UniversalLink className="text-primary underline" to={q.data.constructionChecklistUrl} target="_blank" rel="noreferrer">点击查看文档</UniversalLink></p>
                  ) : null}
                  {documentBriefings.length ? (
                    <div className="space-y-1">
                      <p>施工交底资料：</p>
                      <ul className="space-y-1">
                        {documentBriefings.map((file, index) => (
                          <li key={file.id || index}>{briefingFile(file.name, file.url)}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {q.data.debugExternal && q.data.needsDebug && (
                    <Button type="button" variant="destructive" disabled={cancelBusy} onClick={async () => {
                      setCancelBusy(true);
                      setError('');
                      try {
                        await http.post(api + '/' + id + '/cancel-external-debug');
                        await Promise.all([
                          cache.invalidateQueries({ queryKey: ['provider-assignment', id] }),
                          cache.invalidateQueries({ queryKey: ['tickets'] }),
                          cache.invalidateQueries({ queryKey: ['ticket', id] }),
                        ]);
                      } catch (reason) {
                        setError(getApiErrorMessage(reason));
                      } finally {
                        setCancelBusy(false);
                      }
                    }}>{cancelBusy ? '取消中…' : '取消外派调试'}</Button>
                  )}
                </div>
              ) : q.data.canComplete ? (
                <form
                  className="space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError('');
                    if (!constructionProvider || !construction || !checklist.trim() || constructionProjects.length === 0 ||
                      (debugStaff && (!debugProvider || debugProjects.length === 0))) {
                      setError('请填写施工服务商、施工人员、施工清单和施工交底资料；如填写外派调试人员，还需选择调试服务商和调试交底资料');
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
                        constructionChecklistUrl: checklist.trim(),
                        constructionProjectListIds: constructionProjects.map(file => file.id),
                        debugProviderId: debugProvider?.id ?? '',
                        debugStaffId: debugStaff?.id ?? '',
                        debugProjectListIds: debugProjects.map(file => file.id),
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
                  {q.data.needsDebug && <>
                    {providerField('调试服务商（可选）', debugProvider, next => {
                      setDebugProvider(next);
                      setDebugStaff(null);
                      setDebugProjects([]);
                    }, false)}
                    {debugProvider && staffField('调试服务商', debugProvider, debugStaff, setDebugStaff, debugStaffFetcher, true)}
                    {debugProvider && debugStaff && (
                      <div className="min-w-0 space-y-2">
                        <Label>调试交底资料 *</Label>
                        <BaseCombobox
                          triggerType="search"
                          className="w-full min-w-0"
                          classNames={{ trigger: 'min-h-11 sm:min-h-9', popover: 'w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)]', listItem: 'min-h-11 whitespace-normal [overflow-wrap:anywhere]' }}
                          fetchFn={debugProjectFetcher}
                          fetchEmpty
                          multiple
                          value={debugProjects}
                          getItemValue={directoryValue}
                          renderItem={renderDirectoryItem}
                          renderTag={renderDirectoryTag}
                          placeholder="请选择或输入名称搜索调试交底资料"
                          searchPlaceholder="输入资料名称搜索"
                          emptyText={debugProjectLists.isLoading ? '正在加载…' : '暂无匹配资料'}
                          onChange={(next) => {
                            if (Array.isArray(next)) setDebugProjects(next);
                            else if (next) setDebugProjects([next]);
                            else setDebugProjects([]);
                          }}
                        />
                        {debugProjectLists.isError ? briefingRetry(debugProjectLists, '调试交底资料') : null}
                        {debugProjects.length > 0 && (
                          <ul className="space-y-1 text-sm">
                            {debugProjects.map(file => {
                              const url = debugFileUrl(file.id, file.name);
                              return url ? <li key={file.id}>{briefingFile(file.name, url)}</li> : null;
                            })}
                          </ul>
                        )}
                        {!debugProjectLists.isLoading && !debugProjectLists.isError && debugProjectLists.data?.items.length === 0 && (
                          <p role="status" className="text-sm text-muted-foreground">暂无调试交底资料，请联系管理员维护来源。</p>
                        )}
                      </div>
                    )}
                    <p className="text-sm text-muted-foreground">不选择外派调试服务商时，调试任务由项目负责人办理。</p>
                  </>}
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
                        <UniversalLink className="text-primary underline" to={checklist.trim()} target="_blank" rel="noreferrer">查看文档</UniversalLink>
                      </p>
                    )}
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label>施工交底资料 *</Label>
                    <BaseCombobox
                      triggerType="search"
                      className="w-full min-w-0"
                      classNames={{ trigger: 'min-h-11 sm:min-h-9', popover: 'w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)]', listItem: 'min-h-11 whitespace-normal [overflow-wrap:anywhere]' }}
                      fetchFn={constructionProjectFetcher}
                      fetchEmpty
                      multiple
                      value={constructionProjects}
                      getItemValue={directoryValue}
                      renderItem={renderDirectoryItem}
                      renderTag={renderDirectoryTag}
                      placeholder="请选择或输入名称搜索施工交底资料"
                      searchPlaceholder="输入资料名称搜索"
                      emptyText={constructionProjectLists.isLoading ? '正在加载…' : '暂无匹配资料'}
                      onChange={(next) => {
                        if (Array.isArray(next)) setConstructionProjects(next);
                        else if (next) setConstructionProjects([next]);
                        else setConstructionProjects([]);
                      }}
                    />
                    {constructionProjectLists.isError ? briefingRetry(constructionProjectLists, '施工交底资料') : null}
                    {constructionProjects.length > 0 && (
                      <ul className="space-y-1 text-sm">
                        {constructionProjects.map(file => {
                          const url = fileUrl(file.id, file.name);
                          return url ? <li key={file.id}>{briefingFile(file.name, url)}</li> : null;
                        })}
                      </ul>
                    )}
                    {!constructionProjectLists.isLoading && !constructionProjectLists.isError && constructionProjectLists.data?.items.length === 0 && (
                      <p role="status" className="text-sm text-muted-foreground">暂无施工交底资料，请联系管理员维护来源。</p>
                    )}
                  </div>
                  {error && <p role="alert" className="text-destructive">{error}</p>}
                  <Button className="h-auto min-h-11 w-full whitespace-normal sm:min-h-9 sm:w-auto" type="submit" disabled={busy}>{busy ? '提交中…' : '提交并回填工单'}</Button>
                </form>
              ) : (
                <p>请由服务商确认群成员办理。</p>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[85dvh] min-w-0 overflow-y-auto p-4 [overflow-wrap:anywhere] sm:max-w-4xl sm:p-6">
          <DialogHeader><DialogTitle>工单信息</DialogTitle></DialogHeader>
          {details.isFetching ? <Skeleton className="h-64 w-full"/> : details.isError ? <div className="space-y-3"><p role="alert">{getApiErrorMessage(details.error)}</p><Button variant="outline" onClick={()=>void details.refetch()}>重试读取工单</Button></div> : details.data ? <ProviderAssignmentDetails data={details.data}/> : null}
        </DialogContent>
      </Dialog>
    </main>
  );
}
