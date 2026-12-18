import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  createSubsystemSchema, updateSubsystemSchema, SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM,
  type CreateSubsystemRequest, type SoftwareSystem, type SubsystemCreateOptions, type SubsystemCreateResult,
  type ValidUpdateSubsystemRequest,
} from '@shared/subsystem-management';
import type { BusinessRecord } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { canReplaceGridCreationRequest } from '@shared/grid-creation-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const api = '/api/delivery-migrated/subsystem-management';
interface TaskContext { ticketId: string; revision: number; projectId: string }
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (result: SubsystemCreateResult) => void;
  onSaved?: () => void;
  taskContext?: TaskContext;
  record?: BusinessRecord | null;
}
function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function initial(projectId = ''): CreateSubsystemRequest {
  return {
    requestId: crypto.randomUUID(), projectId, name: '', address: '', longitude: null, latitude: null,
    softwareSystem: '停车收费系统', softwareType: '', solution: '', note: '',
  };
}
function editInitial(record: BusinessRecord): CreateSubsystemRequest {
  const projectIds = record.values['所属项目'];
  const projectId = Array.isArray(projectIds) ? String(projectIds[0] ?? '') : '';
  const rawSystem = String(record.values['软件系统'] ?? '');
  const softwareSystem = (SOFTWARE_SYSTEM_OPTIONS as readonly string[]).includes(rawSystem)
    ? rawSystem as SoftwareSystem : '停车收费系统';
  return {
    requestId: crypto.randomUUID(), projectId,
    name: String(record.values['子系统名称'] || record.name || ''),
    address: String(record.values['服务地址'] || ''),
    longitude: numberOrNull(record.values['经度']),
    latitude: numberOrNull(record.values['纬度']),
    softwareSystem, softwareType: String(record.values['软件类型'] || ''),
    solution: '', note: '',
  };
}
function taskStorageKey(context: TaskContext) {
  return `ais-grid-creation:${context.ticketId}:subsystem:${context.projectId}`;
}
function restoredTask(context?: TaskContext): CreateSubsystemRequest | null {
  if (!context) return null;
  try {
    const stored = JSON.parse(sessionStorage.getItem(taskStorageKey(context)) || 'null') as { version?: number; draft?: unknown } | null;
    const parsed = createSubsystemSchema.safeParse(stored?.draft);
    return stored?.version === 2 && parsed.success && parsed.data.projectId === context.projectId ? parsed.data : null;
  } catch { return null; }
}
export default function SubsystemCreateDialog({
  open, onOpenChange, onCreated, onSaved, taskContext, record,
}: Props) {
  const editing = Boolean(record);
  const cache = useQueryClient();
  const [restored] = useState(() => editing ? null : restoredTask(taskContext));
  const [draft, setDraft] = useState<CreateSubsystemRequest>(() =>
    record ? editInitial(record) : restored || initial(taskContext?.projectId));
  const [search, setSearch] = useState('');
  const [projectName, setProjectName] = useState(() =>
    record ? (record.labels['所属项目']?.[0] || '') : '');
  const [validation, setValidation] = useState('');
  const [attempted, setAttempted] = useState(Boolean(restored));
  const [created, setCreated] = useState<SubsystemCreateResult | null>(null);
  const autoFilled = useRef('');
  const options = useInfiniteQuery({
    queryKey: ['subsystem-create-options', taskContext?.ticketId, taskContext?.projectId, search],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await http.get<SubsystemCreateOptions>(taskContext
      ? `/api/delivery-migrated/project-association/${taskContext.ticketId}/create-options` : api + '/options', {
      params: taskContext ? { kind: 'subsystem' } : { search: search.trim() || undefined, cursor: pageParam },
    })).data,
    getNextPageParam: page => page.hasMore ? page.nextCursor : undefined,
    enabled: open, retry: false,
  });
  const projects = options.data?.pages.flatMap(page => page.projects) ?? [];
  const selectedProject = projects.find(project => project.id === draft.projectId);
  const selectedProjectName = projectName || selectedProject?.name || '';
  useEffect(() => {
    if (!open || !selectedProject || autoFilled.current === selectedProject.id) return;
    autoFilled.current = selectedProject.id;
    setDraft(previous => ({
      ...previous,
      address: previous.address || selectedProject.address || '',
      longitude: previous.longitude ?? selectedProject.longitude ?? null,
      latitude: previous.latitude ?? selectedProject.latitude ?? null,
    }));
  }, [open, selectedProject]);
  const create = useMutation({
    mutationFn: async (body: CreateSubsystemRequest) => {
      const url = taskContext ? `/api/delivery-migrated/project-association/${taskContext.ticketId}/create-subsystem` : api;
      const payload = taskContext ? { ...body, revision: taskContext.revision } : body;
      return (await http.post<SubsystemCreateResult>(url, payload)).data;
    },
    retry: false,
    onSuccess: async result => {
      setCreated(result);
      if (taskContext) {
        try { sessionStorage.removeItem(taskStorageKey(taskContext)); } catch { /* storage unavailable */ }
      }
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
        cache.invalidateQueries({ queryKey: ['project-resources'] }),
        cache.invalidateQueries({ queryKey: ['subsystem-association'] }),
      ]);
      onCreated?.(result);
    },
    onError: error => {
      const status = (error as { response?: { status?: number } }).response?.status;
      // These statuses are rejected before any create. Unknown/5xx outcomes keep the
      // original immutable request so a retry can recover the actual created row.
      if (taskContext ? canReplaceGridCreationRequest(error) : status === 400 || status === 401 || status === 403) {
        if (taskContext) {
          try { sessionStorage.removeItem(taskStorageKey(taskContext)); } catch { /* storage unavailable */ }
        }
        setAttempted(false);
        setDraft(previous => ({ ...previous, requestId: crypto.randomUUID() }));
      }
    },
  });
  const update = useMutation({
    mutationFn: async (body: ValidUpdateSubsystemRequest) => {
      if (!record) throw new Error('缺少子系统档案');
      return (await http.put(`/api/delivery-migrated/subsystem-management/${record.id}`, body)).data;
    },
    retry: false,
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
        cache.invalidateQueries({ queryKey: ['project-resources'] }),
        cache.invalidateQueries({ queryKey: ['subsystem-association'] }),
      ]);
      onSaved?.();
      onOpenChange(false);
    },
  });
  const locked = editing ? update.isPending : (attempted || create.isPending);
  const reset = () => {
    setDraft(initial(taskContext?.projectId)); setSearch(''); setProjectName(''); setValidation('');
    setAttempted(false); setCreated(null); create.reset(); update.reset(); autoFilled.current = '';
  };
  const submit = () => {
    if (editing) {
      const parsed = updateSubsystemSchema.safeParse({
        projectId: draft.projectId, name: draft.name, address: draft.address,
        longitude: draft.longitude, latitude: draft.latitude,
        softwareSystem: draft.softwareSystem, softwareType: draft.softwareType,
      });
      if (!parsed.success) {
        setValidation(parsed.error.issues.map(issue => issue.message).join('；'));
        return;
      }
      setValidation('');
      update.mutate(parsed.data);
      return;
    }
    const parsed = createSubsystemSchema.safeParse(draft);
    if (!parsed.success) {
      setValidation(parsed.error.issues.map(issue => issue.message).join('；'));
      return;
    }
    setValidation('');
    if (taskContext) {
      try { sessionStorage.setItem(taskStorageKey(taskContext), JSON.stringify({ version: 2, draft: parsed.data })); }
      catch {
        setValidation('浏览器无法保留创建请求，请恢复存储后重试。本次尚未发送创建请求。');
        return;
      }
    }
    setAttempted(true);
    create.mutate(parsed.data);
  };
  const changeOpen = (value: boolean) => {
    if (create.isPending || update.isPending) return;
    if (!value && !editing && (created || !attempted)) reset();
    onOpenChange(value);
  };
  const selectProject = (projectId: string) => {
    const project = projects.find(item => item.id === projectId);
    autoFilled.current = projectId;
    setProjectName(project?.name || '');
    setDraft(previous => ({
      ...previous, projectId,
      address: project?.address || '',
      longitude: project?.longitude ?? null,
      latitude: project?.latitude ?? null,
    }));
  };
  const failure = editing ? update.error : create.error;
  const pending = editing ? update.isPending : create.isPending;
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[720px]">
        <DialogHeader className="shrink-0 border-b px-5 py-5 text-left sm:px-6">
          <DialogTitle className="text-xl leading-7">{editing ? '编辑子系统' : '创建子系统'}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6" data-subsystem-create-body>
        {created ? (
          <div className="space-y-3 [overflow-wrap:anywhere]" role="status">
            <p>子系统已创建</p>
            <p className="font-semibold">子系统编号：{created.number}</p>
            <p>关联项目：{selectedProjectName}</p>
            <p>{draft.softwareSystem} · {draft.softwareType}</p>
            <p className="text-sm text-muted-foreground">已新增正式档案，软件授权可另行申请。</p>
          </div>
        ) : (
          <form id="subsystem-create-form" className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); submit(); }}>
            {editing && record ? <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md bg-muted/60 px-3 py-2 sm:col-span-2">
              <Label>子系统编号</Label>
              <p className="text-sm text-muted-foreground">{String(record.values['子系统编号'] ?? '') || '—'}</p>
            </div> : null}
            <div className="min-w-0 space-y-2 sm:col-span-2">
              <Label htmlFor="subsystem-name">子系统名称 *</Label>
              <Input id="subsystem-name" className="h-11" maxLength={100} value={draft.name} disabled={locked}
                onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="请输入子系统名称" />
            </div>
            {taskContext ? <div className="min-w-0 space-y-2 [overflow-wrap:anywhere] sm:col-span-2">
              <Label>关联项目 *</Label>
              <p>{selectedProjectName || '正在读取本单正式项目…'}</p>
              <p className="text-sm text-muted-foreground">创建后选中正式档案，仍需明确保存本单子系统关联。</p>
              {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
            </div> : <div className="grid min-w-0 grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="subsystem-project-search">搜索关联项目</Label>
                <Input className="h-11" id="subsystem-project-search" value={search} disabled={locked} onChange={event => setSearch(event.target.value)} placeholder="输入项目名称" />
              </div>
              <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-project">关联项目 *</Label>
              <Select value={draft.projectId} disabled={locked} onValueChange={selectProject}>
                <SelectTrigger id="subsystem-project" className="h-auto min-h-11 w-full min-w-0 whitespace-normal text-left [&_[data-slot=select-value]]:line-clamp-none [&_[data-slot=select-value]]:break-words" aria-label="关联项目"><SelectValue placeholder="请选择关联项目" /></SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)]">
                  {draft.projectId && !projects.some(project => project.id === draft.projectId) && <SelectItem value={draft.projectId}>{projectName || '当前关联项目'}</SelectItem>}
                  {projects.map(project => <SelectItem className="min-h-11 whitespace-normal [overflow-wrap:anywhere]" key={project.id} value={project.id}>{project.name}{project.number ? ' · ' + project.number : ''}</SelectItem>)}
                </SelectContent>
              </Select>
              </div>
              <div className="min-w-0 space-y-2 sm:col-span-2">
              {options.isLoading && <p className="text-sm">正在读取项目…</p>}
              {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
              {options.hasNextPage && <Button className="min-h-11" type="button" variant="outline" size="sm" disabled={locked || options.isFetchingNextPage} onClick={() => void options.fetchNextPage()}>加载更多项目</Button>}
              {!options.isLoading && !options.isError && !projects.length && <p className="text-sm">没有匹配的正式项目，请调整搜索。</p>}
              </div>
            </div>}
            <div className="min-w-0 space-y-2 sm:col-span-2">
              <Label htmlFor="subsystem-address">服务地址</Label>
              <Input id="subsystem-address" className="h-11" maxLength={500} value={draft.address} disabled={locked}
                onChange={event => setDraft({ ...draft, address: event.target.value })} placeholder="选择关联项目后自动带出，可修改" />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-longitude">经度</Label>
              <Input id="subsystem-longitude" className="h-11" type="number" step="0.000001" min={-180} max={180}
                value={draft.longitude === null ? '' : String(draft.longitude)} disabled={locked}
                onChange={event => setDraft({ ...draft, longitude: numberOrNull(event.target.value) })} placeholder="选择关联项目后自动带出" />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-latitude">纬度</Label>
              <Input id="subsystem-latitude" className="h-11" type="number" step="0.000001" min={-90} max={90}
                value={draft.latitude === null ? '' : String(draft.latitude)} disabled={locked}
                onChange={event => setDraft({ ...draft, latitude: numberOrNull(event.target.value) })} placeholder="选择关联项目后自动带出" />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-software-system">软件系统 *</Label>
              <Select value={draft.softwareSystem} disabled={locked} onValueChange={value => setDraft({ ...draft, softwareSystem: value as SoftwareSystem, softwareType: '' })}>
                <SelectTrigger id="subsystem-software-system" className="min-h-11 w-full" aria-label="软件系统"><SelectValue /></SelectTrigger>
                <SelectContent>{SOFTWARE_SYSTEM_OPTIONS.map(system => <SelectItem key={system} value={system}>{system}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-software-type">软件类型 *</Label>
              <Select value={draft.softwareType} disabled={locked} onValueChange={softwareType => setDraft({ ...draft, softwareType })}>
                <SelectTrigger id="subsystem-software-type" className="min-h-11 w-full" aria-label="软件类型"><SelectValue placeholder="请选择软件类型" /></SelectTrigger>
                <SelectContent>{SOFTWARE_TYPES_BY_SYSTEM[draft.softwareSystem].map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {!editing && <p className="text-sm leading-6 text-muted-foreground sm:col-span-2">新档案为待核实。业务系统ParkCode和业务系统名称在软件授权审批通过后自动回填。</p>}
            {validation && <p role="alert" className="text-sm text-destructive sm:col-span-2">{validation}</p>}
            {failure && <div role="alert" className="space-y-1 text-sm text-destructive sm:col-span-2">
              <p>{getApiErrorMessage(failure)}</p>
              {!editing && <p>{attempted
                ? '已保留本次内容。请重试核对创建结果，避免另建重复档案。'
                : '本次未创建，可修改资料后重新提交。'}</p>}
            </div>}
          </form>
        )}
        </div>
        <DialogFooter className="shrink-0 border-t bg-muted/20 px-5 py-4 sm:px-6 [&_button]:min-h-11">
          {created ? <>
            <Button variant="outline" onClick={reset}>继续创建</Button>
            <Button onClick={() => { reset(); onOpenChange(false); }}>完成</Button>
          </> : <>
            <Button variant="outline" disabled={pending} onClick={() => changeOpen(false)}>{!editing && attempted ? '关闭并保留本次请求' : '取消'}</Button>
            <Button type="submit" form="subsystem-create-form" disabled={pending || options.isLoading || options.isError}>
              {pending ? (editing ? '正在保存…' : '正在创建…') : editing ? '保存修改' : attempted ? '重试并核对创建结果' : '创建子系统'}
            </Button>
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
