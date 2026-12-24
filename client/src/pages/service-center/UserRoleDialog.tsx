import { useEffect, useState } from 'react';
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
import { Skeleton } from '@/components/ui/skeleton';
import type {
  AdminUserAssignment,
  ConfigurableRole,
} from '../../../../shared/admin-access';

interface UserRoleDialogProps {
  user: AdminUserAssignment | null;
  roles: ConfigurableRole[];
  rolesLoading: boolean;
  pending: boolean;
  onClose: () => void;
  onSave: (roleIds: string[]) => void;
}

export default function UserRoleDialog({
  user,
  roles,
  rolesLoading,
  pending,
  onClose,
  onSave,
}: UserRoleDialogProps) {
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    setSelected(user?.roleIds ?? []);
  }, [user]);

  const toggle = (roleId: string) => {
    setSelected((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    );
  };

  return <Dialog open={Boolean(user)} onOpenChange={(open) => {
    if (!open) onClose();
  }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>分配角色</DialogTitle>
        <DialogDescription>
          {user
            ? `${user.name}${user.department ? ' · ' + user.department : ''} 可同时拥有多个角色，权限按所有角色合并生效。`
            : ''}
        </DialogDescription>
      </DialogHeader>
      {rolesLoading ? <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-md" />
        ))}
      </div> : roles.length ? <div className="grid gap-2 sm:grid-cols-2">
        {roles.map((role) => <div
          key={role.id}
          className="flex items-center gap-2 rounded-md border p-3 text-sm"
        >
          <Checkbox
            id={'role-option-' + role.id}
            checked={selected.includes(role.id)}
            onCheckedChange={() => toggle(role.id)}
            aria-label={`选择角色 ${role.label}`}
          />
          <label htmlFor={'role-option-' + role.id} className="flex-1 cursor-pointer">
            {role.label}
          </label>
        </div>)}
      </div> : <p className="py-4 text-sm text-muted-foreground">暂无可分配角色。</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          取消
        </Button>
        <Button
          type="button"
          disabled={pending || rolesLoading || selected.length === 0}
          onClick={() => onSave(selected)}
        >
          {pending ? '保存中…' : '保存角色'}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
