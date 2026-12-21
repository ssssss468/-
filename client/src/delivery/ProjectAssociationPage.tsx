import DeliveryReadonlyDetails from './DeliveryReadonlyDetails';
import type { DeliveryReadonlyDetails as ReadonlyDetails } from '@shared/delivery-source/readonly-details';
import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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
  Link2,
  RefreshCw,
  Users,
  Wrench,
} from 'lucide-react';
import { getApiErrorMessage } from '@/lib/api-error';
import SubsystemAssociationPanel from './legacy/components/SubsystemAssociationPanel';
import { GridAssociationCreate } from './GridAssociationCreate';
import DeliveryArchivePicker from './DeliveryArchivePicker';
import { type DeliveryNode } from '@shared/delivery-source/api.interface';
type ProjectChoice = { id: string; name: string; address?: string };
const api = '/api/delivery-migrated/project-association';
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
    [cursor, setCursor] = useState<string | undefined>(),
    [choice, setChoice] = useState<{ id: string; name: string } | null>(null),
    [pickerOpen, setPickerOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const [operatorInput, setOperatorInput] = useState('');
  const [operatorTouched, setOperatorTouched] = useState(false);
  const [operatorSaving, setOperatorSaving] = useState(false);
  const [operatorError, setOperatorError] = useState('');
  const [ticketInfoOpen, setTicketInfoOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonTouched, setReasonTouched] = useState(false);
  const sending = useRef(false);
  const chosen = useRef(false);
  const [creating, setCreating] = useState<'project' | 'subsystem' | null>(null);
  const [createdSubsystemId, setCreatedSubsystemId] = useState<string>();
  const [createdSubsystemName, setCreatedSubsystemName] = useState<string>();
  useEffect(() => {
    setChoice(null);
    setKeyword('');
    setCursor(undefined);
    setMessage('');
    setCreating(null);
    setCreatedSubsystemId(undefined);
    setCreatedSubsystemName(undefined);
    setOperatorInput('');
    setOperatorTouched(false);
    setOperatorError('');
    setReason('');
    setReasonTouched(false);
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
          projectRecordId?: string;
          projectName?: string;
          canAssociateSubsystems?: boolean;
          subsystemLockedReason?: string;
          canCreateProject?: boolean;
          canCreateSubsystem?: boolean;
          missingFields?: string[];
          operatorRequired?: boolean;
          operatorInfo?: string | null;
          canEditOperator?: boolean;
          externalDebugProviderMode?: boolean;
        }>(api + '/' + id)
      ).data,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const list = useQuery({
    queryKey: ['association-projects', id, keyword, cursor],
    queryFn: async () =>
      (
        await http.get<{
          items: ProjectChoice[];
          next: string | null;
          suggestions?: ProjectChoice[];
          uniqueMatch?: ProjectChoice | null;
        }>(api + '/' + id + '/projects', { params: { keyword, cursor } })
      ).data,
    enabled: !!q.data?.canComplete || (q.data?.canChange === true && !!q.data?.projectName),
    retry: false,
  });
  useEffect(() => {
    if (!chosen.current && list.data?.uniqueMatch && !choice) {
      setChoice(list.data.uniqueMatch);
    }
  }, [list.data?.uniqueMatch, choice]);
  const refreshAssociation = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['project-association', id] }),
      cache.invalidateQueries({ queryKey: ['association-ticket', id] }),
      cache.invalidateQueries({ queryKey: ['association-projects', id] }),
      cache.invalidateQueries({ queryKey: ['tickets'] }),
      cache.invalidateQueries({ queryKey: ['ticket', id] }),
      cache.invalidateQueries({ queryKey: ['debugging-execution', id] }),
      cache.invalidateQueries({ queryKey: ['delivery-fields', id] }),
      cache.invalidateQueries({ queryKey: ['m-ticket', id] }),
      cache.invalidateQueries({ queryKey: ['mobile-work', id] }),
    ]);
  };
  const detail = useQuery({
    queryKey: ['association-ticket', id],
    queryFn: async () =>
      (
        await http.get<{
          ticketNo: string;
          title: string;
          readonlyDetails: ReadonlyDetails;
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
    retry: false,
  });
  const savedOperator = (q.data?.operatorInfo ?? detail.data?.operatorInfo ?? '').trim();
  const trimmedOperator = operatorInput.trim();
  const operatorValid = trimmedOperator.length >= 1 && trimmedOperator.length <= 2000;
  const operatorDirty = operatorTouched && trimmedOperator !== savedOperator;
  const canEditOperator = q.data?.canEditOperator === true;
  const externalDebugProviderMode = q.data?.externalDebugProviderMode === true;
  const operatorRequired = q.data?.operatorRequired === true;
  const operatorEditable = (q.data?.canComplete === true && operatorRequired) || canEditOperator;
  const showOperatorField = operatorEditable && (!detail.data?.parkingContactId || !savedOperator);
  const changeMode = !!q.data?.projectName;
  const changeEditable = changeMode && q.data?.canChange === true;
  const reasonTrimmed = reason.trim();
  const reasonValid = reasonTrimmed.length >= 1 && reasonTrimmed.length <= 500;
  const sameProject = !!q.data?.job?.projectRecordId && !!choice && choice.id === q.data.job.projectRecordId;
  const saveOperator = async () => {
    if (!q.data || !canEditOperator || operatorSaving || sending.current) return;
    sending.current = true;
    setOperatorSaving(true);
    setOperatorError('');
    setMessage('');
    try {
      await http.put(`${api}/${id}/operator-info`, {
        revision: q.data.revision,
        operatorInfo: trimmedOperator,
      });
      setMessage('运营/使用方已保存');
      await refreshAssociation();
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 409) {
        await refreshAssociation();
        setOperatorError('工单已更新，本次未保存。已保留你的修改，请核对最新资料后再保存。');
      } else {
        setOperatorError(getApiErrorMessage(error, '运营/使用方保存失败，请重试'));
      }
    } finally {
      sending.current = false;
      setOperatorSaving(false);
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
            <div aria-label="服务地址" className="mb-3 rounded-lg border bg-muted/40 p-4">
                <p className="text-sm text-muted-foreground">服务地址</p>
                <p className="mt-1 break-words font-medium">
                  {detail.isLoading ? '正在读取服务地址…' : detail.data?.serviceAddress || '服务地址暂不可用'}
                </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
              <CardTitle className="min-w-0 text-xl leading-snug">
                {q.data.gridAssociation
                  ? operatorRequired ? '关联项目和调试准备' : '关联项目和子系统'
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
            {changeMode && (
              <section aria-label="项目变更状态" className="rounded-xl border p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">当前项目</h2>
                  <Badge className={changeEditable
                    ? 'border-transparent bg-emerald-100 text-emerald-700'
                    : 'border-transparent bg-muted text-muted-foreground'}>
                    {changeEditable ? '可变更' : '不可变更'}
                  </Badge>
                </div>
                <p className="mt-2">{q.data.projectName}</p>
                <p className="mt-2 text-muted-foreground">
                  {changeEditable
                    ? '你可以选择新的项目档案并填写变更原因。'
                    : (q.data.changeLockedReason || '当前身份不可变更项目，请联系有权限的人员办理。')}
                </p>
              </section>
            )}
            {changeEditable && (
              <section aria-label="变更项目" className="rounded-xl border p-4 text-sm">
                <Label htmlFor="project-change-reason">变更原因（必填，1–500字）</Label>
                <Textarea id="project-change-reason" value={reason} maxLength={500}
                  aria-invalid={reasonTouched && !reasonValid}
                  placeholder="请填写本次项目变更原因"
                  onChange={event => {
                    setReason(event.target.value);
                    setReasonTouched(true);
                  }} />
                {reasonTouched && !reasonValid && <p role="alert" className="text-destructive">请填写变更原因，最多500字。</p>}
                {sameProject && <p role="alert" className="text-destructive">新项目不能与当前项目相同。</p>}
              </section>
            )}
            {(q.data.canComplete || changeEditable) && (
              <section aria-label="选择项目档案" className="rounded-xl border border-primary/15 bg-primary/[0.025] p-4 sm:p-5">
                <SectionHeading
                  icon={FolderKanban}
                  title="选择项目档案"
                  description="选择后将把项目和合同信息回填到当前交付工单。"
                />
                <div className="space-y-2">
                {!!list.data?.suggestions?.length && (
                  <div aria-label="关联项目建议" className="space-y-2 rounded-lg border p-3">
                    <p className="text-sm font-medium">
                      {list.data.suggestions.length === 1 ? '服务地址匹配到一个项目，已默认选中，请确认。' : '服务地址匹配到多个项目，请选择。'}
                    </p>
                    {list.data.suggestions.map(project => (
                      <Button key={project.id} type="button" variant={choice?.id === project.id ? 'default' : 'outline'}
                        className="h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal text-left [overflow-wrap:anywhere]"
                        onClick={() => { chosen.current = true; setChoice(project); }}>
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
                      className="h-auto min-h-11 w-full min-w-0 justify-between whitespace-normal text-left font-normal sm:min-h-9"
                      aria-label="项目档案项目名称"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {choice ? choice.name : '请选择项目档案中的项目'}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] space-y-2 overflow-y-auto p-3">
                    <Input
                      aria-label="搜索项目档案名称"
                      placeholder="输入项目名称搜索"
                      value={keyword}
                      onChange={(e) => {
                        setKeyword(e.target.value);
                        setCursor(undefined);
                      }}
                    />
                    <div className="max-h-52 overflow-y-auto">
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
                    <div className="flex items-center justify-between gap-2 border-t pt-2">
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
                  </PopoverContent>
                </Popover>
                {list.isError && <p role="alert">{getApiErrorMessage(list.error)}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  {q.data.gridAssociation ? (
                    <Button variant="outline" size="sm" disabled={busy || creating !== null}
                      onClick={() => setCreating('project')}>新建项目</Button>
                  ) : <Button asChild variant="outline" size="sm">
                    <Link to="/projects" target="_blank" rel="noreferrer">
                      新建项目
                    </Link>
                  </Button>}
                  <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
                    <RefreshCw className="mr-1 h-3.5 w-3.5" />
                    刷新
                  </Button>
                </div>
                {q.data.gridAssociation && creating === 'project' && (
                  <GridAssociationCreate key={`project-${id}`} ticketId={id!} revision={q.data.revision}
                    kind="project" serviceAddress={detail.data?.serviceAddress}
                    onCancel={() => setCreating(null)} onCreated={record => {
                      chosen.current = true;
                      setChoice(record);
                      setCreating(null);
                      setMessage('正式项目已创建并选中，请确认关联。');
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
                    disabled={operatorSaving || busy || creating !== null}
                    onSelect={(item) => {
                      setOperatorInput(item.name);
                      setOperatorTouched(true);
                      setOperatorError('');
                    }}
                  />
                    {q.data.canComplete && operatorRequired && !operatorValid && (
                      <p className="text-destructive">请填写运营/使用方。</p>
                    )}
                    {canEditOperator && (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        disabled={!operatorDirty || !operatorValid || operatorSaving || busy || creating !== null}
                        onClick={() => void saveOperator()}
                      >
                        {operatorSaving ? '正在保存…' : '保存运营/使用方'}
                      </Button>
                    )}
                </>
                {externalDebugProviderMode && (
                  <p className="text-muted-foreground">
                    当前调试服务商来自外部施工管理系统，由项目经理代为填写运营/使用方。
                  </p>
                )}
                {operatorError && (
                  <p id="association-operator-error" role="alert" className="text-destructive">
                    {operatorError}
                  </p>
                )}
                </div>
              </section>
            )}
            <Collapsible open={ticketInfoOpen} onOpenChange={setTicketInfoOpen} className="rounded-lg border">
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto min-h-11 w-full justify-between whitespace-normal px-4 py-3 text-left"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <ClipboardList className="h-4 w-4 text-primary" />
                    工单信息
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${ticketInfoOpen ? 'rotate-180' : ''}`}
                  />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-3 border-t p-4">
                {detail.isFetching ? <Skeleton className="h-64 w-full" /> : detail.isError ? (
                  <div role="alert" className="space-y-2 rounded border p-4 text-sm">
                    <p>工单详情加载失败：{getApiErrorMessage(detail.error)}</p>
                    <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>重试读取整单信息</Button>
                  </div>
                ) : detail.data?.readonlyDetails ? (
                  <section aria-label="工单整单信息"><DeliveryReadonlyDetails details={detail.data.readonlyDetails}/></section>
                ) : <p role="alert">工单详情格式不完整，请刷新后重试。</p>}
              </CollapsibleContent>
            </Collapsible>
            {q.data.gridAssociation && q.data.projectRecordId && (
              <section aria-label="已关联项目" className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm sm:p-5">
                <SectionHeading icon={Link2} title="已关联项目" description="项目已写入当前工单，可继续核对子系统关联。" />
                <p className="rounded-lg bg-background/80 px-3 py-2 font-medium">
                  {q.data.projectName || q.data.projectRecordId}
                </p>
              </section>
            )}
            {(q.data.job == null || q.data.gridAssociation || q.data.canAssociateSubsystems || q.data.subsystemLockedReason) && (
              <section aria-label="关联子系统" className="rounded-xl border p-4 text-sm sm:p-5">
                <SectionHeading icon={Wrench} title="关联子系统" description="将项目档案中的子系统补充到当前交付范围。" />
                <div className="space-y-3">
                {!q.data.canAssociateSubsystems && q.data.subsystemLockedReason && (
                  <p className="text-muted-foreground">{q.data.subsystemLockedReason}</p>
                )}
                {q.data.gridAssociation && q.data.projectRecordId && q.data.canAssociateSubsystems && (
                  <Button variant="outline" disabled={creating !== null} onClick={() => setCreating('subsystem')}>新建子系统</Button>
                )}
                {creating === 'subsystem' && q.data.gridAssociation && q.data.projectRecordId && (
                  <GridAssociationCreate key={`subsystem-${id}`} ticketId={id!} revision={q.data.revision}
                    kind="subsystem" projectRecordId={q.data.projectRecordId}
                    onCancel={() => setCreating(null)} onCreated={record => {
                      setCreatedSubsystemId(record.id);
                      setCreatedSubsystemName(record.name);
                      setCreating(null);
                      void Promise.all([
                        cache.invalidateQueries({ queryKey: ['subsystem-association', id] }),
                        cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
                        cache.invalidateQueries({ queryKey: ['project-resources'] }),
                      ]);
                    }} />
                )}
                <SubsystemAssociationPanel ticketId={id!} readOnly={!q.data.canAssociateSubsystems}
                  prepareMode createdReference={createdSubsystemId} createdName={createdSubsystemName} />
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
            ) : q.data.job?.card === 'failed' && q.data.job.state === 'pending' && q.data.canRetry ? (
              <div
                role="alert"
                className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700"
              >
                <p className="font-medium">飞书卡片未发送成功，关联任务已保留。</p>
                <p>{q.data.job.cardError}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void http
                      .post(api + '/' + id + '/notify')
                      .then(() => q.refetch())
                      .catch((e) => setMessage(getApiErrorMessage(e)))
                  }
                >
                  重试发送卡片
                </Button>
              </div>
            ) : null}
            {q.data.job?.state === 'complete' && !changeEditable ? (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <p>
                {q.data.gridAssociation ? '项目已自动回填工单，请继续核对并保存子系统关联。' : '已关联并自动回填工单。'}
                </p>
              </div>
            ) : q.data.job?.state === 'voided' ? null : q.data.job == null ? null : q.data.canComplete ? (
              <>
                <div className="flex flex-col items-stretch gap-3 border-t border-card-border pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                  <Button className="h-auto min-h-11 whitespace-normal sm:min-h-9" disabled={!choice || (operatorRequired && !operatorValid) || busy || creating !== null} onClick={async () => {
                    if (!choice || sending.current || (operatorRequired && !operatorValid)) return;
                    sending.current = true;
                    setBusy(true);
                    setMessage('');
                    try {
                      await http.post(api + '/' + id + '/complete', {
                        projectRecordId: choice.id,
                        operatorInfo: operatorRequired ? trimmedOperator : '',
                        revision: q.data.revision,
                      });
                      setMessage('关联成功，项目已自动回填工单');
                      await refreshAssociation();
                      const latest = await http.get<{ missingFields?: string[]; operatorRequired?: boolean; }>(api + '/' + id);
                      if ((latest.data.operatorRequired === true) &&
                        (latest.data.missingFields ?? []).includes('关联子系统')) {
                        setMessage('项目已回填，请继续关联子系统。');
                      }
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
                  }}>
                    确认关联并回填工单
                  </Button>
                  <p role="status" className="text-sm text-muted-foreground">
                    {message}
                  </p>
                </div>
              </>
            ) : changeEditable ? (
              <div className="flex flex-col items-stretch gap-3 border-t border-card-border pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                <Button className="h-auto min-h-11 whitespace-normal sm:min-h-9"
                  disabled={!choice || sameProject || !reasonValid || busy || creating !== null}
                  onClick={async () => {
                    if (!choice || sameProject || !reasonValid || sending.current) return;
                    sending.current = true;
                    setBusy(true);
                    setMessage('');
                    try {
                      await http.post(api + '/' + id + '/change', {
                        projectRecordId: choice.id,
                        revision: q.data.revision,
                        reason: reasonTrimmed,
                      });
                      setMessage('项目已变更，工单资料已同步');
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
                  }}>
                  确认变更项目
                </Button>
                <p role="status" className="text-sm text-muted-foreground">{message}</p>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                <Users className="h-4 w-4 shrink-0" />
                请由指定办理人登录后完成关联。
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
      </div>
    </main>
  );
}
