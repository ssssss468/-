import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { showConfirm } from '@lark-apaas/client-toolkit';
import { toast } from 'sonner';
import { Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import {
  changeDeliveryRoleMember,
  createDeliveryRole,
  deleteDeliveryRole,
  fetchDeliveryPermissionCatalog,
  fetchDeliveryRoles,
  groupDeliveryPermissions,
  searchInternalStaff,
  updateDeliveryRole,
  type DeliveryRole,
  type DeliveryRoleUpdatePayload,
} from './delivery-permissions-api';

interface DraftCodes {
  roleId: string;
  codes: string[];
}

interface DraftInfo {
  roleId: string;
  name: string;
  remark: string;
}

function sameCodes(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((code) => rightSet.has(code));
}

export default function PermissionAdminPage() {
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [draftCodes, setDraftCodes] = useState<DraftCodes | null>(null);
  const [draftInfo, setDraftInfo] = useState<DraftInfo | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRemark, setNewRemark] = useState('');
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
  const selectedRole: DeliveryRole | null =
    roleList.find((role) => role.id === selectedRoleId) ?? roleList[0] ?? null;

  const activeCodes: string[] =
    draftCodes && selectedRole && draftCodes.roleId === selectedRole.id
      ? draftCodes.codes
      : selectedRole?.permissionCodes ?? [];
  const hasCodeChanges =
    selectedRole !== null && !sameCodes(activeCodes, selectedRole.permissionCodes);

  const activeName =
    draftInfo && selectedRole && draftInfo.roleId === selectedRole.id
      ? draftInfo.name
      : selectedRole?.name ?? '';
  const activeRemark =
    draftInfo && selectedRole && draftInfo.roleId === selectedRole.id
      ? draftInfo.remark
      : selectedRole?.remark ?? '';
  const hasInfoChanges =
    selectedRole !== null &&
    (activeRemark.trim() !== selectedRole.remark ||
      (!selectedRole.builtin && activeName.trim() !== selectedRole.name));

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
      setDraftCodes(null);
      setDraftInfo(null);
      toast.success('已保存角色');
    },
    onError: (error) => toast.error(getApiErrorMessage(error, '保存角色失败')),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDeliveryRole,
    retry: false,
    onSuccess: () => {
      void refreshRoles();
      setSelectedRoleId(null);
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

  function selectRole(roleId: string) {
    setSelectedRoleId(roleId);
    setDraftCodes(null);
    setDraftInfo(null);
    setStaffQuery('');
    setSubmittedQuery('');
  }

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

  function updateInfo(patch: Partial<DraftInfo>) {
    if (!selectedRole) return;
    setDraftInfo({
      roleId: selectedRole.id,
      name: activeName,
      remark: activeRemark,
      ...patch,
    });
  }

  function saveInfo() {
    if (!selectedRole || !hasInfoChanges) return;
    updateMutation.mutate({
      id: selectedRole.id,
      body: {
        name: selectedRole.builtin ? selectedRole.name : activeName.trim() || selectedRole.name,
        remark: activeRemark.trim(),
        permissionCodes: selectedRole.permissionCodes,
      },
    });
  }

  function toggleCode(code: string, checked: boolean) {
    if (!selectedRole) return;
    setDraftCodes({
      roleId: selectedRole.id,
      codes: checked
        ? activeCodes.includes(code) ? activeCodes : [...activeCodes, code]
        : activeCodes.filter((item) => item !== code),
    });
  }

  function saveCodes() {
    if (!selectedRole || !hasCodeChanges) return;
    updateMutation.mutate({
      id: selectedRole.id,
      body: {
        name: selectedRole.name,
        remark: selectedRole.remark,
        permissionCodes: activeCodes,
      },
    });
  }

  async function confirmDelete(role: DeliveryRole) {
    if (role.builtin) return;
    const confirmed = await showConfirm(`确认删除角色「${role.name}」？删除后该角色成员将失去对应权限。`);
    if (confirmed) deleteMutation.mutate(role.id);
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
      <header className="grid gap-1">
        <h1 className="text-xl font-semibold">权限管理</h1>
        <p className="text-sm text-muted-foreground">
          内置角色：管理员、施工组、调试主管、调试人员；新建自定义角色后可勾选权限点并添加成员。
        </p>
      </header>

      {roles.isPending ? (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]" aria-busy="true">
          <div className="grid content-start gap-2 rounded-lg border p-3">
            <Skeleton className="h-5 w-16" />
            {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-9 w-full" />)}
          </div>
          <div className="grid content-start gap-3 rounded-lg border p-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
      ) : roles.error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 p-4 text-sm">
          <span className="text-destructive">{getApiErrorMessage(roles.error, '角色列表读取失败')}</span>
          <Button variant="outline" size="sm" onClick={() => roles.refetch()}>重试</Button>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          <aside className="grid content-start gap-2 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-sm font-medium text-muted-foreground">角色</h2>
              <Button variant="outline" size="sm" onClick={openCreate}>
                <Plus />
                新建角色
              </Button>
            </div>
            {roleList.length ? (
              <ul className="grid gap-1">
                {roleList.map((role) => (
                  <li key={role.id} className="flex items-center gap-1">
                    <Button
                      variant={selectedRole?.id === role.id ? 'secondary' : 'ghost'}
                      className={cn(
                        'h-auto min-w-0 flex-1 justify-start gap-2 py-2 text-left',
                        selectedRole?.id === role.id && 'border-primary/40',
                      )}
                      aria-pressed={selectedRole?.id === role.id}
                      onClick={() => selectRole(role.id)}
                    >
                      <span className="flex-1 truncate">{role.name}</span>
                      {role.builtin && <Badge variant="outline">内置</Badge>}
                    </Button>
                    {!role.builtin && (
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={deleteMutation.isPending}
                        aria-label={`删除角色：${role.name}`}
                        onClick={() => void confirmDelete(role)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-1 text-sm text-muted-foreground">暂无角色，点击「新建角色」创建。</p>
            )}
          </aside>

          <section className="grid content-start gap-4 rounded-lg border p-4">
            {selectedRole ? (
              <>
                <div className="grid gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedRole.builtin ? (
                      <>
                        <h2 className="text-base font-semibold">{selectedRole.name}</h2>
                        <Badge variant="secondary">内置</Badge>
                      </>
                    ) : (
                      <div className="grid flex-1 gap-2 sm:max-w-xs">
                        <Label htmlFor="role-name">角色名称</Label>
                        <Input
                          id="role-name"
                          value={activeName}
                          maxLength={40}
                          onChange={(event) => updateInfo({ name: event.target.value })}
                        />
                      </div>
                    )}
                  </div>
                  <div className="grid gap-2 sm:max-w-md">
                    <Label htmlFor="role-remark">备注</Label>
                    <Input
                      id="role-remark"
                      value={activeRemark}
                      maxLength={200}
                      placeholder="选填，说明角色用途"
                      onChange={(event) => updateInfo({ remark: event.target.value })}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      disabled={!hasInfoChanges || updateMutation.isPending}
                      onClick={saveInfo}
                    >
                      保存角色信息
                    </Button>
                    {hasInfoChanges && (
                      <span className="text-xs text-muted-foreground">角色信息有未保存的修改</span>
                    )}
                  </div>
                </div>

                <Tabs defaultValue="permissions" className="gap-3">
                  <TabsList>
                    <TabsTrigger value="permissions">权限点</TabsTrigger>
                    <TabsTrigger value="members">成员</TabsTrigger>
                  </TabsList>

                  <TabsContent value="permissions" className="grid gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-muted-foreground">
                        {hasCodeChanges ? '权限点有未保存的修改' : '已勾选当前角色的权限点'}
                      </span>
                      <Button
                        disabled={!hasCodeChanges || updateMutation.isPending}
                        onClick={saveCodes}
                      >
                        <ShieldCheck />
                        保存权限点
                      </Button>
                    </div>
                    {catalog.isPending ? (
                      <div className="grid gap-2">
                        <Skeleton className="h-20 w-full" />
                        <Skeleton className="h-20 w-full" />
                      </div>
                    ) : catalog.error ? (
                      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
                        <span className="text-destructive">
                          {getApiErrorMessage(catalog.error, '权限目录读取失败')}
                        </span>
                        <Button variant="outline" size="sm" onClick={() => catalog.refetch()}>重试</Button>
                      </div>
                    ) : groups.length ? (
                      groups.map((group) => (
                        <fieldset key={group.group} className="grid gap-2 rounded-md border p-3">
                          <legend className="px-1 text-sm font-medium">{group.group}</legend>
                          {group.items.map((item) => (
                            <label
                              key={item.code}
                              htmlFor={`role-perm-${item.code}`}
                              className="flex items-start gap-2 text-sm"
                            >
                              <Checkbox
                                id={`role-perm-${item.code}`}
                                className="mt-0.5"
                                checked={activeCodes.includes(item.code)}
                                onCheckedChange={(checked) =>
                                  toggleCode(item.code, checked === true)
                                }
                              />
                              <span>
                                <span className="font-medium">{item.label}</span>
                                <span className="block text-xs text-muted-foreground">
                                  {item.description}
                                </span>
                              </span>
                            </label>
                          ))}
                        </fieldset>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">暂无可配置的权限点。</p>
                    )}
                  </TabsContent>

                  <TabsContent value="members" className="grid gap-5">
                    <section className="grid gap-2">
                      <h3 className="text-sm font-medium">当前成员（{selectedRole.members.length}）</h3>
                      {selectedRole.members.length ? (
                        <ul className="grid max-h-60 gap-2 overflow-y-auto">
                          {selectedRole.members.map((member) => (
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
                                onClick={() => removeMember(selectedRole.id, member.staffId)}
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
                            const exists = selectedRole.members.some(
                              (member) => member.staffId === staff.staffId,
                            );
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
                                  aria-label={
                                    exists ? `已添加成员：${staff.name}` : `添加成员：${staff.name}`
                                  }
                                  onClick={() => addMember(selectedRole.id, staff.staffId)}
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
                  </TabsContent>
                </Tabs>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">请选择左侧角色。</p>
            )}
          </section>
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
    </div>
  );
}
