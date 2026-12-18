import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { BusinessRecord } from '@shared/api.interface';
import type { SubsystemCreateOptions } from '@shared/subsystem-management';
import { getApiErrorMessage } from '@/lib/api-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const api = '/api/delivery-migrated/subsystem-management';
interface Props {
  record: BusinessRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}
export default function ChangeSubsystemProjectDialog({ record, open, onOpenChange, onSaved }: Props) {
  const cache = useQueryClient();
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [search, setSearch] = useState('');
  const [validation, setValidation] = useState('');
  const options = useInfiniteQuery({
    queryKey: ['subsystem-project-change-options', search],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await http.get<SubsystemCreateOptions>(api + '/options', {
      params: { search: search.trim() || undefined, cursor: pageParam },
    })).data,
    getNextPageParam: page => page.hasMore ? page.nextCursor : undefined,
    enabled: open, retry: false,
  });
  const projects = options.data?.pages.flatMap(page => page.projects) ?? [];
  const currentProjectId = Array.isArray(record?.values['所属项目'])
    ? String(record?.values['所属项目'][0] ?? '') : '';
  const selected = projects.find(project => project.id === projectId);
  const selectedName = projectName || selected?.name || '';
  const change = useMutation({
    mutationFn: async () => {
      if (!record) throw new Error('缺少子系统档案');
      return (await http.patch(`${api}/${record.id}/project`, { projectId })).data;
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
  const submit = () => {
    if (!projectId) {
      setValidation('请选择新的关联项目');
      return;
    }
    if (projectId === currentProjectId) {
      setValidation('所选项目与当前关联项目相同，无需变更');
      return;
    }
    setValidation('');
    change.mutate();
  };
  const changeOpen = (value: boolean) => {
    if (change.isPending) return;
    onOpenChange(value);
  };
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[640px]">
        <DialogHeader className="shrink-0 border-b px-5 py-5 text-left sm:px-6">
          <DialogTitle className="text-xl leading-7">变更项目</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          <div className="space-y-4">
            <div className="space-y-1 rounded-md bg-muted/60 px-3 py-2 text-sm [overflow-wrap:anywhere]">
              <p>子系统：{String(record?.values['子系统名称'] ?? '') || record?.name || '—'}</p>
              <p>当前关联项目：{record?.labels['所属项目']?.[0] || '—'}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="change-project-search">搜索新项目</Label>
              <Input id="change-project-search" className="h-11" value={search} disabled={change.isPending}
                onChange={event => setSearch(event.target.value)} placeholder="输入项目名称" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="change-project-select">关联项目 *</Label>
              <Select value={projectId} disabled={change.isPending} onValueChange={value => {
                const project = projects.find(item => item.id === value);
                setProjectId(value);
                setProjectName(project?.name || '');
              }}>
                <SelectTrigger id="change-project-select" className="min-h-11 w-full min-w-0 whitespace-normal text-left" aria-label="关联项目"><SelectValue placeholder="请选择新的关联项目" /></SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)]">
                  {projects.map(project => <SelectItem className="min-h-11 whitespace-normal [overflow-wrap:anywhere]" key={project.id} value={project.id}>{project.name}{project.number ? ' · ' + project.number : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
            {options.hasNextPage && <Button type="button" variant="outline" size="sm" disabled={change.isPending || options.isFetchingNextPage} onClick={() => void options.fetchNextPage()}>加载更多项目</Button>}
            {selected && (
              <div className="space-y-1 rounded-md border px-3 py-2 text-sm [overflow-wrap:anywhere]">
                <p>新项目：{selectedName}</p>
                <p>服务地址：{selected.address || '—'}</p>
                <p className="text-muted-foreground">经度 {selected.longitude ?? '—'} · 纬度 {selected.latitude ?? '—'}</p>
                <p className="text-muted-foreground">变更项目后服务地址和经纬度将自动更新为新项目地址。</p>
              </div>
            )}
            {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
            {change.error && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(change.error)}</p>}
          </div>
        </div>
        <DialogFooter className="shrink-0 border-t bg-muted/20 px-5 py-4 sm:px-6 [&_button]:min-h-11">
          <Button variant="outline" disabled={change.isPending} onClick={() => changeOpen(false)}>取消</Button>
          <Button type="button" disabled={change.isPending || !projectId} onClick={submit}>{change.isPending ? '正在变更…' : '确认变更项目'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
