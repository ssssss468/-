import { useState, type ReactNode } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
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
import { ChevronDown, RefreshCw } from 'lucide-react';
import { getApiErrorMessage } from '@/lib/api-error';
const api = '/api/delivery-migrated/project-association';
/** 工单信息卡字段项：标签弱化、值突出，两列网格内纵向排布 */
const InfoField = ({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) => (
  <div className={className ? 'space-y-0.5 ' + className : 'space-y-0.5'}>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);
type AssociationConfig =
  | { target?: 'user'; userId: string; name: string; email: string }
  | { target: 'group'; chatId: string; name: string };
export function AssociationSettings() {
  const q = useQuery({
      queryKey: ['association-config'],
      queryFn: async () => (await http.get<AssociationConfig>(api + '/config')).data,
    }),
    [value, setValue] = useState<AssociationConfig | null>(null),
    [message, setMessage] = useState('');
  const c = value ?? q.data;
  const isGroup = c?.target === 'group';
  const save = () => {
    if (!c) return;
    const payload = isGroup
      ? { target: 'group', chatId: c.chatId.trim(), name: c.name.trim() }
      : { userId: c.userId.trim(), name: c.name.trim(), email: c.email.trim() };
    void http
      .post(api + '/config', payload)
      .then(() => setMessage('配置已保存'))
      .catch((e) => setMessage(getApiErrorMessage(e)));
  };
  const switchMode = (group: boolean) => {
    if (!c) return;
    if (group) {
      const chatId = c.target === 'group' ? c.chatId : '';
      const name = c.name;
      setValue({ target: 'group', chatId, name });
    } else {
      const prev = c.target === 'group' ? { userId: '', email: '' } : c;
      setValue({ userId: prev.userId, name: c.name, email: prev.email });
    }
    setMessage('');
  };
  return (
    <main className="p-8 space-y-4">
      <Link to="/delivery/tickets/delivery">返回交付工单</Link>
      <h1>项目关联接收人设置</h1>
      <p>
        新建交付工单后推送「请关联合同和项目」卡片：私聊模式通知指定办理人，群模式推送到项目关联群；提交关联后自动回填原工单。
      </p>
      {q.isError && <p role="alert">{getApiErrorMessage(q.error)}</p>}
      {c && (
        <>
          <div className="flex gap-2" role="radiogroup" aria-label="推送模式">
            <Button
              type="button"
              variant={isGroup ? 'outline' : 'default'}
              onClick={() => switchMode(false)}
            >
              私聊办理人
            </Button>
            <Button
              type="button"
              variant={isGroup ? 'default' : 'outline'}
              onClick={() => switchMode(true)}
            >
              项目关联群
            </Button>
          </div>
          {isGroup ? (
            <>
              <p className="text-sm text-muted-foreground">
                群模式需先把「艾服务助手」机器人拉进群，卡片发到群内，群成员均可办理关联。
              </p>
              <label className="block">
                群名称
                <Input
                  value={c.name}
                  aria-label="项目关联群名称"
                  onChange={(e) => setValue({ ...c, name: e.target.value })}
                />
              </label>
              <label className="block">
                群ID（oc_ 开头）
                <Input
                  value={c.chatId}
                  aria-label="项目关联群ID"
                  placeholder="oc_xxxxxxxx"
                  onChange={(e) => setValue({ ...c, chatId: e.target.value })}
                />
              </label>
            </>
          ) : (
            <>
              <label className="block">
                办理人姓名
                <Input value={c.name} onChange={(e) => setValue({ ...c, name: e.target.value })} />
              </label>
              <label className="block">
                妙搭用户ID
                <Input
                  value={c.userId || ''}
                  onChange={(e) => setValue({ ...c, userId: e.target.value })}
                />
              </label>
              <label className="block">
                飞书邮箱
                <Input
                  value={c.email || ''}
                  onChange={(e) => setValue({ ...c, email: e.target.value })}
                />
              </label>
            </>
          )}
          <Button onClick={save}>保存配置</Button>
          <p role="status">{message}</p>
        </>
      )}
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
  const q = useQuery({
    queryKey: ['project-association', id],
    queryFn: async () =>
      (
        await http.get<{
          job: { state: string; name: string; card: string; cardError?: string; voidReason?: string };
          contractNo?: string;
          contractName?: string;
          ticketNo: string;
          revision: number;
          canComplete: boolean;
          canRetry: boolean;
        }>(api + '/' + id)
      ).data,
    retry: false,
  });
  const list = useQuery({
    queryKey: ['association-projects', id, keyword, cursor],
    queryFn: async () =>
      (
        await http.get<{
          items: { id: string; name: string; address: string }[];
          next: string | null;
        }>(api + '/' + id + '/projects', { params: { keyword, cursor } })
      ).data,
    enabled: !!q.data?.canComplete,
    retry: false,
  });
  const detail = useQuery({
    queryKey: ['association-ticket', id],
    queryFn: async () =>
      (
        await http.get<{
          ticketNo: string;
          title: string;
          statusLabel: string;
          currentNode: string;
          contractNo: string;
          contractName: string;
          salesName: string;
          serviceLevel: string;
          constructionText: string;
          debugText: string;
          acceptanceText: string;
          orderNo: string;
          serviceAddress: string;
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
  const nodeLabels: Record<string, string> = {
    construction: '施工',
    debugging: '调试',
    acceptance: '验收',
  };
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <Link className="text-primary text-sm" to="/delivery/tickets/delivery">
        返回交付工单
      </Link>
      {q.isLoading ? (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <Skeleton className="h-6 w-64" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-40 w-full" />
          </CardContent>
        </Card>
      ) : q.isError ? (
        <p role="alert">{getApiErrorMessage(q.error)}</p>
      ) : q.data ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle className="text-lg">关联合同与项目</CardTitle>
              {q.data.job.state === 'voided' ? (
                <Badge className="border-transparent bg-red-100 text-red-700">已作废</Badge>
              ) : q.data.job.state === 'complete' ? (
                <Badge className="border-transparent bg-emerald-100 text-emerald-700">已完成</Badge>
              ) : (
                <Badge className="border-transparent bg-amber-100 text-amber-700">待关联项目</Badge>
              )}
            </div>
            <CardDescription>
              {q.data.ticketNo} · 办理人：{q.data.job.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {q.data.canComplete && (
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/projects" target="_blank" rel="noreferrer">
                    新建项目
                  </Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
                  <RefreshCw className="mr-1 h-3.5 w-3.5" />
                  刷新
                </Button>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 rounded-md border border-card-border bg-muted/40 p-4 sm:grid-cols-2">
              <InfoField label="销售合同" className="sm:col-span-2">
                {q.data.contractNo} · {q.data.contractName}
              </InfoField>
              {detail.isError ? (
                <p role="alert" className="text-sm sm:col-span-2">
                  工单详情加载失败：{getApiErrorMessage(detail.error)}
                </p>
              ) : detail.data ? (
                <dl aria-label="工单整单信息" className="contents">
                  <InfoField label="工单号">{detail.data.ticketNo}</InfoField>
                  <InfoField label="工单标题">{detail.data.title}</InfoField>
                  <InfoField label="工单状态">{detail.data.statusLabel}</InfoField>
                  <InfoField label="当前节点">
                    {detail.data.currentNode
                      ? (nodeLabels[detail.data.currentNode] ?? detail.data.currentNode)
                      : '—'}
                  </InfoField>
                  <InfoField label="销售员">{detail.data.salesName || '—'}</InfoField>
                  <InfoField label="服务等级">{detail.data.serviceLevel || '—'}</InfoField>
                  <InfoField label="施工要求">{detail.data.constructionText}</InfoField>
                  <InfoField label="调试要求">{detail.data.debugText}</InfoField>
                  <InfoField label="验收要求">{detail.data.acceptanceText || '—'}</InfoField>
                  <InfoField label="项目负责人">{detail.data.projectManager || '—'}</InfoField>
                  {detail.data.plannedConstructionStart || detail.data.plannedConstructionEnd ? (
                    <InfoField label="预期施工" className="sm:col-span-2">
                      {detail.data.plannedConstructionStart || '—'} ~{' '}
                      {detail.data.plannedConstructionEnd || '—'}
                    </InfoField>
                  ) : null}
                  <InfoField label="服务地址" className="sm:col-span-2">
                    {detail.data.serviceAddress || '—'}
                  </InfoField>
                  <InfoField label="车场联系人">
                    {detail.data.parkingContact || '—'}
                    {detail.data.parkingContactPhone ? ' · ' + detail.data.parkingContactPhone : ''}
                  </InfoField>
                  <InfoField label="运营方/使用方">{detail.data.operatorInfo || '—'}</InfoField>
                </dl>
              ) : null}
            </div>
            {q.data.job.state === 'voided' ? (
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
            ) : q.data.job.card === 'failed' && q.data.job.state === 'pending' && q.data.canRetry ? (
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
            {q.data.job.state === 'complete' ? (
              <p className="text-sm text-muted-foreground">已关联并自动回填工单。</p>
            ) : q.data.job.state === 'voided' ? null : q.data.canComplete ? (
              <>
                {list.isError && <p role="alert">{getApiErrorMessage(list.error)}</p>}
                <div className="space-y-2">
                  <Label aria-label="项目档案项目名称">项目名称</Label>
                  <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 w-full justify-between truncate font-normal"
                        aria-label="项目档案项目名称"
                      >
                        <span className="truncate">
                          {choice ? choice.name : '请选择项目档案中的项目'}
                        </span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-80 space-y-2 p-3">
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
                              className="h-auto w-full justify-start whitespace-normal text-left"
                              onClick={() => {
                                setChoice(p);
                                setPickerOpen(false);
                              }}
                            >
                              <span className="min-w-0">
                                <span className="block truncate">{p.name}</span>
                                {p.address ? (
                                  <span className="block truncate text-xs text-muted-foreground">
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
                </div>
                <div className="flex items-center gap-3 border-t border-card-border pt-4">
                  <Button disabled={!choice || busy} onClick={async () => {
                    if (!choice) return;
                    setBusy(true);
                    setMessage('');
                    try {
                      await http.post(api + '/' + id + '/complete', {
                        projectRecordId: choice.id,
                        revision: q.data.revision,
                      });
                      setMessage('关联成功，项目已自动回填工单');
                      await cache.invalidateQueries({ queryKey: ['project-association', id] });
                      await cache.invalidateQueries({ queryKey: ['tickets'] });
                      await cache.invalidateQueries({ queryKey: ['ticket', id] });
                    } catch (e) {
                      setMessage(getApiErrorMessage(e));
                    } finally {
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
            ) : (
              <p className="text-sm text-muted-foreground">请由指定办理人登录后完成关联。</p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}
