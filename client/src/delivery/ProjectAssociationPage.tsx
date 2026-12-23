import DeliveryReadonlyDetails from './DeliveryReadonlyDetails';
import DeliveryProviderFields from './DeliveryProviderFields';
import type { DeliveryReadonlyDetails as ReadonlyDetails } from '@shared/delivery-source/readonly-details';
import {
  resolveConstructionBriefingFiles,
  resolveDebugBriefingFiles,
  type DeliveryFieldDocument,
} from '@shared/delivery-source/delivery-fields';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FolderKanban,
  Plus,
  RefreshCw,
  Users,
  Wrench,
} from 'lucide-react';
import { getApiErrorMessage } from '@/lib/api-error';
import { GridAssociationCreate } from './GridAssociationCreate';
import SubsystemAssociationPanel, { type SubsystemSelectionState } from './legacy/components/SubsystemAssociationPanel';
import DeliveryArchivePicker from './DeliveryArchivePicker';
import { type DeliveryNode } from '@shared/delivery-source/api.interface';
type ProjectChoice = { id: string; name: string; address?: string };
type AssociationProjectsResponse = {
  items: ProjectChoice[];
  next: string | null;
  suggestions?: ProjectChoice[];
  uniqueMatch?: ProjectChoice | null;
};
const api = '/api/delivery-migrated/project-association';
const PROVIDER_DETAIL_KEYS = [
  'constructionStaffName',
  'constructionTeamName',
  'constructionContactPhone',
  'debugStaffName',
  'debugTeamName',
  'debugContactPhone',
  'assistDebugStaffName',
  'constructionChecklist',
  'constructionBriefing',
  'debugBriefing',
];
const PROJECT_LIST_CACHE_MS = 60_000;
const projectListCache = new Map<string, { expires: number; value: AssociationProjectsResponse }>();
const projectListPending = new Map<string, Promise<AssociationProjectsResponse>>();
function clearAssociationProjectCache(ticketId?: string) {
  if (!ticketId) {
    projectListCache.clear();
    return;
  }
  for (const key of projectListCache.keys()) {
    if (key.startsWith(ticketId + '|')) projectListCache.delete(key);
  }
}
function loadAssociationProjects(
  ticketId: string,
  keyword: string,
  cursor: string | undefined,
  force = false,
): Promise<AssociationProjectsResponse> {
  const cacheKey = [ticketId, keyword, cursor ?? ''].join('|');
  if (!force) {
    const cached = projectListCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
    const pending = projectListPending.get(cacheKey);
    if (pending) return pending;
  }
  const request = http.get<AssociationProjectsResponse>(api + '/' + ticketId + '/projects', {
    params: { keyword, cursor },
  }).then(response => {
    const value = response.data;
    if (projectListCache.size >= 100) projectListCache.clear();
    projectListCache.set(cacheKey, { expires: Date.now() + PROJECT_LIST_CACHE_MS, value });
    return value;
  });
  projectListPending.set(cacheKey, request);
  const cleanup = () => { if (projectListPending.get(cacheKey) === request) projectListPending.delete(cacheKey); };
  void request.then(cleanup, cleanup);
  return request;
}
const SectionHeading = ({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof ClipboardList;
  title: string;
  description?: string;
}) => (
  <div className="mb-4 flex items-start gap-3">
    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
      <Icon className="h-4 w-4" />
    </div>
    <div>
      <h2 className="text-base font-semibold">{title}</h2>
      {description ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p> : null}
    </div>
  </div>
);
export function AssociationSettings() {
  return (
    <main className="space-y-4 p-4 [overflow-wrap:anywhere] sm:p-8">
      <Link to="/delivery/tickets/delivery">返回交付工单</Link>
      <h1>项目关联推送说明</h1>
      <p>
        新建交付工单后，「请关联项目」飞书卡片固定推送给本单项目负责人（服务地址匹配的网格员）；提交关联后自动回填原工单。
      </p>
    </main>
  );
}
export default function ProjectAssociationPage() {
  const { id } = useParams(),
    cache = useQueryClient(),
    [keyword, setKeyword] = useState(''),
    [debouncedKeyword, setDebouncedKeyword] = useState(''),
    [cursor, setCursor] = useState<string | undefined>(),
    [choice, setChoice] = useState<{ id: string; name: string } | null>(null),
    [pickerOpen, setPickerOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const [operatorInput, setOperatorInput] = useState('');
  const [operatorTouched, setOperatorTouched] = useState(false);
  const [ticketInfoOpen, setTicketInfoOpen] = useState(false);
  const sending = useRef(false);
  const chosen = useRef(false);
  const forceProjectList = useRef(false);
  const [creating, setCreating] = useState<'project' | 'subsystem' | null>(null);
  const [subsystemSelection, setSubsystemSelection] = useState<SubsystemSelectionState>({
    ids: [], dirty: false, candidateCount: 0, loading: false,
    channelCount: '', channelCountValid: true, channelCountRequired: false,
    parkingSpaceCount: '', parkingSpaceCountValid: true, parkingSpaceCountRequired: false,
  });
  useEffect(() => {
    setChoice(null);
    setKeyword('');
    setCursor(undefined);
    setMessage('');
    setCreating(null);
    setOperatorInput('');
    setOperatorTouched(false);
    setSubsystemSelection({
      ids: [], dirty: false, candidateCount: 0, loading: false,
      channelCount: '', channelCountValid: true, channelCountRequired: false,
      parkingSpaceCount: '', parkingSpaceCountValid: true, parkingSpaceCountRequired: false,
    });
    chosen.current = false;
  }, [id]);
  const q = useQuery({
    queryKey: ['project-association', id],
    queryFn: async () =>
      (
        await http.get<{
          job: { state: string; name: string; card: string; cardError?: string; voidReason?: string; projectRecordId?: string | null } | null;
          contractNo?: string;
          contractName?: string;
          ticketNo: string;
          revision: number;
          canComplete: boolean;
          canChange?: boolean;
          changeLockedReason?: string;
          canRetry: boolean;
          gridAssociation?: boolean;
          projectId?: string;
          projectRecordId?: string;
          projectName?: string;
          canAssociateSubsystems?: boolean;
          subsystemLockedReason?: string;
          canCreateProject?: boolean;
          canCreateSubsystem?: boolean;
          missingFields?: string[];
          operatorRequired?: boolean;
          operatorInfo?: string | null;
          serviceAddress?: string;
          canEditOperator?: boolean;
          externalDebugProviderMode?: boolean;
        }>(api + '/' + id)
      ).data,
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const list = useQuery({
    queryKey: ['association-projects', id, debouncedKeyword, cursor],
    queryFn: async () => {
      const force = forceProjectList.current;
      forceProjectList.current = false;
      return loadAssociationProjects(String(id ?? ''), debouncedKeyword, cursor, force);
    },
    enabled: !!(q.data?.canComplete || q.data?.canChange),
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (chosen.current || choice) return;
    if (q.data?.projectName) {
      setChoice({ id: q.data.projectRecordId ?? '', name: q.data.projectName });
    } else if (list.data?.uniqueMatch) {
      setChoice(list.data.uniqueMatch);
    }
  }, [list.data?.uniqueMatch, q.data?.projectName, q.data?.projectRecordId, choice]);
  const refreshAssociation = async () => {
    clearAssociationProjectCache(id);
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['project-association', id] }),
      cache.invalidateQueries({ queryKey: ['association-ticket', id] }),
      cache.invalidateQueries({ queryKey: ['association-projects', id] }),
      cache.invalidateQueries({ queryKey: ['ticket', id] }),
      cache.invalidateQueries({ queryKey: ['delivery-fields', id] }),
      cache.invalidateQueries({ queryKey: ['delivery-subsystems', id] }),
      cache.invalidateQueries({ queryKey: ['subsystem-association', id] }),
      cache.invalidateQueries({ queryKey: ['debugging-execution', id] }),
      cache.invalidateQueries({ queryKey: ['construction-execution', id] }),
      cache.invalidateQueries({ queryKey: ['m-ticket', id] }),
      cache.invalidateQueries({ queryKey: ['provider-assignment', id] }),
      cache.invalidateQueries({ queryKey: ['provider-assignment-details', id] }),
      cache.invalidateQueries({ queryKey: ['assignment-project-lists', id] }),
      cache.invalidateQueries({ queryKey: ['projects'] }),
      cache.invalidateQueries({ queryKey: ['project'] }),
      ...['tickets', 'm-tickets', 'm-delivery-list', 'my-work', 'my-work-list',
        'mobile-work', 'work-list', 'work-detail', 'work-project', 'delivery-acceptance'].map(key =>
        cache.invalidateQueries({ queryKey: [key] })),
    ]);
  };
  const submitAssociation = async () => {
    if (!q.data || busy || sending.current || creating !== null || subsystemNeedsPick || subsystemLoading || subsystemCountInvalid) return;
    if (changeMode) {
      await changeProject();
      return;
    }
    if (!choice || (operatorRequired && !operatorValid)) return;
    sending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const selectedSubsystemIds = subsystemEditable ? subsystemSelection.ids : undefined;
      const selectedCounts = selectedSubsystemIds?.length ? [{
        subsystemId: selectedSubsystemIds[0],
        channelCount: subsystemSelection.channelCount.trim() === ''
          ? null : Number(subsystemSelection.channelCount),
        parkingSpaceCount: subsystemSelection.parkingSpaceCount.trim() === ''
          ? null : Number(subsystemSelection.parkingSpaceCount),
      }] : [];
      await http.post(api + '/' + id + '/complete', {
        projectRecordId: choice.id,
        operatorInfo: operatorRequired ? effectiveOperator : '',
        revision: q.data.revision,
        ...(selectedSubsystemIds !== undefined ? {
          subsystemIds: selectedSubsystemIds,
          counts: selectedCounts,
        } : {}),
      });
      await refreshAssociation();
      setMessage('项目已关联，工单关联资料已同步。');
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status;
      if (status === 409) {
        await refreshAssociation();
        setMessage('工单已更新，已读取最新资料并保留你的选择，请核对后重新提交。');
      } else {
        setMessage(getApiErrorMessage(e));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const detail = useQuery({
    queryKey: ['association-ticket', id],
    queryFn: async () =>
      (
        await http.get<{
          ticketNo: string;
          title: string;
          readonlyDetails: ReadonlyDetails;
          document: DeliveryFieldDocument;
          statusLabel: string;
          currentNode: DeliveryNode | null;
          contractNo: string;
          contractName: string;
          salesName: string;
          serviceLevel: string;
          constructionText: string;
          debugText: string;
          acceptanceText: string;
          orderNo: string;
          serviceAddress: string;
          parkingContactId: string;
          parkingContact: string;
          parkingContactPhone: string;
          operatorInfo: string;
          plannedConstructionStart: string;
          plannedConstructionEnd: string;
          projectManager: string;
        }>(api + '/' + id + '/ticket')
      ).data,
    enabled: ticketInfoOpen,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const ticketDocument = detail.data?.document;
  const ticketVisibility = ticketDocument
    ? deliveryRequirementVisibility({
        ...ticketDocument,
        acceptanceRequirement: ticketDocument.source.acceptanceRequirement,
      })
    : null;
  const ticketProviderSection = ticketDocument && ticketVisibility &&
    (ticketVisibility.construction || ticketVisibility.debugging) ? (
    <section aria-label="服务商信息" className="min-w-0 space-y-3 rounded-xl border bg-background p-4 sm:p-5">
      <h3 className="text-sm font-semibold">服务商信息</h3>
      <DeliveryProviderFields
        visible={ticketVisibility}
        names={ticketDocument.providerStaffNames}
        constructionChecklistUrl={ticketDocument.values.constructionChecklistUrl}
        constructionBriefings={resolveConstructionBriefingFiles(ticketDocument.values)}
        debugBriefings={resolveDebugBriefingFiles(ticketDocument.values)}
        showBriefings
        stacked
      />
    </section>
  ) : null;
  const savedOperator = (q.data?.operatorInfo ?? '').trim();
  const trimmedOperator = operatorInput.trim();
  const effectiveOperator = trimmedOperator || savedOperator;
  const operatorValid = effectiveOperator.length >= 1 && effectiveOperator.length <= 2000;
  const operatorDirty = operatorTouched && trimmedOperator !== savedOperator;
  const canEditOperator = q.data?.canEditOperator === true;
  const externalDebugProviderMode = q.data?.externalDebugProviderMode === true;
  const operatorRequired = q.data?.operatorRequired === true;
  const operatorEditable = (q.data?.canComplete === true && operatorRequired) || canEditOperator;
  const showOperatorField = operatorEditable && !savedOperator;
  const hasProject = !!(q.data?.projectId || q.data?.projectName || q.data?.projectRecordId);
  const changeMode = !!(q.data?.projectId || q.data?.projectName);
  const changeEditable = changeMode && q.data?.canChange === true;
  const projectEditable = q.data?.canComplete === true || changeEditable;
  const sameProject = changeMode && !!choice && (q.data?.projectRecordId
    ? choice.id === q.data.projectRecordId
    : !!q.data?.projectName && choice.name === q.data.projectName);
  const showSubsystem = (hasProject || q.data?.canComplete === true) &&
    (q.data?.canAssociateSubsystems === true ||
      (!!q.data?.subsystemLockedReason && q.data.subsystemLockedReason !== '请先关联项目'));
  const subsystemEditable = changeMode
    ? q.data?.canAssociateSubsystems === true
    : q.data?.canComplete === true && q.data?.canAssociateSubsystems === true;
  const subsystemNeedsPick = subsystemEditable && !sameProject &&
    subsystemSelection.candidateCount > 0 && subsystemSelection.ids.length === 0;
  const subsystemChanged = !sameProject || subsystemSelection.dirty;
  const subsystemLoading = subsystemEditable && subsystemSelection.loading;
  const subsystemCountInvalid = subsystemEditable && subsystemSelection.ids.length > 0 &&
    (!subsystemSelection.channelCountValid || !subsystemSelection.parkingSpaceCountValid);
  const operatorPending = canEditOperator && operatorDirty;
  const operatorInvalid = operatorPending && !operatorValid;

  const changeProject = async () => {
    if (!q.data || busy || sending.current || creating !== null || subsystemNeedsPick || subsystemLoading || subsystemCountInvalid) return;
    if (!sameProject && !choice?.id) return;
    if (operatorPending && !operatorValid) return;
    if (sameProject && (!subsystemSelection.dirty || !subsystemSelection.ids.length) && !operatorPending) return;
    sending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const selectedSubsystemIds = subsystemEditable ? subsystemSelection.ids : undefined;
      const selectedCounts = selectedSubsystemIds?.length ? [{
        subsystemId: selectedSubsystemIds[0],
        channelCount: subsystemSelection.channelCount.trim() === ''
          ? null : Number(subsystemSelection.channelCount),
        parkingSpaceCount: subsystemSelection.parkingSpaceCount.trim() === ''
          ? null : Number(subsystemSelection.parkingSpaceCount),
      }] : [];
      if (sameProject) {
        let revision = q.data.revision;
        if (operatorPending) {
          const response = await http.put<{ revision?: number }>(`${api}/${id}/operator-info`, {
            revision,
            operatorInfo: trimmedOperator,
          });
          revision = typeof response.data?.revision === 'number' ? response.data.revision : revision + 1;
        }
        if (subsystemSelection.dirty && selectedSubsystemIds?.length) {
          await http.put(`/api/delivery-migrated/delivery/tickets/${id}/subsystem-association`, {
            revision,
            subsystemIds: selectedSubsystemIds,
            counts: selectedCounts,
          });
        }
        setMessage(operatorPending && subsystemSelection.dirty
          ? '运营/使用方与子系统关联已保存'
          : operatorPending ? '运营/使用方已保存' : '子系统关联已保存，工单资料已同步');
      } else {
        await http.post(api + '/' + id + '/change', {
          projectRecordId: choice.id,
          revision: q.data.revision,
          ...(operatorPending ? { operatorInfo: trimmedOperator } : {}),
          ...(selectedSubsystemIds !== undefined ? {
            subsystemIds: selectedSubsystemIds,
            counts: selectedCounts,
          } : {}),
        });
        setMessage('项目已变更，工单关联资料已同步');
      }
      await refreshAssociation();
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 409) {
        await refreshAssociation();
        setMessage('工单已更新，已读取最新资料并保留你的选择，请核对后重新提交。');
      } else {
        setMessage(getApiErrorMessage(error));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!operatorTouched) setOperatorInput(savedOperator);
  }, [operatorTouched, savedOperator]);
  return (
    <main className="min-h-screen bg-muted/20">
      <div className="mx-auto min-w-0 max-w-5xl space-y-5 p-3 [overflow-wrap:anywhere] sm:p-6 lg:p-8">
      <Link className="inline-flex text-sm text-muted-foreground transition-colors hover:text-primary" to="/delivery/tickets/delivery">
        返回交付工单
      </Link>
      {q.isLoading ? (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <Skeleton className="h-6 w-64 max-w-full" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-40 w-full" />
          </CardContent>
        </Card>
      ) : q.isError ? (
        <div role="alert" className="space-y-3">
          <p>{getApiErrorMessage(q.error)}</p>
          <Button variant="outline" onClick={() => void q.refetch()}>重试读取关联任务</Button>
        </div>
      ) : q.data ? (
        <Card className="overflow-hidden border-primary/15">
          <CardHeader className="border-b border-card-border/70 bg-background p-4 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
              <CardTitle className="min-w-0 text-xl leading-snug">
                {changeMode
                  ? '变更项目'
                  : q.data.gridAssociation
                    ? operatorRequired ? '关联项目和调试准备' : '关联项目'
                    : '关联合同与项目'}
              </CardTitle>
              {!q.data.job ? (
                <Badge className="border-transparent bg-muted text-muted-foreground">待补齐调试准备</Badge>
              ) : q.data.job.state === 'voided' ? (
                <Badge className="border-transparent bg-red-100 text-red-700">已作废</Badge>
              ) : q.data.job.state === 'complete' ? (
                <Badge className="border-transparent bg-emerald-100 text-emerald-700">
                  {q.data.gridAssociation ? '项目已关联' : '已完成'}
                </Badge>
              ) : (
                <Badge className="border-transparent bg-amber-100 text-amber-700">待关联项目</Badge>
              )}
              </div>
              {q.data.job?.state === 'complete' ? (
                <div className="flex shrink-0 items-center gap-2 text-sm text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  已完成回填
                </div>
              ) : null}
            </div>
            <CardDescription className="flex flex-wrap gap-x-2 gap-y-1">
              <span>工单号 {q.data.ticketNo}</span>
              {q.data.job?.name ? <span>· 办理人 {q.data.job.name}</span> : null}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 bg-background p-4 sm:p-6">
            <div aria-label="服务地址" className="rounded-lg border bg-muted/40 p-4">
              <p className="text-sm text-muted-foreground">服务地址</p>
              <p className="mt-1 break-words font-medium">
                {q.data.serviceAddress || '服务地址暂不可用'}
              </p>
            </div>
            {(q.data.canComplete || hasProject) && (
              <section aria-label="选择项目档案" className="rounded-xl border border-primary/15 bg-primary/[0.025] p-4 sm:p-5">
                <SectionHeading
                  icon={FolderKanban}
                  title="项目档案"
                  description="选择后将把项目和合同信息回填到当前交付工单。"
                />
                <div className="space-y-2">
                {!changeMode && projectEditable && !!list.data?.suggestions?.length && (
                  <div aria-label="关联项目建议" className="space-y-2 rounded-lg border p-3">
                    <p className="text-sm font-medium">
                      {list.data.suggestions.length === 1 ? '服务地址匹配到一个项目，已默认选中，请确认。' : '服务地址匹配到多个项目，请选择。'}
                    </p>
                    {list.data.suggestions.map(project => (
                      <Button key={project.id} type="button" variant={choice?.id === project.id ? 'default' : 'outline'}
                        className="h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal text-left [overflow-wrap:anywhere]"
                        onClick={() => { chosen.current = true; setChoice(project); setMessage(''); }}>
                        <span><span className="block">{project.name}</span><span className="block text-xs">{project.address}</span></span>
                      </Button>
                    ))}
                  </div>
                )}
                <Label aria-label="项目档案项目名称">项目名称</Label>
                <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!projectEditable || busy || creating !== null}
                      className="h-auto min-h-11 w-full min-w-0 justify-between whitespace-normal text-left font-normal sm:min-h-9"
                      aria-label="项目档案项目名称"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {choice?.name || q.data.projectName || '请选择项目档案中的项目'}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="flex max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0">
                    <div className="shrink-0 p-3 pb-2">
                      <Input
                        aria-label="搜索项目档案名称"
                        placeholder="输入项目名称搜索"
                        value={keyword}
                        onChange={(e) => {
                          setKeyword(e.target.value);
                          setCursor(undefined);
                        }}
                      />
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
                      {list.isLoading ? (
                        <div className="space-y-2 p-1">
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-8 w-full" />
                        </div>
                      ) : (
                        (list.data?.items.length ?? 0) > 0 &&
                        list.data?.items.map((p) => (
                          <Button
                            key={p.id}
                            type="button"
                            variant="ghost"
                            className="h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal text-left [overflow-wrap:anywhere]"
                            onClick={() => {
                              chosen.current = true;
                              setChoice(p);
                              setPickerOpen(false);
                              setMessage('');
                            }}
                          >
                            <span className="min-w-0">
                              <span className="block [overflow-wrap:anywhere]">{p.name}</span>
                              {p.address ? (
                                <span className="block [overflow-wrap:anywhere] text-xs text-muted-foreground">
                                  {p.address}
                                </span>
                              ) : null}
                            </span>
                          </Button>
                        ))
                      )}
                      {(list.data?.items.length ?? 0) === 0 && !list.isLoading && (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                          没有匹配的项目
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-2 border-t px-3 py-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={!cursor}
                        onClick={() => setCursor(undefined)}
                      >
                        上一页
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={!list.data?.next}
                        onClick={() => setCursor(list.data?.next ?? undefined)}
                      >
                        下一页
                      </Button>
                    </div>
                    {projectEditable && (
                      <div className="shrink-0 border-t p-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="h-9 w-full justify-center gap-1"
                          disabled={busy || creating !== null}
                          onClick={() => {
                            setPickerOpen(false);
                            setCreating('project');
                          }}
                        >
                          <Plus className="h-4 w-4" />
                          新增项目
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
                {changeMode && !changeEditable && q.data.changeLockedReason && (
                  <p className="text-sm text-muted-foreground">{q.data.changeLockedReason}</p>
                )}
                {projectEditable && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="outline" size="sm" onClick={() => {
                    forceProjectList.current = true;
                    void list.refetch();
                  }}>
                    <RefreshCw className="mr-1 h-3.5 w-3.5" />
                    刷新
                  </Button>
                </div>
                )}
                {projectEditable && creating === 'project' && (
                  <GridAssociationCreate key={`project-${id}`} ticketId={id!} revision={q.data.revision}
                    kind="project" serviceAddress={q.data.serviceAddress}
                    gridScoped={q.data.gridAssociation === true}
                    onCancel={() => setCreating(null)} onCreated={record => {
                      chosen.current = true;
                      setChoice(record);
                      setCreating(null);
                      setMessage('正式项目已创建并选中，请确认关联。');
                      clearAssociationProjectCache(id);
                      void cache.invalidateQueries({ queryKey: ['association-projects', id] });
                    }} />
                )}
                </div>
              </section>
            )}
            {showOperatorField && (
              <section aria-label="运营/使用方" className="rounded-xl border p-4 text-sm sm:p-5">
                <SectionHeading
                  icon={Users}
                  title="运营 / 使用方"
                  description={operatorRequired ? '这是当前关联流程的必填信息。' : '补充后会同步到项目关联资料。'}
                />
                <div className="space-y-3">
                <>
                  <Label>
                    {q.data.canComplete && operatorRequired ? '运营/使用方（必填）' : '运营/使用方'}
                  </Label>
                  <DeliveryArchivePicker
                    kind="parties"
                    ariaLabel="运营/使用方"
                    placeholder="请选择运营/使用方"
                    value={operatorInput}
                    disabled={busy || creating !== null}
                    onSelect={(item) => {
                      setOperatorInput(item.name);
                      setOperatorTouched(true);
                    }}
                  />
                    {q.data.canComplete && operatorRequired && !operatorValid && (
                      <p className="text-destructive">请填写运营/使用方。</p>
                    )}
                </>
                {externalDebugProviderMode && (
                  <p className="text-muted-foreground">
                    当前调试服务商来自外部施工管理系统，由项目经理代为填写运营/使用方。
                  </p>
                )}
                </div>
              </section>
            )}
            {q.data.job?.state === 'voided' ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <p className="font-medium">关联任务已作废</p>
                <p>
                  {q.data.job.voidReason ||
                    '该工单已删除或已离开待关联项目状态，此任务不再办理。'}
                </p>
              </div>
            ) : null}
            {showSubsystem && (
              <section aria-label="关联子系统" className="rounded-xl border p-4 text-sm sm:p-5">
                <SectionHeading
                  icon={Wrench}
                  title="关联子系统"
                  description="将项目档案中的子系统补充到当前交付范围。"
                />
                {!hasProject && !choice?.id ? (
                  <p className="text-sm text-muted-foreground">请先选择项目档案，再选择关联子系统。</p>
                ) : (
                  <SubsystemAssociationPanel
                    key={`${id}-${choice?.id || q.data?.projectRecordId || ''}`}
                    ticketId={id!}
                    readOnly={!subsystemEditable}
                    disabled={busy || creating !== null}
                    projectRecordId={choice?.id || q.data?.projectRecordId || ''}
                    currentProjectRecordId={q.data?.projectRecordId ?? ''}
                    onSelectionChange={setSubsystemSelection}
                  />
                )}
              </section>
            )}
            {q.data.job?.state !== 'voided' && (q.data.canComplete || changeEditable || subsystemEditable) && (
              <div className="flex flex-col items-stretch gap-3 border-t border-card-border pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  className="h-auto min-h-11 whitespace-normal sm:min-h-9"
                  disabled={changeMode
                    ? !(subsystemChanged || operatorPending) || subsystemNeedsPick || subsystemLoading || subsystemCountInvalid || (!sameProject && !choice?.id) || operatorInvalid || busy || creating !== null
                    : !choice || (operatorRequired && !operatorValid) || subsystemNeedsPick || subsystemLoading || subsystemCountInvalid || busy || creating !== null}
                  onClick={() => void submitAssociation()}
                >
                  {busy
                    ? (changeMode ? '正在提交…' : '正在关联…')
                    : changeMode ? '提交' : '确认关联并回填工单'}
                </Button>
                {subsystemNeedsPick && (
                  <p role="alert" className="text-sm text-amber-700">请选择关联子系统。</p>
                )}
                {subsystemCountInvalid && (
                  <p role="alert" className="text-sm text-amber-700">请核对所选子系统的车位数（1–1000000）与通道数（1–1000）。</p>
                )}
                {changeMode && sameProject && !subsystemSelection.dirty && !operatorPending && (
                  <p className="text-sm text-muted-foreground">选择其他项目或调整关联子系统后提交。</p>
                )}
                <p role="status" className="text-sm text-muted-foreground">
                  {message}
                </p>
              </div>
            )}
            {q.data.job && q.data.job.state !== 'voided' && q.data.job.state !== 'complete' &&
              !q.data.canComplete && !changeEditable && (
              <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                <Users className="h-4 w-4 shrink-0" />
                请由指定办理人登录后完成关联。
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
      <Collapsible open={ticketInfoOpen} onOpenChange={setTicketInfoOpen} className="rounded-lg border">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" className="h-auto min-h-11 w-full justify-between whitespace-normal px-4 py-3 text-left">
            <span className="flex items-center gap-2 font-medium">
              <ClipboardList className="h-4 w-4 text-primary" />
              工单信息
            </span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${ticketInfoOpen ? 'rotate-180' : ''}`} />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 border-t p-4">
          {detail.isLoading ? <Skeleton className="h-64 w-full" /> : detail.isError ? (
            <div role="alert" className="space-y-2 rounded border p-4 text-sm">
              <p>工单详情加载失败：{getApiErrorMessage(detail.error)}</p>
              <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>重试读取整单信息</Button>
            </div>
          ) : detail.data?.readonlyDetails ? (
            <section aria-label="工单整单信息">
              <DeliveryReadonlyDetails
                details={detail.data.readonlyDetails}
                hideKeys={ticketDocument ? PROVIDER_DETAIL_KEYS : []}
                afterBasicInfo={ticketProviderSection}
              />
            </section>
          ) : <p role="alert">工单详情格式不完整，请刷新后重试。</p>}
        </CollapsibleContent>
      </Collapsible>
      </div>
    </main>
  );
}
