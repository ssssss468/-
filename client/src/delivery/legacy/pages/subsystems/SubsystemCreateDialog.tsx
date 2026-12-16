import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  createSubsystemSchema, SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM, SOLUTION_OPTIONS,
  type CreateSubsystemRequest, type SoftwareSystem, type SubsystemCreateOptions, type SubsystemCreateResult,
} from '@shared/subsystem-management';
import { getApiErrorMessage } from '@/lib/api-error';
import { canReplaceGridCreationRequest } from '@shared/grid-creation-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const api = '/api/delivery-migrated/subsystem-management';
interface TaskContext { ticketId: string; revision: number; projectId: string }
function initial(projectId = ''): CreateSubsystemRequest {
  return { requestId: crypto.randomUUID(), projectId, softwareSystem: '停车收费系统', softwareType: '', solution: '', note: '' };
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
  open, onOpenChange, onCreated, taskContext,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (result: SubsystemCreateResult) => void;
  taskContext?: TaskContext;
}) {
  const cache = useQueryClient();
  const [restored] = useState(() => restoredTask(taskContext));
  const [draft, setDraft] = useState<CreateSubsystemRequest>(() => restored || initial(taskContext?.projectId));
  const [search, setSearch] = useState('');
  const [projectName, setProjectName] = useState('');
  const [validation, setValidation] = useState('');
  const [attempted, setAttempted] = useState(Boolean(restored));
  const [created, setCreated] = useState<SubsystemCreateResult | null>(null);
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
  const selectedProjectName = projectName || projects.find(project => project.id === draft.projectId)?.name || '';
  const create = useMutation({
    mutationFn: async () => {
      const url = taskContext ? `/api/delivery-migrated/project-association/${taskContext.ticketId}/create-subsystem` : api;
      const body = taskContext ? { ...draft, revision: taskContext.revision } : draft;
      return (await http.post<SubsystemCreateResult>(url, body)).data;
    },
    onSuccess: async result => {
      setCreated(result);
      if (taskContext) {
        try { sessionStorage.removeItem(taskStorageKey(taskContext)); } catch {}
      }
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
        cache.invalidateQueries({ queryKey: ['project-resources'] }),
        cache.invalidateQueries({ queryKey: ['subsystem-association'] }),
      ]);
      onCreated(result);
    },
    onError: error => {
      const status = (error as { response?: { status?: number } }).response?.status;
      // These statuses are rejected before any create. Unknown/5xx outcomes keep the
      // original immutable request so a retry can recover the actual created row.
      if (taskContext ? canReplaceGridCreationRequest(error) : status === 400 || status === 401 || status === 403) {
        if (taskContext) {
          try { sessionStorage.removeItem(taskStorageKey(taskContext)); } catch {}
        }
        setAttempted(false);
        setDraft(previous => ({ ...previous, requestId: crypto.randomUUID() }));
      }
    },
  });
  const locked = attempted || create.isPending;
  const submit = () => {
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
    create.mutate();
  };
  const reset = () => {
    setDraft(initial(taskContext?.projectId)); setSearch(''); setProjectName(''); setValidation('');
    setAttempted(false); setCreated(null); create.reset();
  };
  const changeOpen = (value: boolean) => {
    if (create.isPending) return;
    if (!value && (created || !attempted)) reset();
    onOpenChange(value);
  };
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>创建子系统</DialogTitle></DialogHeader>
        {created ? (
          <div className="space-y-3" role="status">
            <p>子系统已创建</p>
            <p className="font-semibold">子系统编号：{created.number}</p>
            <p>所属项目：{selectedProjectName}</p>
            <p>{draft.softwareSystem} · {draft.softwareType}</p>
            <p className="text-sm text-muted-foreground">已新增正式档案，软件授权可另行申请。</p>
          </div>
        ) : (
          <form id="subsystem-create-form" className="space-y-4" onSubmit={event => { event.preventDefault(); submit(); }}>
            {taskContext ? <div className="space-y-2">
              <Label>所属项目</Label>
              <p>{selectedProjectName || '正在读取本单正式项目…'}</p>
              <p className="text-sm text-muted-foreground">创建后选中正式档案，仍需明确保存本单子系统关联。</p>
              {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
            </div> : <div className="space-y-2">
              <Label htmlFor="subsystem-project-search">搜索所属项目</Label>
              <Input id="subsystem-project-search" value={search} disabled={locked} onChange={event => setSearch(event.target.value)} placeholder="输入项目名称" />
              <Label>所属项目 *</Label>
              <Select value={draft.projectId} disabled={locked} onValueChange={projectId => {
                setDraft({ ...draft, projectId });
                setProjectName(projects.find(project => project.id === projectId)?.name ?? '');
              }}>
                <SelectTrigger aria-label="所属项目"><SelectValue placeholder="请选择所属项目" /></SelectTrigger>
                <SelectContent>
                  {draft.projectId && !projects.some(project => project.id === draft.projectId) && <SelectItem value={draft.projectId}>{projectName}</SelectItem>}
                  {projects.map(project => <SelectItem key={project.id} value={project.id}>{project.name}{project.number ? ' · ' + project.number : ''}</SelectItem>)}
                </SelectContent>
              </Select>
              {options.isLoading && <p className="text-sm">正在读取项目…</p>}
              {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
              {options.hasNextPage && <Button type="button" variant="outline" size="sm" disabled={locked || options.isFetchingNextPage} onClick={() => void options.fetchNextPage()}>加载更多项目</Button>}
              {!options.isLoading && !options.isError && !projects.length && <p className="text-sm">没有匹配的正式项目，请调整搜索。</p>}
            </div>}
            <div className="space-y-2">
              <Label>子系统编号</Label>
              <p className="text-sm text-muted-foreground">创建成功后自动生成，格式如 SYS-202612-000001</p>
            </div>
            <div className="space-y-2">
              <Label>软件系统 *</Label>
              <Select value={draft.softwareSystem} disabled={locked} onValueChange={value => setDraft({ ...draft, softwareSystem: value as SoftwareSystem, softwareType: '' })}>
                <SelectTrigger aria-label="软件系统"><SelectValue /></SelectTrigger>
                <SelectContent>{SOFTWARE_SYSTEM_OPTIONS.map(system => <SelectItem key={system} value={system}>{system}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>软件类型 *</Label>
              <Select value={draft.softwareType} disabled={locked} onValueChange={softwareType => setDraft({ ...draft, softwareType })}>
                <SelectTrigger aria-label="软件类型"><SelectValue placeholder="请选择软件类型" /></SelectTrigger>
                <SelectContent>{SOFTWARE_TYPES_BY_SYSTEM[draft.softwareSystem].map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>解决方案</Label>
              <Select value={draft.solution || 'none'} disabled={locked} onValueChange={solution => setDraft({ ...draft, solution: solution === 'none' ? '' : solution as CreateSubsystemRequest['solution'] })}>
                <SelectTrigger aria-label="解决方案"><SelectValue placeholder="请选择解决方案" /></SelectTrigger>
                <SelectContent><SelectItem value="none">不填写</SelectItem>{SOLUTION_OPTIONS.map(solution => <SelectItem key={solution} value={solution}>{solution}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="subsystem-note">备注</Label>
              <Textarea id="subsystem-note" maxLength={2000} value={draft.note} disabled={locked} onChange={event => setDraft({ ...draft, note: event.target.value })} />
            </div>
            <p className="text-sm text-muted-foreground">新档案为待核实。ParkCode和授权有效期在后续授权流程维护。</p>
            {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
            {create.isError && <div role="alert" className="space-y-1 text-sm text-destructive">
              <p>{getApiErrorMessage(create.error)}</p>
              <p>{attempted
                ? '已保留本次内容。请重试核对创建结果，避免另建重复档案。'
                : '本次未创建，可修改资料后重新提交。'}</p>
            </div>}
          </form>
        )}
        <DialogFooter>
          {created ? <>
            <Button variant="outline" onClick={reset}>继续创建</Button>
            <Button onClick={() => { reset(); onOpenChange(false); }}>完成</Button>
          </> : <>
            <Button variant="outline" disabled={create.isPending} onClick={() => changeOpen(false)}>{attempted ? '关闭并保留本次请求' : '取消'}</Button>
            <Button type="submit" form="subsystem-create-form" disabled={create.isPending || options.isLoading || options.isError}>
              {create.isPending ? '正在创建…' : attempted ? '重试并核对创建结果' : '创建子系统'}
            </Button>
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
