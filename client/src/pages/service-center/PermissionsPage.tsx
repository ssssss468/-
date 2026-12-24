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
  type AdminUserAssignment,
  type AdminUserAssignmentList,
  type ConfigurableRole,
} from '../../../../shared/admin-access';
import { DELIVERY_PERMISSIONS } from '../../../../shared/delivery-source/permissions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { showConfirm } from '@lark-apaas/client-toolkit';
import UserRoleDialog from './UserRoleDialog';
import PermissionAuditLogPanel from './PermissionAuditLogPanel';
import './after-sales.css';

const api = '/api/service-center/permissions';

async function request<T>(
  path: string,
  params?: object,
  data?: object,
  method: 'GET' | 'POST' | 'DELETE' = data ? 'POST' : 'GET',
): Promise<T> {
  const response = await axiosForBackend({ url: api + path, params, data, method });
  if (response.status >= 400) throw Object.assign(new Error('权限配置暂不可用。'), { response });
  return response.data;
}

function RoleTags({
  roleIds,
  roles,
}: {
  roleIds: string[];
  roles: ConfigurableRole[];
}) {
  if (!roleIds.length) return <span className="permission-muted">未分配角色</span>;
  return <span className="permission-role-tags">
    {roleIds.map((roleId) => {
      const label = roles.find((role) => role.id === roleId)?.label ?? roleId;
      return <span key={roleId} className="after-status">{label}</span>;
    })}
  </span>;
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
  const [editingUser, setEditingUser] = useState<AdminUserAssignment | null>(null);
  const members = useQuery({
    queryKey: ['access-assignments', page],
    queryFn: () => request<AdminUserAssignmentList>('/assignments', { page }),
    retry: false,
  });
  const search = useQuery({
    queryKey: ['access-search', query],
    queryFn: () => request<AdminUserAssignment[]>('/users', { query }),
    enabled: !!query,
    retry: false,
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
      await queryClient.invalidateQueries({ queryKey: ['access-audit-logs'] });
      setRole(created.id);
      setPage(1);
      setCreating(false);
      setRoleName('');
      setGrants({});
      setNewDeliveryPermissions([]);
      setMessage('已创建 ' + created.label);
    } catch (failure) {
      setError(getApiErrorMessage(failure));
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
      await queryClient.invalidateQueries({ queryKey: ['access-assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['access-audit-logs'] });
      setRole(updated.id);
      setMessage('已保存 ' + updated.label + ' 的权限');
    } catch (failure) {
      setError(getApiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function saveUserRoles(roleIds: string[]) {
    if (!editingUser) return;
    const user = editingUser;
    const wasAdmin = user.roleIds.includes(administratorRole);
    const willAdmin = roleIds.includes(administratorRole);
    if (wasAdmin !== willAdmin) {
      const confirmed = await showConfirm(willAdmin
        ? '确认把管理员角色授予 ' + user.name + '？'
        : '确认取消 ' + user.name + ' 的管理员角色？');
      if (!confirmed) return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/assignments', undefined, { id: user.id, roleIds });
      await queryClient.invalidateQueries({ queryKey: ['access-assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['access-search', query] });
      await queryClient.invalidateQueries({ queryKey: ['access-audit-logs'] });
      setEditingUser(null);
      setMessage('已更新 ' + user.name + ' 的角色');
    } catch (failure) {
      setError(getApiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function removeUser(user: AdminUserAssignment) {
    if (!(await showConfirm('确认移除 ' + user.name + ' 的全部角色？移除后该账号将失去对应权限。'))) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/assignments/' + encodeURIComponent(user.id), undefined, undefined, 'DELETE');
      await queryClient.invalidateQueries({ queryKey: ['access-assignments'] });
      await queryClient.invalidateQueries({ queryKey: ['access-search', query] });
      await queryClient.invalidateQueries({ queryKey: ['access-audit-logs'] });
      setPage(1);
      setMessage('已移除 ' + user.name);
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
      <h2>角色与权限</h2>
      <div className="permission-picker">
        <label><span>角色</span><select disabled={busy} value={role} onChange={(event) => {
          setRole(event.target.value); setPage(1); setMessage(''); setError('');
        }}>{(roles.data ?? [{ id: administratorRole, label: '管理员' }]).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <Button variant="outline" disabled={busy} onClick={() => setCreating(!creating)}>{creating ? '取消新建' : '新建自定义角色'}</Button>
      </div>
      {roles.error && <p role="alert">{getApiErrorMessage(roles.error)}</p>}
      <p>{role === administratorRole ? '管理员可访问全部后台模块，并维护支持编辑的数据。' :
        '为当前角色配置后台模块和交付工单权限；保存后，所有拥有该角色的使用人都会按新权限生效。'}</p>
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
    </section>
    <section className="after-panel permission-form">
      <h2>使用人与角色</h2>
      <p className="permission-hint">先在上方创建角色并配置权限，再在这里新增使用人并分配一个或多个角色；使用人的权限按所有角色合并生效。</p>
      <form className="permission-picker" onSubmit={find}>
        <label><span>搜索飞书账号</span><Input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="姓名或邮箱" /></label>
        <Button type="submit" disabled={!name.trim() || busy}>搜索</Button>
      </form>
      {search.error && <p role="alert">{getApiErrorMessage(search.error)}</p>}
      {search.isFetching && <p role="status" className="permission-muted">正在搜索账号…</p>}
      {search.data && (search.data.length ? <ul className="permission-members">
        {search.data.map((user) => <li key={user.id}>
          <span>{user.name}{user.department && ' · ' + user.department}</span>
          <div className="permission-user-actions">
            <RoleTags roleIds={user.roleIds} roles={roles.data ?? []} />
            <Button variant="outline" disabled={busy || roles.isPending} onClick={() => setEditingUser(user)}>
              {user.roleIds.length ? '调整角色' : '添加使用人'}
            </Button>
          </div>
        </li>)}
      </ul> : <p>未找到匹配的账号。</p>)}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="after-error">{error}</p>}
      <div className="permission-section-head">
        <h3>已有使用人</h3>
        {members.data && <span className="permission-summary">共 {members.data.total} 位</span>}
      </div>
      {members.data?.incomplete && <p role="status">部分角色的成员较多，当前使用人列表可能不完整，请在妙搭角色管理中核对。</p>}
      {members.isPending ? <div className="grid gap-2" aria-label="正在读取使用人">
        {Array.from({ length: 5 }).map((_, index) => <div key={index} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-8 w-20" />
        </div>)}
      </div> : members.error ? <p role="alert">{getApiErrorMessage(members.error)}</p> : members.data.users.length ? (
        <div className="after-table-wrap">
          <table className="after-table">
            <thead><tr><th>使用人</th><th>所属角色</th><th>操作</th></tr></thead>
            <tbody>{members.data.users.map((user) => <tr key={user.id}>
              <td>{user.name}{user.department && <span className="permission-sub"> · {user.department}</span>}</td>
              <td><RoleTags roleIds={user.roleIds} roles={roles.data ?? []} /></td>
              <td><div className="permission-user-actions">
                <Button variant="outline" disabled={busy || roles.isPending} onClick={() => setEditingUser(user)}>调整角色</Button>
                <Button variant="ghost" disabled={busy} onClick={() => { void removeUser(user); }}>移除</Button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : <p className="permission-empty">{page === 1 ? '还没有使用人，请先搜索飞书账号并分配角色。' : '本页暂无使用人。'}</p>}
      <div className="after-pagination">
        {page > 1 && <Button variant="outline" onClick={() => setPage(page - 1)}>上一页</Button>}
        {members.data?.hasMore && <Button variant="outline" onClick={() => setPage(page + 1)}>下一页</Button>}
      </div>
    </section>
    <PermissionAuditLogPanel />
    <UserRoleDialog
      user={editingUser}
      roles={roles.data ?? []}
      rolesLoading={roles.isPending}
      pending={busy}
      onClose={() => { if (!busy) setEditingUser(null); }}
      onSave={(roleIds) => { void saveUserRoles(roleIds); }}
    />
  </div>;
}
