import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Search } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { toast } from 'sonner';

import { addMembers, searchMembers, type RoleInfo } from '@client/src/delivery/legacy/api/settings';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import { Checkbox } from '@client/src/delivery/legacy/components/ui/checkbox';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';

import AccessDenied from './AccessDenied';
import { getSettingsErrorMessage, isPermissionDenied, readI18nText } from './helpers';

interface AddMembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleInfo | null;
}

const AddMembersDialog = ({ open, onOpenChange, role }: AddMembersDialogProps) => {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) {
      setKeyword('');
      setQuery('');
      setSelectedIds([]);
    }
  }, [open]);

  const { data, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['role-search', query],
    queryFn: () => searchMembers(query),
    enabled: open && query.trim() !== '',
    retry: false,
  });

  const addMutation = useMutation({
    mutationFn: (payload: { bizID: string; userIds: string[] }) =>
      addMembers(payload.bizID, payload.userIds),
    retry: false,
    onSuccess: () => {
      if (role) {
        queryClient.invalidateQueries({ queryKey: ['role-members', role.bizID] });
      }
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      toast.success('成员已添加');
      onOpenChange(false);
    },
    onError: (mutationError: unknown) => {
      toast.error(getSettingsErrorMessage(mutationError, '添加成员失败'));
    },
  });

  const startSearch = (): void => {
    const nextQuery = keyword.trim();
    if (nextQuery === '') return;
    setQuery(nextQuery);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      startSearch();
    }
  };

  const toggleUser = (userId: string): void => {
    setSelectedIds((previous) =>
      previous.includes(userId)
        ? previous.filter((id) => id !== userId)
        : [...previous, userId],
    );
  };

  const submitAdd = (): void => {
    if (!role || selectedIds.length === 0) return;
    addMutation.mutate({ bizID: role.bizID, userIds: selectedIds });
  };

  const users = data?.result?.userResult?.items ?? [];
  const searched = query.trim() !== '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>添加角色成员</DialogTitle>
          <DialogDescription>
            {role ? `为「${role.name || role.bizID}」添加用户，支持按姓名或邮箱搜索。` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <Input
            aria-label="搜索用户"
            placeholder="输入姓名或邮箱搜索用户"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          <Button
            type="button"
            variant="outline"
            onClick={startSearch}
            disabled={isFetching || keyword.trim() === ''}
          >
            <Search className="size-4" />
            搜索
          </Button>
        </div>

        <div className="min-h-56 rounded-md border">
          {isError && isPermissionDenied(error) ? (
            <div className="p-3">
              <AccessDenied />
            </div>
          ) : isError ? (
            <div className="space-y-3 p-4 text-sm">
              <p className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="size-4" />
                {getSettingsErrorMessage(error, '搜索用户失败，请稍后重试')}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void refetch();
                }}
              >
                重试
              </Button>
            </div>
          ) : !searched ? (
            <p className="px-4 py-16 text-center text-sm text-muted-foreground">
              输入关键词后搜索用户
            </p>
          ) : isFetching ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex items-center gap-3 px-1 py-1.5">
                  <Skeleton className="h-4 w-4 rounded-sm" />
                  <Skeleton className="h-7 w-7 rounded-full" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
            </div>
          ) : users.length === 0 ? (
            <p className="px-4 py-16 text-center text-sm text-muted-foreground">
              没有匹配的用户
            </p>
          ) : (
            <div className="max-h-72 space-y-1 overflow-y-auto p-2">
              {users.map((user, index) => {
                const userId = user.userID ?? '';
                const name = readI18nText(user.name, userId || '未知用户');
                const checkboxId = `role-member-search-${index}`;
                return (
                  <div
                    key={userId || checkboxId}
                    className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/60"
                  >
                    <Checkbox
                      id={checkboxId}
                      aria-label={`选择 ${name}`}
                      checked={userId !== '' && selectedIds.includes(userId)}
                      disabled={userId === ''}
                      onCheckedChange={() => {
                        if (userId !== '') toggleUser(userId);
                      }}
                    />
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {userId !== '' ? (
                        <UserDisplay value={[userId]} size="small" />
                      ) : (
                        <span className="truncate text-sm">{name}</span>
                      )}
                      {user.department?.name ? (
                        <span className="truncate text-xs text-muted-foreground">
                          {readI18nText(user.department.name)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            type="button"
            onClick={submitAdd}
            disabled={selectedIds.length === 0 || addMutation.isPending}
          >
            {addMutation.isPending
              ? '添加中…'
              : `添加成员${selectedIds.length > 0 ? `（${selectedIds.length}）` : ''}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AddMembersDialog;
