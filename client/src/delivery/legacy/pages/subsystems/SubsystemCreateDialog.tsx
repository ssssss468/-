import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  createSubsystemSchema, updateSubsystemSchema, subsystemCountRules, subsystemDisplayName, SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM,
  type CreateSubsystemRequest, type SoftwareSystem, type SubsystemCreateOptions, type SubsystemCreateResult,
  type SubsystemMutationResult, type UpdateSubsystemRequest,
} from '@shared/subsystem-management';
import type { BusinessRecord } from '@shared/api.interface';
import { normalizeSubsystemRecordCounts } from '@shared/subsystem-display';
import { getApiErrorMessage } from '@/lib/api-error';
import { canReplaceGridCreationRequest } from '@shared/grid-creation-error';
import { Button } from '@/components/ui/button';
import { useService } from '@/pages/service-center/service-context';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ProjectSearchSelect from './ProjectSearchSelect';

const api = '/api/delivery-migrated/subsystem-management';
const RecordEditor = lazy(() => import('@/pages/service-center/RecordEditor'));
interface TaskContext { ticketId: string; revision: number; projectId: string }
interface InitialProject {
  id: string;
  name: string;
  address?: string;
}
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (result: SubsystemCreateResult) => void;
  onSaved?: (record?: BusinessRecord) => void;
  taskContext?: TaskContext;
  record?: BusinessRecord | null;
  initialProject?: InitialProject;
}
function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function initial(projectId = '', address = ''): CreateSubsystemRequest {
  return {
    requestId: crypto.randomUUID(), projectId, address, longitude: null, latitude: null,
    channelCount: null, parkingSpaceCount: null,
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
    address: String(record.values['服务地址'] || ''),
    longitude: numberOrNull(record.values['经度']),
    latitude: numberOrNull(record.values['纬度']),
    channelCount: numberOrNull(record.values['通道数']), parkingSpaceCount: numberOrNull(record.values['车位数']),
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
    const legacy = stored?.draft && typeof stored.draft === 'object'
      ? (() => { const { name: _legacyName, ...rest } = stored.draft as Record<string, unknown>; return rest; })()
      : stored?.draft;
    const parsed = createSubsystemSchema.safeParse(legacy);
    return stored?.version === 2 && parsed.success && parsed.data.projectId === context.projectId ? parsed.data : null;
  } catch { return null; }
}
export default function SubsystemCreateDialog({
  open, onOpenChange, onCreated, onSaved, taskContext, record, initialProject,
}: Props) {
  const editing = Boolean(record);
  const cache = useQueryClient();
  const { metadata } = useService();
  const projectDef = metadata?.entities.find(entity => entity.key === 'projects');
  const canCreateProject = Boolean(projectDef && !projectDef.readOnly);
  const [creatingProject, setCreatingProject] = useState(false);
  const [restored] = useState(() => editing ? null : restoredTask(taskContext));
  const [draft, setDraft] = useState<CreateSubsystemRequest>(() =>
    record ? editInitial(record)
      : restored || initial(taskContext?.projectId || initialProject?.id, initialProject?.address));
  const [projectName, setProjectName] = useState(() =>
    record ? (record.labels['所属项目']?.[0] || '') : initialProject?.name || '');
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [keywordInput]);
  const [validation, setValidation] = useState('');
  const [attempted, setAttempted] = useState(Boolean(restored));
  const [created, setCreated] = useState<SubsystemCreateResult | null>(null);
  const autoFilled = useRef('');
  const addressTouched = useRef(Boolean(restored));
  const syncedTicketProject = useRef('');
  const options = useInfiniteQuery({
    queryKey: ['subsystem-create-options', taskContext?.ticketId, taskContext?.projectId, taskContext?.revision, keyword],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await http.get<SubsystemCreateOptions>(taskContext
      ? `/api/delivery-migrated/project-association/${taskContext.ticketId}/create-options` : api + '/options', {
      params: taskContext
        ? { kind: 'subsystem', ...(taskContext.projectId ? { projectId: taskContext.projectId } : {}) }
        : { cursor: pageParam, search: keyword || undefined },
    })).data,
    getNextPageParam: page => page.hasMore ? page.nextCursor : undefined,
    enabled: open, retry: false,
    staleTime: taskContext ? 0 : 60_000,
    refetchOnWindowFocus: !!taskContext,
    refetchInterval: taskContext && open ? 15000 : false,
  });
  const projects = options.data?.pages.flatMap(page => page.projects) ?? [];
  const ticketProject = taskContext ? projects[0] : undefined;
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
  useEffect(() => {
    if (!open || !ticketProject) return;
    const signature = [ticketProject.id, ticketProject.address ?? '',
      ticketProject.longitude ?? '', ticketProject.latitude ?? ''].join('|');
    if (syncedTicketProject.current === signature) return;
    syncedTicketProject.current = signature;
    setProjectName(ticketProject.name || '');
    setDraft(previous => {
      const changedProject = previous.projectId !== ticketProject.id;
      if (!changedProject && addressTouched.current) return previous;
      return {
        ...previous,
        projectId: ticketProject.id,
        address: ticketProject.address || '',
        longitude: ticketProject.longitude ?? null,
        latitude: ticketProject.latitude ?? null,
      };
    });
  }, [open, ticketProject]);
  const create = useMutation({
    mutationFn: async (body: CreateSubsystemRequest) => {
      const url = taskContext ? `/api/delivery-migrated/project-association/${taskContext.ticketId}/create-subsystem` : api;
      const payload = taskContext ? { ...body, revision: taskContext.revision } : body;
      return (await http.post<SubsystemCreateResult>(url, payload)).data;
    },
    retry: false,
    onSuccess: async result => {
      const normalized = { ...result, record: normalizeSubsystemRecordCounts(result.record) };
      setCreated(normalized);
      if (taskContext) {
        try { sessionStorage.removeItem(taskStorageKey(taskContext)); } catch { /* storage unavailable */ }
      }
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
        cache.invalidateQueries({ queryKey: ['project-resources'] }),
        cache.invalidateQueries({ queryKey: ['subsystem-association'] }),
      ]);
      onCreated?.(normalized);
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
    mutationFn: async (body: UpdateSubsystemRequest) => {
      if (!record) throw new Error('缺少子系统档案');
      return (await http.put<SubsystemMutationResult>(`/api/delivery-migrated/subsystem-management/${record.id}`, body)).data;
    },
    retry: false,
    onSuccess: async (result: SubsystemMutationResult) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
        cache.invalidateQueries({ queryKey: ['project-resources'] }),
        cache.invalidateQueries({ queryKey: ['subsystem-association'] }),
      ]);
      onSaved?.(result?.record ? normalizeSubsystemRecordCounts(result.record) : undefined);
      onOpenChange(false);
    },
  });
  const editDraft = (updater: (previous: CreateSubsystemRequest) => CreateSubsystemRequest): void => {
    const replacingAttempt = !editing && attempted && !create.isPending;
    if (replacingAttempt) {
      setAttempted(false);
      create.reset();
      if (taskContext) {
        try { sessionStorage.removeItem(taskStorageKey(taskContext)); } catch { /* storage unavailable */ }
      }
    }
    setDraft(previous => {
      const next = updater(previous);
      return replacingAttempt ? { ...next, requestId: crypto.randomUUID() } : next;
    });
  };
  const locked = editing ? update.isPending : create.isPending;
  const reset = () => {
    setDraft(initial(taskContext?.projectId || initialProject?.id, initialProject?.address));
    setProjectName(initialProject?.name || ''); setValidation('');
    setAttempted(false); setCreated(null); create.reset(); update.reset(); autoFilled.current = '';
    addressTouched.current = false; syncedTicketProject.current = '';
  };
  const submit = () => {
    if (!draft.address.trim()) {
      setValidation('请填写服务地址');
      return;
    }
    if (editing) {
      const parsed = updateSubsystemSchema.safeParse({
        projectId: draft.projectId, address: draft.address,
        longitude: draft.longitude, latitude: draft.latitude,
        channelCount: draft.channelCount, parkingSpaceCount: draft.parkingSpaceCount,
        softwareSystem: draft.softwareSystem, softwareType: draft.softwareType,
      });
      if (!parsed.success) {
        setValidation(parsed.error.issues.map(issue => issue.message).join('；'));
        return;
      }
      setValidation('');
      const { name: _generatedName, ...payload } = parsed.data;
      update.mutate(payload);
      return;
    }
    const parsed = createSubsystemSchema.safeParse(draft);
    if (!parsed.success) {
      setValidation(parsed.error.issues.map(issue => issue.message).join('；'));
      return;
    }
    setValidation('');
    const { name: _generatedName, ...payload } = parsed.data;
    if (taskContext) {
      try { sessionStorage.setItem(taskStorageKey(taskContext), JSON.stringify({ version: 2, draft: payload })); }
      catch {
        setValidation('浏览器无法保留创建请求，请恢复存储后重试。本次尚未发送创建请求。');
        return;
      }
    }
    setAttempted(true);
    create.mutate(payload);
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
    editDraft(previous => ({
      ...previous, projectId,
      address: project?.address || '',
      longitude: project?.longitude ?? null,
      latitude: project?.latitude ?? null,
    }));
  };
  const projectCreated = (project?: BusinessRecord) => {
    setCreatingProject(false);
    if (!project) return;
    autoFilled.current = project.id;
    setProjectName(project.name);
    editDraft(previous => ({
      ...previous,
      projectId: project.id,
      address: String(project.values['详细地址'] ?? ''),
      longitude: numberOrNull(project.values['签到经度']),
      latitude: numberOrNull(project.values['签到纬度']),
    }));
    void cache.invalidateQueries({ queryKey: ['subsystem-create-options'] });
    void cache.invalidateQueries({ queryKey: ['records'] });
  };
  const failure = editing ? update.error : create.error;
  const pending = editing ? update.isPending : create.isPending;
  const countRules = subsystemCountRules(draft.softwareSystem);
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
            <p>{created.record.name || subsystemDisplayName(draft.softwareSystem, draft.softwareType)}</p>
            {countRules.parkingSpaceCount && <p>车位数：{draft.parkingSpaceCount ?? '—'}</p>}
            {countRules.channelCount && <p>通道数：{draft.channelCount ?? '—'}</p>}
            <p className="text-sm text-muted-foreground">已同步到后台子系统管理，软件授权可另行申请。</p>
          </div>
        ) : (
          <form id="subsystem-create-form" className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); submit(); }}>
            {editing && record ? <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md bg-muted/60 px-3 py-2 sm:col-span-2">
              <Label>子系统编号</Label>
              <p className="text-sm text-muted-foreground">{String(record.values['子系统编号'] ?? '') || '—'}</p>
            </div> : null}
            {taskContext ? <div className="min-w-0 space-y-2 [overflow-wrap:anywhere] sm:col-span-2">
              <Label>关联项目 *</Label>
              <p>{selectedProjectName || (options.isError ? '关联项目读取失败' : options.isLoading ? '正在读取本单正式项目…' : '未读取到本单关联项目')}</p>
              <p className="text-sm text-muted-foreground">创建后自动选中正式档案，提交时保存本单子系统关联。</p>
              {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
            </div> : <div className="min-w-0 space-y-2 sm:col-span-2">
              <Label htmlFor="subsystem-project">关联项目 *</Label>
              <ProjectSearchSelect
                value={draft.projectId}
                options={projects}
                currentLabel={projectName || selectedProject?.name || ''}
                disabled={locked}
                loading={options.isLoading}
                hasMore={Boolean(options.hasNextPage)}
                onKeywordChange={setKeywordInput}
                onSelect={(projectId) => { selectProject(projectId); }}
                onLoadMore={() => void options.fetchNextPage()}
                onCreate={!editing && canCreateProject ? () => setCreatingProject(true) : undefined}
                createLabel="新增项目"
              />
              {options.isLoading && <p className="text-sm">正在读取项目…</p>}
              {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
              {!options.isLoading && !options.isError && !projects.length && <p className="text-sm">没有可选的正式项目。</p>}
            </div>}
            <div className="min-w-0 space-y-2 sm:col-span-2">
              <Label htmlFor="subsystem-address">服务地址 *</Label>
              <Input id="subsystem-address" className="h-11" maxLength={500} value={draft.address} disabled={locked}
                onChange={event => {
                  addressTouched.current = true;
                  const value = event.target.value;
                  editDraft(previous => ({ ...previous, address: value }));
                }} placeholder="选择关联项目后自动带出，可修改" />
              <p className="text-sm text-muted-foreground">经纬度：经度 {draft.longitude ?? '—'} · 纬度 {draft.latitude ?? '—'}</p>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-software-system">软件系统 *</Label>
              <Select value={draft.softwareSystem} disabled={locked} onValueChange={value => editDraft(previous => ({ ...previous, channelCount: null, parkingSpaceCount: null, softwareSystem: value as SoftwareSystem, softwareType: '' }))}>
                <SelectTrigger id="subsystem-software-system" className="min-h-11 w-full" aria-label="软件系统"><SelectValue /></SelectTrigger>
                <SelectContent>{SOFTWARE_SYSTEM_OPTIONS.map(system => <SelectItem key={system} value={system}>{system}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="subsystem-software-type">软件类型 *</Label>
              <Select value={draft.softwareType} disabled={locked} onValueChange={softwareType => editDraft(previous => ({ ...previous, softwareType }))}>
                <SelectTrigger id="subsystem-software-type" className="min-h-11 w-full" aria-label="软件类型"><SelectValue placeholder="请选择软件类型" /></SelectTrigger>
                <SelectContent>{SOFTWARE_TYPES_BY_SYSTEM[draft.softwareSystem].map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2 sm:col-span-2">
              <Label>子系统名称</Label>
              <p className="min-h-11 rounded-md border bg-muted/40 px-3 py-2 text-sm [overflow-wrap:anywhere]">
                {draft.softwareType ? subsystemDisplayName(draft.softwareSystem, draft.softwareType) : '选择软件系统与软件类型后自动生成'}
              </p>
              <p className="text-sm text-muted-foreground">自动取「软件系统」拼接「软件类型」，无需填写。</p>
            </div>
            {countRules.channelCount && <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-channels">通道数 *</Label>
              <Input id="subsystem-channels" type="number" inputMode="numeric" min={1} step={1} disabled={locked} value={draft.channelCount ?? ''} placeholder="请输入正整数" onChange={event => editDraft(previous => ({ ...previous, channelCount: numberOrNull(event.target.value) }))} />
            </div>}
            {countRules.parkingSpaceCount && <div className="min-w-0 space-y-2">
              <Label htmlFor="subsystem-parking-spaces">车位数 *</Label>
              <Input id="subsystem-parking-spaces" type="number" inputMode="numeric" min={1} step={1} disabled={locked} value={draft.parkingSpaceCount ?? ''} placeholder="请输入正整数" onChange={event => editDraft(previous => ({ ...previous, parkingSpaceCount: numberOrNull(event.target.value) }))} />
            </div>}
            {!editing && <p className="text-sm leading-6 text-muted-foreground sm:col-span-2">新档案为待核实。业务系统ParkCode和业务系统名称在软件授权审批通过后自动回填。</p>}
            {validation && <p role="alert" className="text-sm text-destructive sm:col-span-2">{validation}</p>}
            {failure && <div role="alert" className="space-y-1 text-sm text-destructive sm:col-span-2">
              <p>{getApiErrorMessage(failure)}</p>
              {!editing && <p>{attempted
                ? '已保留本次内容。可直接修改资料后重新创建；不修改直接重试会核对原创建结果，避免重复档案。'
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
      {creatingProject && canCreateProject && <Suspense fallback={null}><RecordEditor entity="projects"
        onClose={() => setCreatingProject(false)} onSaved={projectCreated} /></Suspense>}
    </Dialog>
  );
}
