import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import {
  fetchDeliveryPermissionCatalog,
  fetchDeliveryRoles,
  groupDeliveryPermissions,
  updateDeliveryRole,
  type DeliveryRole,
} from './delivery-permissions-api';

interface DraftCodes {
  roleId: string;
  codes: string[];
}

interface SavePayload {
  id: string;
  name: string;
  remark: string;
  permissionCodes: string[];
}

function sameCodes(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((code) => rightSet.has(code));
}

export default function DeliveryPermissionsPage() {
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftCodes | null>(null);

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
  const activeCodes: string[] = draft && selectedRole && draft.roleId === selectedRole.id
    ? draft.codes
    : selectedRole?.permissionCodes ?? [];
  const hasChanges = selectedRole !== null && !sameCodes(activeCodes, selectedRole.permissionCodes);

  const saveMutation = useMutation({
    mutationFn: (payload: SavePayload) =>
      updateDeliveryRole(payload.id, {
        name: payload.name,
        remark: payload.remark,
        permissionCodes: payload.permissionCodes,
      }),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['delivery-roles'] });
      setDraft(null);
      toast.success('已保存权限配置');
    },
    onError: (error) => toast.error(getApiErrorMessage(error, '保存权限失败')),
  });

  function selectRole(roleId: string) {
    setSelectedRoleId(roleId);
    setDraft(null);
  }

  function toggleCode(code: string, checked: boolean) {
    if (!selectedRole) return;
    setDraft({
      roleId: selectedRole.id,
      codes: checked
        ? activeCodes.includes(code) ? activeCodes : [...activeCodes, code]
        : activeCodes.filter((item) => item !== code),
    });
  }

  function save() {
    if (!selectedRole) return;
    saveMutation.mutate({
      id: selectedRole.id,
      name: selectedRole.name,
      remark: selectedRole.remark,
      permissionCodes: activeCodes,
    });
  }

  return (
    <div className="grid gap-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">权限管理（交付）</h1>
          <p className="text-sm text-muted-foreground">选择角色并勾选交付模块权限点，保存后立即生效。</p>
        </div>
        <Button
          disabled={!selectedRole || !hasChanges || saveMutation.isPending}
          onClick={save}
        >
          <ShieldCheck />
          保存
        </Button>
      </header>

      {roles.isPending ? (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]" aria-busy="true">
          <div className="grid content-start gap-2 rounded-lg border p-3">
            <Skeleton className="h-5 w-16" />
            {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-9 w-full" />)}
          </div>
          <div className="grid content-start gap-3 rounded-lg border p-4">
            <Skeleton className="h-6 w-40" />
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
            <h2 className="px-1 text-sm font-medium text-muted-foreground">角色</h2>
            {roleList.length ? (
              <ul className="grid gap-1">
                {roleList.map((role) => (
                  <li key={role.id}>
                    <Button
                      variant={selectedRole?.id === role.id ? 'secondary' : 'ghost'}
                      className={cn(
                        'h-auto w-full justify-start gap-2 py-2 text-left',
                        selectedRole?.id === role.id && 'border-primary/40',
                      )}
                      aria-pressed={selectedRole?.id === role.id}
                      onClick={() => selectRole(role.id)}
                    >
                      <span className="flex-1 truncate">{role.name}</span>
                      {role.builtin && <Badge variant="outline">内置</Badge>}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-1 text-sm text-muted-foreground">暂无角色。</p>
            )}
          </aside>

          <section className="grid content-start gap-4 rounded-lg border p-4">
            {selectedRole ? (
              <>
                <div className="grid gap-1">
                  <h2 className="text-base font-semibold">{selectedRole.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedRole.code}{selectedRole.remark ? ` · ${selectedRole.remark}` : ''}
                  </p>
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
                            onCheckedChange={(checked) => toggleCode(item.code, checked === true)}
                          />
                          <span>
                            <span className="font-medium">{item.label}</span>
                            <span className="block text-xs text-muted-foreground">{item.description}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">暂无可配置的权限点。</p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">请选择左侧角色。</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
