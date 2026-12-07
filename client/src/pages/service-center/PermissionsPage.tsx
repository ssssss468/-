import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { configurableRoles } from '../../../../shared/admin-access';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/api-error';
import './after-sales.css';

interface User { id: string; name: string; department?: string }
const api = '/api/service-center/permissions';

async function request<T>(path: string, params?: object, data?: object): Promise<T> {
  const response = await axiosForBackend({ url: api + path, params, data, method: data ? 'POST' : 'GET' });
  if (response.status >= 400) throw Object.assign(new Error('权限配置暂不可用。'), { response });
  return response.data;
}

export default function PermissionsPage() {
  const [role, setRole] = useState('aiservice_workArchive_read');
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<string>();
  const members = useQuery({
    queryKey: ['access-members', role, page], queryFn: () => request<{ users: User[]; hasMore: boolean }>('/' + role + '/members', { page }),
    retry: false,
  });
  const search = useQuery({
    queryKey: ['access-search', query], queryFn: () => request<User[]>('/users', { query }), enabled: !!query, retry: false,
  });

  async function change(user: User, operation: 'add' | 'remove') {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/' + role + '/members', undefined, { id: user.id, operation });
      setMessage(operation === 'add' ? '已授权 ' + user.name : '已移除 ' + user.name + ' 的此项权限');
      setRemoving(undefined);
      await members.refetch();
    } catch (failure) {
      setError(getApiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(name.trim());
  }

  return <div className="after-sales">
    <header className="page-heading"><h1>权限配置</h1></header>
    <section className="after-panel permission-form">
      <div className="permission-picker">
        <label><span>后台角色</span><select disabled={busy} value={role} onChange={(event) => {
          setRole(event.target.value); setPage(1); setRemoving(undefined); setMessage(''); setError('');
        }}>{configurableRoles.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <a className="after-back" href="https://miaoda.feishu.cn/" target="_blank" rel="noreferrer">妙搭应用角色管理</a>
      </div>
      <p>可按模块给飞书账号分配查看或维护权限。管理员角色和群组授权在妙搭应用角色管理中配置。</p>
      <form className="permission-picker" onSubmit={find}>
        <label><span>搜索飞书账号</span><input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="姓名或邮箱" /></label>
        <Button type="submit" disabled={!name.trim() || busy}>搜索</Button>
      </form>
      {search.error && <p role="alert">{getApiErrorMessage(search.error)}</p>}
      {search.data && (search.data.length ? <ul className="permission-members">
        {search.data.map((user) => <li key={user.id}><span>{user.name}{user.department && ' · ' + user.department}</span>
          <Button variant="outline" disabled={busy || members.data?.users.some((member) => member.id === user.id)} onClick={() => change(user, 'add')}>授权</Button>
        </li>)}
      </ul> : <p>未找到匹配的账号。</p>)}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="after-error">{error}</p>}
    </section>
    <section className="after-panel">
      <h2>已授权账号</h2>
      {members.isPending ? <p role="status">正在读取成员…</p> :
        members.error ? <p role="alert">{getApiErrorMessage(members.error)}</p> :
        members.data.users.length ? <ul className="permission-members">{members.data.users.map((user) =>
          <li key={user.id}><span>{user.name}{user.department && ' · ' + user.department}</span>
            {removing === user.id ? <div>
              <Button variant="ghost" disabled={busy} onClick={() => setRemoving(undefined)}>取消</Button>
              <Button variant="destructive" disabled={busy} onClick={() => change(user, 'remove')}>确认移除</Button>
            </div> : <Button variant="ghost" disabled={busy} onClick={() => setRemoving(user.id)}>移除</Button>}
          </li>)}</ul> : <p>当前角色暂无直接授权的账号。</p>}
      <div className="after-pagination">
        {page > 1 && <Button variant="outline" onClick={() => setPage(page - 1)}>上一页</Button>}
        {members.data?.hasMore && <Button variant="outline" onClick={() => setPage(page + 1)}>下一页</Button>}
      </div>
    </section>
  </div>;
}
