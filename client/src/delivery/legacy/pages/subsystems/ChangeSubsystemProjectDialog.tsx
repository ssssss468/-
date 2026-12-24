import { lazy, Suspense, useEffect, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Plus } from 'lucide-react';
import type { BusinessRecord } from '@shared/api.interface';
import type { SubsystemCreateOptions } from '@shared/subsystem-management';
import { getApiErrorMessage } from '@/lib/api-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useService } from '@/pages/service-center/service-context';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const api = '/api/delivery-migrated/subsystem-management';
const RecordEditor = lazy(() => import('@/pages/service-center/RecordEditor'));
interface Props {
  record: BusinessRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}
function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
export default function ChangeSubsystemProjectDialog({ record, open, onOpenChange, onSaved }: Props) {
  const cache = useQueryClient();
  const { metadata } = useService();
  const projectDef = metadata?.entities.find(entity => entity.key === 'projects');
  const canCreateProject = Boolean(projectDef && !projectDef.readOnly);
  const currentProjectId = Array.isArray(record?.values['所属项目'])
    ? String(record?.values['所属项目'][0] ?? '') : '';
  const currentProjectName = record?.labels['所属项目']?.[0] || '';
  const [projectId, setProjectId] = useState(currentProjectId);
  const [projectName, setProjectName] = useState(currentProjectName);
  const [address, setAddress] = useState('');
  const [longitude, setLongitude] = useState<number | null>(null);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [creatingProject, setCreatingProject] = useState(false);
  const [validation, setValidation] = useState('');
  useEffect(() => {
    if (!open) return;
    setProjectId(currentProjectId);
    setProjectName(currentProjectName);
    setAddress(String(record?.values['服务地址'] ?? ''));
    setLongitude(numberOrNull(record?.values['经度']));
    setLatitude(numberOrNull(record?.values['纬度']));
    setValidation('');
    setCreatingProject(false);
  }, [open, record, currentProjectId, currentProjectName]);
  const options = useInfiniteQuery({
    queryKey: ['subsystem-project-change-options'],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => (await http.get<SubsystemCreateOptions>(api + '/options', {
      params: { cursor: pageParam },
    })).data,
    getNextPageParam: page => page.hasMore ? page.nextCursor : undefined,
    enabled: open, retry: false, staleTime: 60_000,
  });
  const projects = options.data?.pages.flatMap(page => page.projects) ?? [];
  const selected = projects.find(project => project.id === projectId);
  const selectedName = projectName || selected?.name || '';
  const change = useMutation({
    mutationFn: async () => {
      if (!record) throw new Error('缺少子系统档案');
      return (await http.patch(`${api}/${record.id}/project`, {
        projectId,
        address: address.trim(),
        longitude,
        latitude,
      })).data;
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
    if (!address.trim()) {
      setValidation('请填写服务地址');
      return;
    }
    setValidation('');
    change.mutate();
  };
  const changeOpen = (value: boolean) => {
    if (change.isPending) return;
    onOpenChange(value);
  };
  const projectCreated = (project?: BusinessRecord) => {
    setCreatingProject(false);
    if (!project) return;
    setProjectId(project.id);
    setProjectName(project.name);
    setAddress(String(project.values['详细地址'] ?? ''));
    setLongitude(numberOrNull(project.values['签到经度']));
    setLatitude(numberOrNull(project.values['签到纬度']));
    void cache.invalidateQueries({ queryKey: ['subsystem-project-change-options'] });
    void cache.invalidateQueries({ queryKey: ['records'] });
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
              <p>子系统名称：{String(record?.values['子系统名称'] ?? '') || record?.name || '—'}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="change-project-select">关联项目 *</Label>
              <Select value={projectId} disabled={change.isPending} onValueChange={value => {
                if (value === '__create_project__') {
                  if (canCreateProject) setCreatingProject(true);
                  return;
                }
                const project = projects.find(item => item.id === value);
                setProjectId(value);
                setProjectName(project?.name || '');
                setAddress(project?.address || '');
                setLongitude(project?.longitude ?? null);
                setLatitude(project?.latitude ?? null);
              }}>
                <SelectTrigger id="change-project-select" className="min-h-11 w-full min-w-0 whitespace-normal text-left" aria-label="关联项目"><SelectValue placeholder="请选择关联项目" /></SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)]">
                  {projectId && !projects.some(project => project.id === projectId) && <SelectItem className="min-h-11 whitespace-normal [overflow-wrap:anywhere]" value={projectId}>{projectName || '当前关联项目'}</SelectItem>}
                  {projects.map(project => <SelectItem className="min-h-11 whitespace-normal [overflow-wrap:anywhere]" key={project.id} value={project.id}>{project.name}{project.number ? ' · ' + project.number : ''}</SelectItem>)}
                  {canCreateProject && <SelectItem className="sticky bottom-0 z-10 min-h-11 border-t bg-popover font-medium text-primary" value="__create_project__"><Plus size={15} className="mr-1 inline" />新增项目</SelectItem>}
                </SelectContent>
              </Select>
            </div>
            {options.isError && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(options.error)} <Button type="button" variant="ghost" onClick={() => void options.refetch()}>重试项目读取</Button></p>}
            <div className="space-y-2">
              <Label htmlFor="change-subsystem-address">服务地址 *</Label>
              <Input id="change-subsystem-address" className="h-11" maxLength={500} value={address}
                disabled={change.isPending}
                onChange={event => setAddress(event.target.value)}
                placeholder="选择关联项目后自动带出，可修改" />
              <p className="text-sm text-muted-foreground">经纬度：经度 {longitude ?? '—'} · 纬度 {latitude ?? '—'}</p>
              {selected && <p className="text-sm text-muted-foreground">新项目：{selectedName}；变更项目后默认带出新项目地址，可按实际调整。</p>}
            </div>
            {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
            {change.error && <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(change.error)}</p>}
          </div>
        </div>
        <DialogFooter className="shrink-0 border-t bg-muted/20 px-5 py-4 sm:px-6 [&_button]:min-h-11">
          <Button variant="outline" disabled={change.isPending} onClick={() => changeOpen(false)}>取消</Button>
          <Button type="button" disabled={change.isPending || !projectId || projectId === currentProjectId || !address.trim()} onClick={submit}>{change.isPending ? '正在变更…' : '确认变更项目'}</Button>
        </DialogFooter>
      </DialogContent>
      {creatingProject && canCreateProject && <Suspense fallback={null}><RecordEditor entity="projects"
        onClose={() => setCreatingProject(false)} onSaved={projectCreated} /></Suspense>}
    </Dialog>
  );
}
