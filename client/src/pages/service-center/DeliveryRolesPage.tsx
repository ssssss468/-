import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { showConfirm } from '@lark-apaas/client-toolkit';
import { toast } from 'sonner';
import { Pencil, Plus, Search, Trash2, UsersRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  changeDeliveryRoleMember,
  createDeliveryRole,
  deleteDeliveryRole,
  deliveryPermissionLabelMap,
  fetchDeliveryPermissionCatalog,
  fetchDeliveryRoles,
  groupDeliveryPermissions,
  searchInternalStaff,
  updateDeliveryRole,
  type DeliveryRole,
  type DeliveryRoleUpdatePayload,
} from './delivery-permissions-api';

export default function DeliveryRolesPage() {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRemark, setNewRemark] = useState('');
  const [editRoleId, setEditRoleId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRemark, setEditRemark] = useState('');
  const [editCodes, setEditCodes] = useState<string[]>([]);
  const [membersRoleId, setMembersRoleId] = useState<string | null>(null);
  const [staffQuery, setStaffQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  const roles = useQuery({
    queryKey: ['delivery-roles'],
    queryFn: fetchDeliveryRoles,
    retry: false,
  });
  const catalog = useQuery({
    queryKey: ['delivery-permission-catalog'],
    queryFn: fetchDeliveryPermissionCatalog,
    retry: false,
  });

  const roleList: DeliveryRole[] = roles.data ?? [];
  const catalogList = catalog.data ?? [];
  const groups = useMemo(() => groupDeliveryPermissions(catalogList), [catalogList]);
  const labelByCode = useMemo(() => deliveryPermissionLabelMap(catalogList), [catalogList]);

  const editRole = roleList.find((role) => role.id === editRoleId) ?? null;
  const membersRole = roleList.find((role) => role.id === membersRoleId) ?? null;

  const staffSearch = useQuery({
    queryKey: ['delivery-internal-staff', submittedQuery],
    queryFn: () => searchInternalStaff(submittedQuery),
    enabled: submittedQuery.trim().length > 0,
    retry: false,
  });

  const refreshRoles = () => queryClient.invalidateQueries({ queryKey: ['delivery-roles'] });

  const createMutation = useMutation({
    mutationFn: createDeliveryRole,
    retry: false,
    onSuccess: () => {
      void refreshRoles();
      setCreating(false);
      setNewName('');
      setNewRemark('');
      toast.success('已创建角色');
    },
    onError: (error) => toast.error(getApiErrorMessage(error, '创建角色失败')),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { id: string; body: DeliveryRoleUpdatePayload }) =>
      updateDeliveryRole(payload.id, payload.body),
    retry: false,
    onSuccess: () => {
      void refreshRoles();
      setEditRoleId(null);
      toast.success('已保存角色');
    },
    onError: (error) => toast.error(getApiErrorMessage(error, '保存角色失败')),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDeliveryRole,
    retry: false,
    onSuccess: () => {
      void refreshRoles();
      toast.success('已删除角色');
    },
    onError: (error) => toast.error(getApiErrorMessage(error, '删除角色失败')),
  });

  const memberMutation = useMutation({
    mutationFn: changeDeliveryRoleMember,
    retry: false,
    onSuccess: (_data, variables) => {
      void refreshRoles();
      toast.success(variables.operation === 'add' ? '已添加成员' : '已移除成员');
    },
    onError: (error) => toast.error(getApiErrorMessage(error, '成员操作失败')),
  });

  function openCreate() {
    setNewName('');
    setNewRemark('');
    setCreating(true);
  }

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim()) return;
    createMutation.mutate({ name: newName.trim(), remark: newRemark.trim() });
  }

  function openEdit(role: DeliveryRole) {
    setEditRoleId(role.id);
    setEditName(role.name);
    setEditRemark(role.remark);
    setEditCodes([...role.permissionCodes]);
  }

  function toggleEditCode(code: string, checked: boolean) {
    setEditCodes((previous) =>
      checked
        ? previous.includes(code) ? previous : [...previous, code]
        : previous.filter((item) => item !== code),
    );
  }

  function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editRole || !editName.trim()) return;
    updateMutation.mutate({
      id: editRole.id,
      body: { name: editName.trim(), remark: editRemark.trim(), permissionCodes: editCodes },
    });
  }

  async function confirmDelete(role: DeliveryRole) {
    if (role.builtin) return;
    const confirmed = await showConfirm(`确认删除角色「${role.name}」？删除后该角色成员将失去对应权限。`);
    if (confirmed) deleteMutation.mutate(role.id);
  }

  function openMembers(role: DeliveryRole) {
    setMembersRoleId(role.id);
    setStaffQuery('');
    setSubmittedQuery('');
  }

  function closeMembers() {
    setMembersRoleId(null);
    setStaffQuery('');
    setSubmittedQuery('');
  }

  function submitStaffSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittedQuery(staffQuery.trim());
  }

  function addMember(roleId: string, staffId: string) {
    memberMutation.mutate({ roleId, staffId, operation: 'add' });
  }

  function removeMember(roleId: string, staffId: string) {
    memberMutation.mutate({ roleId, staffId, operation: 'remove' });
  }

  return (
    <div className="grid gap-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">角色管理</h1>
          <p className="text-sm text-muted-foreground">管理交付模块角色、成员与权限点。</p>
        </div>
        <Button onClick={openCreate}>
          <Plus />
          新建角色
        </Button>
      </header>

      {roles.isPending ? (
        <div className="grid gap-2 rounded-lg border p-4" aria-busy="true">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-4">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-5 flex-1" />
              <Skeleton className="h-5 w-14" />
            </div>
          ))}
        </div>
      ) : roles.error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 p-4 text-sm">
          <span className="text-destructive">{getApiErrorMessage(roles.error, '角色列表读取失败')}</span>
          <Button variant="outline" size="sm" onClick={() => roles.refetch()}>重试</Button>
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>编码</TableHead>
                <TableHead>内置标记</TableHead>
                <TableHead>备注</TableHead>
                <TableHead>权限点摘要</TableHead>
                <TableHead>成员数</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roleList.length ? roleList.map((role) => {
                const summary = role.permissionCodes
                  .map((code) => labelByCode.get(code) ?? code)
                  .join('，');
                return (
                  <TableRow key={role.id}>
                    <TableCell className="font-medium">{role.name}</TableCell>
                    <TableCell className="text-muted-foreground">{role.code}</TableCell>
                    <TableCell>
                      <Badge variant={role.builtin ? 'secondary' : 'outline'}>
                        {role.builtin ? '内置' : '自定义'}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-56 truncate" title={role.remark || undefined}>
                      {role.remark || '—'}
                    </TableCell>
                    <TableCell className="max-w-80 whitespace-normal">
                      {summary || '—'}
                    </TableCell>
                    <TableCell>{role.members.length}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={memberMutation.isPending}
                          aria-label={`编辑成员：${role.name}`}
                          onClick={() => openMembers(role)}
                        >
                          <UsersRound />
                          编辑成员
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`编辑角色：${role.name}`}
                          onClick={() => openEdit(role)}
                        >
                          <Pencil />
                          编辑
                        </Button>
                        {role.builtin ? (
                          <span title="内置角色不可删除">
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled
                              aria-label={`内置角色不可删除：${role.name}`}
                            >
                              <Trash2 />
                              删除
                            </Button>
                          </span>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={deleteMutation.isPending}
                            aria-label={`删除角色：${role.name}`}
                            onClick={() => void confirmDelete(role)}
                          >
                            <Trash2 />
                            删除
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              }) : (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    暂无角色，点击「新建角色」创建。
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={creating} onOpenChange={(open) => { if (!open) setCreating(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新建角色</DialogTitle>
            <DialogDescription>创建后可继续为角色配置权限点和成员。</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={submitCreate}>
            <div className="grid gap-2">
              <Label htmlFor="new-role-name">角色名称</Label>
              <Input
                id="new-role-name"
                value={newName}
                maxLength={40}
                placeholder="请输入角色名称"
                onChange={(event) => setNewName(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-role-remark">备注</Label>
              <Input
                id="new-role-remark"
                value={newRemark}
                maxLength={200}
                placeholder="选填，说明角色用途"
                onChange={(event) => setNewRemark(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreating(false)}>取消</Button>
              <Button type="submit" disabled={!newName.trim() || createMutation.isPending}>创建</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editRole !== null} onOpenChange={(open) => { if (!open) setEditRoleId(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>编辑角色</DialogTitle>
            <DialogDescription>修改角色名称、备注及权限点。</DialogDescription>
          </DialogHeader>
          {editRole && (
            <form className="grid gap-4" onSubmit={submitEdit}>
              <div className="grid gap-2">
                <Label htmlFor="edit-role-name">角色名称</Label>
                <Input
                  id="edit-role-name"
                  value={editName}
                  maxLength={40}
                  onChange={(event) => setEditName(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-role-remark">备注</Label>
                <Input
                  id="edit-role-remark"
                  value={editRemark}
                  maxLength={200}
                  onChange={(event) => setEditRemark(event.target.value)}
                />
              </div>
              <div className="grid gap-3">
                <p className="text-sm font-medium">权限点</p>
                {catalog.isPending ? (
                  <div className="grid gap-2">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : catalog.error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {getApiErrorMessage(catalog.error, '权限目录读取失败')}
                  </p>
                ) : groups.map((group) => (
                  <fieldset key={group.group} className="grid gap-2 rounded-md border p-3">
                    <legend className="px-1 text-sm font-medium">{group.group}</legend>
                    {group.items.map((item) => (
                      <label
                        key={item.code}
                        htmlFor={`edit-perm-${item.code}`}
                        className="flex items-start gap-2 text-sm"
                      >
                        <Checkbox
                          id={`edit-perm-${item.code}`}
                          className="mt-0.5"
                          checked={editCodes.includes(item.code)}
                          onCheckedChange={(checked) => toggleEditCode(item.code, checked === true)}
                        />
                        <span>
                          <span className="font-medium">{item.label}</span>
                          <span className="block text-xs text-muted-foreground">{item.description}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditRoleId(null)}>取消</Button>
                <Button type="submit" disabled={!editName.trim() || updateMutation.isPending}>保存</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={membersRole !== null} onOpenChange={(open) => { if (!open) closeMembers(); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>成员管理{membersRole ? ` · ${membersRole.name}` : ''}</DialogTitle>
            <DialogDescription>移除现有成员，或搜索内部人员添加为角色成员。</DialogDescription>
          </DialogHeader>
          {membersRole && (
            <div className="grid gap-5">
              <section className="grid gap-2">
                <h3 className="text-sm font-medium">当前成员（{membersRole.members.length}）</h3>
                {membersRole.members.length ? (
                  <ul className="grid max-h-60 gap-2 overflow-y-auto">
                    {membersRole.members.map((member) => (
                      <li
                        key={member.staffId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                      >
                        <span>
                          <strong>{member.name}</strong>
                          <span className="ml-2 text-muted-foreground">
                            {member.staffNo}{member.phone ? ` · ${member.phone}` : ''}
                          </span>
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={memberMutation.isPending}
                          aria-label={`移除成员：${member.name}`}
                          onClick={() => removeMember(membersRole.id, member.staffId)}
                        >
                          移除
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">该角色暂无成员。</p>
                )}
              </section>
              <section className="grid gap-2">
                <h3 className="text-sm font-medium">添加成员</h3>
                <form className="flex gap-2" onSubmit={submitStaffSearch}>
                  <Input
                    value={staffQuery}
                    maxLength={60}
                    placeholder="输入姓名搜索内部人员"
                    aria-label="搜索内部人员"
                    onChange={(event) => setStaffQuery(event.target.value)}
                  />
                  <Button type="submit" variant="outline" disabled={!staffQuery.trim()}>
                    <Search />
                    搜索
                  </Button>
                </form>
                {staffSearch.isFetching && (
                  <div className="grid gap-2">
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-11 w-full" />
                  </div>
                )}
                {staffSearch.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {getApiErrorMessage(staffSearch.error, '人员搜索失败')}
                  </p>
                )}
                {!staffSearch.isFetching && staffSearch.data && (staffSearch.data.length ? (
                  <ul className="grid max-h-60 gap-2 overflow-y-auto">
                    {staffSearch.data.map((staff) => {
                      const exists = membersRole.members.some((member) => member.staffId === staff.staffId);
                      return (
                        <li
                          key={staff.staffId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                        >
                          <span>
                            <strong>{staff.name}</strong>
                            <span className="ml-2 text-muted-foreground">
                              {staff.staffNo}{staff.phone ? ` · ${staff.phone}` : ''}
                              {staff.providerName ? ` · ${staff.providerName}` : ''}
                            </span>
                          </span>
                          <Button
                            size="sm"
                            disabled={exists || memberMutation.isPending}
                            aria-label={exists ? `已添加成员：${staff.name}` : `添加成员：${staff.name}`}
                            onClick={() => addMember(membersRole.id, staff.staffId)}
                          >
                            {exists ? '已添加' : '添加'}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">未找到匹配的内部人员。</p>
                ))}
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
