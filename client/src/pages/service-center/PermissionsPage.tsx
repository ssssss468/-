import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  administratorRole,
  adminSections,
  adminSectionNames,
  editableAdminSections,
  isDeliveryBuiltinRole,
  type AdminSection,
  type ConfigurableRole,
} from '../../../../shared/admin-access';
import { DELIVERY_PERMISSIONS } from '../../../../shared/delivery-source/permissions';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/api-error';
import './after-sales.css';
import { showConfirm } from '@lark-apaas/client-toolkit';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

interface User { id: string; name: string; department?: string }
const api = '/api/service-center/permissions';

async function request<T>(path: string, params?: object, data?: object): Promise<T> {
  const response = await axiosForBackend({ url: api + path, params, data, method: data ? 'POST' : 'GET' });
  if (response.status >= 400) throw Object.assign(new Error('权限配置暂不可用。'), { response });
  return response.data;
}

export default function PermissionsPage() {
  const queryClient = useQueryClient();
  const [role, setRole] = useState(administratorRole);
  const [creating, setCreating] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [grants, setGrants] = useState<Partial<Record<AdminSection, 'read' | 'write'>>>({});
  const [newDeliveryPermissions, setNewDeliveryPermissions] = useState<string[]>([]);
  const [editingGrants, setEditingGrants] = useState<Partial<Record<AdminSection, 'read' | 'write'>>>({});
  const [editingDeliveryPermissions, setEditingDeliveryPermissions] = useState<string[]>([]);
  const roles = useQuery({
    queryKey: ['access-roles'], queryFn: () => request<ConfigurableRole[]>('/roles'), retry: false,
  });
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<string>();
  const members = useQuery({
    queryKey: ['access-members', role, page], queryFn: () => request<{ users: User[]; hasMore: boolean; incomplete?: boolean }>('/' + role + '/members', { page }),
    retry: false,
  });
  const search = useQuery({
    queryKey: ['access-search', query], queryFn: () => request<User[]>('/users', { query }), enabled: !!query, retry: false,
  });
  const selectedRole = roles.data?.find((item) => item.id === role);
  useEffect(() => {
    if (!selectedRole) return;
    const next: Partial<Record<AdminSection, 'read' | 'write'>> = {};
    selectedRole.read.forEach((section) => {
      next[section] = selectedRole.write.includes(section) ? 'write' : 'read';
    });
    setEditingGrants(next);
    setEditingDeliveryPermissions(selectedRole.deliveryPermissions ?? []);
  }, [selectedRole]);

  async function change(user: User, operation: 'add' | 'remove') {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/' + role + '/members', undefined, { id: user.id, operation });
      await queryClient.invalidateQueries({ queryKey: ['access-members', role] });
      setMessage(operation === 'add' ? '已授权 ' + user.name : '已取消 ' + user.name + ' 的授权');
      setRemoving(undefined);
      setPage(1);
    } catch (failure) {
      setError(getApiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function createRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const created = await request<ConfigurableRole>('/roles', undefined, {
        name: roleName.trim(),
        read: adminSections.filter((section) => grants[section]),
        write: adminSections.filter((section) => grants[section] === 'write'),
        deliveryPermissions: newDeliveryPermissions,
      });
      await roles.refetch();
      setRole(created.id);
      setPage(1);
      setCreating(false);
      setRoleName('');
      setGrants({});
      setNewDeliveryPermissions([]);
      setMessage('已创建 ' + created.label);
    } catch (error) {
      setError(getApiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function saveRolePermissions() {
    if (!selectedRole || selectedRole.id === administratorRole) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const updated = await request<ConfigurableRole>('/roles/' + encodeURIComponent(selectedRole.id), undefined, {
        read: adminSections.filter((section) => editingGrants[section]),
        write: adminSections.filter((section) => editingGrants[section] === 'write'),
        deliveryPermissions: editingDeliveryPermissions,
      });
      await roles.refetch();
      setRole(updated.id);
      setMessage('已保存 ' + updated.label + ' 的权限');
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
        }}>{(roles.data ?? [{ id: administratorRole, label: '管理员' }]).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <Button variant="outline" disabled={busy} onClick={() => setCreating(!creating)}>{creating ? '取消新建' : '新建自定义角色'}</Button>
        <UniversalLink className="after-back" to="https://miaoda.feishu.cn/" target="_blank" rel="noreferrer">妙搭应用角色管理</UniversalLink>
      </div>
      {roles.error && <p role="alert">{getApiErrorMessage(roles.error)}</p>}
      <p>{role === administratorRole ? '管理员可访问全部后台模块，并维护支持编辑的数据。' :
        '当前角色可以直接编辑后台模块权限和交付工单权限。'}</p>
      {!creating && selectedRole && (
        <div className="after-table-wrap">
          <table className="after-table">
            <thead><tr><th>后台模块</th><th>权限</th></tr></thead>
            <tbody>{adminSections.map((section) => <tr key={'edit-' + section}>
              <td>{adminSectionNames[section]}</td>
              <td><select
                disabled={busy || selectedRole.id === administratorRole}
                value={editingGrants[section] ?? ''}
                onChange={(event) => {
                  const level = event.target.value;
                  setEditingGrants({
                    ...editingGrants,
                    [section]: level === 'read' || level === 'write' ? level : undefined,
                  });
                }}
              >
                <option value="">无权限</option>
                <option value="read">查看</option>
                {editableAdminSections.includes(section) && <option value="write">查看和维护</option>}
              </select></td>
            </tr>)}</tbody>
          </table>
          {selectedRole.id !== administratorRole && (
            <table className="after-table">
              <thead><tr><th>交付工单权限</th><th>权限</th></tr></thead>
              <tbody>{DELIVERY_PERMISSIONS.map((permission) => <tr key={'edit-' + permission.code}>
                <td>{permission.label}</td>
                <td><select
                  disabled={busy || isDeliveryBuiltinRole(selectedRole.id)}
                  value={editingDeliveryPermissions.includes(permission.code) ? 'enabled' : ''}
                  onChange={(event) => {
                    setEditingDeliveryPermissions(event.target.value === 'enabled'
                      ? [...new Set([...editingDeliveryPermissions, permission.code])]
                      : editingDeliveryPermissions.filter((code) => code !== permission.code));
                  }}
                >
                  <option value="">无权限</option>
                  <option value="enabled">允许</option>
                </select></td>
              </tr>)}</tbody>
            </table>
          )}
          {selectedRole.id !== administratorRole && (
            <Button type="button" disabled={busy || (!Object.values(editingGrants).some(Boolean) && !editingDeliveryPermissions.length)} onClick={saveRolePermissions}>
              保存角色权限
            </Button>
          )}
        </div>
      )}
      {creating && <form className="permission-form" onSubmit={createRole}>
        <label htmlFor="new-role-name">角色名称</label>
        <input id="new-role-name" value={roleName} maxLength={40} onChange={(event) => setRoleName(event.target.value)} />
        <div className="after-table-wrap">
          <table className="after-table">
            <thead><tr><th>模块</th><th>权限</th></tr></thead>
            <tbody>{adminSections.map((section) => <tr key={section}>
              <td><label htmlFor={'grant-' + section}>{adminSectionNames[section]}</label></td>
              <td><select id={'grant-' + section} value={grants[section] ?? ''} onChange={(event) => {
                const level = event.target.value;
                setGrants({ ...grants, [section]: level === 'read' || level === 'write' ? level : undefined });
              }}>
                <option value="">无权限</option><option value="read">查看</option>
                {editableAdminSections.includes(section) && <option value="write">查看和维护</option>}
              </select></td>
            </tr>)}</tbody>
          </table>
          <table className="after-table">
            <thead><tr><th>交付工单权限</th><th>权限</th></tr></thead>
            <tbody>{DELIVERY_PERMISSIONS.map((permission) => <tr key={'new-' + permission.code}>
              <td><label htmlFor={'delivery-grant-' + permission.code}>{permission.label}</label></td>
              <td><select id={'delivery-grant-' + permission.code} value={newDeliveryPermissions.includes(permission.code) ? 'enabled' : ''} onChange={(event) => {
                setNewDeliveryPermissions(event.target.value === 'enabled'
                  ? [...new Set([...newDeliveryPermissions, permission.code])]
                  : newDeliveryPermissions.filter((code) => code !== permission.code));
              }}>
                <option value="">无权限</option><option value="enabled">允许</option>
              </select></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div><Button type="submit" disabled={busy || !roleName.trim() || (!Object.values(grants).some(Boolean) && !newDeliveryPermissions.length)}>保存角色</Button></div>
      </form>}
      <form className="permission-picker" onSubmit={find}>
        <label><span>搜索飞书账号</span><input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="姓名或邮箱" /></label>
        <Button type="submit" disabled={!name.trim() || busy}>搜索</Button>
      </form>
      {search.error && <p role="alert">{getApiErrorMessage(search.error)}</p>}
      {search.data && (search.data.length ? <ul className="permission-members">
        {search.data.map((user) => <li key={user.id}><span>{user.name}{user.department && ' · ' + user.department}</span>
          <Button variant="outline" disabled={busy || members.data?.users.some((member) => member.id === user.id)} onClick={async () => {
            if (role !== administratorRole || await showConfirm('确认把艾服务后台管理员权限授予 ' + user.name + '？')) void change(user, 'add');
          }}>授权</Button>
        </li>)}
      </ul> : <p>未找到匹配的账号。</p>)}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="after-error">{error}</p>}
    </section>
    <section className="after-panel">
      <h2>已授权账号</h2>
      {members.data?.incomplete && <p role="status">妙搭返回的成员资料不完整，请刷新或在妙搭角色管理中核对。</p>}
      {members.isPending ? <p role="status">正在读取成员…</p> :
        members.error ? <p role="alert">{getApiErrorMessage(members.error)}</p> :
        members.data.users.length ? <ul className="permission-members">{members.data.users.map((user) =>
          <li key={user.id}><span>{user.name}{user.department && ' · ' + user.department}</span>
            {removing === user.id ? <div>
              <Button variant="ghost" disabled={busy} onClick={() => setRemoving(undefined)}>取消</Button>
              <Button variant="destructive" disabled={busy} onClick={() => change(user, 'remove')}>确认取消授权</Button>
            </div> : <Button variant="ghost" disabled={busy} onClick={() => setRemoving(user.id)}>取消授权</Button>}
          </li>)}</ul> : !members.data.incomplete && <p>{page === 1 ? '当前角色暂无直接授权的账号。' : '本页暂无已授权账号。'}</p>}
      <div className="after-pagination">
        {page > 1 && <Button variant="outline" onClick={() => setPage(page - 1)}>上一页</Button>}
        {members.data?.hasMore && <Button variant="outline" onClick={() => setPage(page + 1)}>下一页</Button>}
      </div>
    </section>
  </div>;
}
