import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/api-error';
const api = '/api/delivery-migrated/project-association';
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
          operatorPhone: string;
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
    <main className="p-8 space-y-5">
      <Link to="/delivery/tickets/delivery">返回交付工单</Link>
      <h1>关联合同与项目</h1>
      {q.isLoading && <p>正在读取…</p>}
      {q.isError && <p role="alert">{getApiErrorMessage(q.error)}</p>}
      {q.data && (
        <>
          <p>
            {q.data.ticketNo} · 办理人：{q.data.job.name}
          </p>
          <p>
            销售合同：{q.data.contractNo} · {q.data.contractName}
          </p>
          {detail.isError ? (
            <p role="alert" className="text-sm">
              工单详情加载失败：{getApiErrorMessage(detail.error)}
            </p>
          ) : detail.data ? (
            <section aria-label="工单整单信息" className="rounded border p-4 space-y-1 text-sm">
              <p className="font-medium">
                工单信息（{detail.data.statusLabel}
                {detail.data.currentNode
                  ? ' · 当前节点：' + (nodeLabels[detail.data.currentNode] ?? detail.data.currentNode)
                  : ''}
                ）
              </p>
              <p>工单号：{detail.data.ticketNo} · {detail.data.title}</p>
              <p>销售合同：{detail.data.contractNo} · {detail.data.contractName}</p>
              <p>销售员：{detail.data.salesName || '—'} · 服务等级：{detail.data.serviceLevel || '—'}</p>
              <p>
                施工要求：{detail.data.constructionText} · 调试要求：{detail.data.debugText} · 验收要求：
                {detail.data.acceptanceText || '—'}
              </p>
              {detail.data.plannedConstructionStart || detail.data.plannedConstructionEnd ? (
                <p>
                  预期施工：{detail.data.plannedConstructionStart || '—'} ~{' '}
                  {detail.data.plannedConstructionEnd || '—'}
                </p>
              ) : null}
              <p>服务地址：{detail.data.serviceAddress || '—'}</p>
              <p>
                车场联系人：{detail.data.parkingContact || '—'}
                {detail.data.parkingContactPhone ? ' · ' + detail.data.parkingContactPhone : ''}
              </p>
              <p>
                运营方/使用方：{detail.data.operatorInfo || '—'}
                {detail.data.operatorPhone ? ' · ' + detail.data.operatorPhone : ''}
              </p>
              <p>项目负责人：{detail.data.projectManager || '—'}</p>
            </section>
          ) : null}
          {q.data.job.state === 'voided' ? (
            <div role="alert" className="rounded border p-4 space-y-1">
              <p className="font-medium">关联任务已作废</p>
              <p className="text-sm">{q.data.job.voidReason || '该工单已删除或已离开待关联项目状态，此任务不再办理。'}</p>
            </div>
          ) : q.data.job.card === 'failed' && q.data.job.state === 'pending' && q.data.canRetry && (
            <div role="alert">
              <p>飞书卡片未发送成功，关联任务已保留。</p>
              <p>{q.data.job.cardError}</p>
              <Button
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
          )}
          {q.data.job.state === 'voided' ? null : q.data.job.state === 'complete' ? (
            <p>已关联并自动回填工单。</p>
          ) : q.data.canComplete ? (
            <>
              <div className="flex gap-3">
                <Button asChild variant="outline">
                  <Link to="/projects" target="_blank" rel="noreferrer">
                    新建项目
                  </Link>
                </Button>
                <Button variant="outline" onClick={() => void list.refetch()}>
                  刷新项目档案
                </Button>
              </div>
              <label>
                项目名称
                <Input
                  aria-label="搜索项目档案名称"
                  placeholder="输入项目名称搜索"
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setCursor(undefined);
                  }}
                />
              </label>
              {list.isError && <p role="alert">{getApiErrorMessage(list.error)}</p>}
              <select
                className="w-full rounded border p-3"
                aria-label="项目档案项目名称"
                value={choice?.id ?? ''}
                onChange={(e) =>
                  setChoice(list.data?.items.find((x) => x.id === e.target.value) ?? null)
                }
              >
                <option value="">请选择项目档案中的项目</option>
                {choice && !list.data?.items.some((x) => x.id === choice.id) && (
                  <option value={choice.id}>{choice.name}</option>
                )}
                {list.data?.items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-3">
                <Button variant="outline" disabled={!cursor} onClick={() => setCursor(undefined)}>
                  首页
                </Button>
                <Button
                  variant="outline"
                  disabled={!list.data?.next}
                  onClick={() => setCursor(list.data?.next ?? undefined)}
                >
                  下一页
                </Button>
              </div>
              <Button
                disabled={!choice || busy}
                onClick={async () => {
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
                }}
              >
                确认关联并回填工单
              </Button>
            </>
          ) : (
            <p>请由指定办理人登录后完成关联。</p>
          )}
          <p role="status">{message}</p>
        </>
      )}
    </main>
  );
}
