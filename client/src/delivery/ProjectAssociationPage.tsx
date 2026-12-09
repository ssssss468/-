import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/api-error';
const api = '/api/delivery-migrated/project-association';
interface Config {
  userId: string;
  email: string;
  name: string;
}
export function AssociationSettings() {
  const q = useQuery({
      queryKey: ['association-config'],
      queryFn: async () => (await http.get<Config>(api + '/config')).data,
    }),
    [value, setValue] = useState<Config | null>(null),
    [message, setMessage] = useState('');
  const c = value ?? q.data;
  return (
    <main className="p-8 space-y-4">
      <Link to="/delivery/tickets/delivery">返回交付工单</Link>
      <h1>项目关联接收人设置</h1>
      <p>新建工单通过艾服务助手私聊通知指定办理人，提交关联后自动回填原工单。</p>
      {q.isError && <p role="alert">{getApiErrorMessage(q.error)}</p>}
      {c && (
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
          <Button
            onClick={() =>
              void http
                .post(api + '/config', { userId: c.userId, name: c.name, email: c.email })
                .then(() => setMessage('配置已保存'))
                .catch((e) => setMessage(getApiErrorMessage(e)))
            }
          >
            保存配置
          </Button>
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
          job: { state: string; name: string; card: string; cardError?: string };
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
          {q.data.job.card === 'failed' && q.data.job.state === 'pending' && q.data.canRetry && (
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
          {q.data.job.state === 'complete' ? (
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
