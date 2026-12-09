import { formatDateTime } from '@client/src/delivery/legacy/utils/format';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import {
  listMembers,
  listRoles,
  removeMembers,
  type RoleInfo,
} from '@client/src/delivery/legacy/api/settings';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import { Badge } from '@client/src/delivery/legacy/components/ui/badge';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@client/src/delivery/legacy/components/ui/alert';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import {
  Table,
  type TableColumnsType,
} from '@lark-apaas/client-toolkit/antd-table';

import AccessDenied from './AccessDenied';
import AddMembersDialog from './AddMembersDialog';
import { getSettingsErrorMessage, isPermissionDenied, readI18nText } from './helpers';

const MemberRowSkeleton = () => (
  <div className="flex items-center gap-3 rounded-md border px-3 py-2">
    <Skeleton className="h-7 w-7 rounded-full" />
    <Skeleton className="h-4 w-32" />
  </div>
);

const RoleMembersPanel = ({ role }: { role: RoleInfo }) => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['role-members', role.bizID],
    queryFn: () => listMembers(role.bizID, { pageSize: 100 }),
    retry: false,
  });

  const removeMutation = useMutation({
    mutationFn: (userIds: string[]) => removeMembers(role.bizID, userIds),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['role-members', role.bizID] });
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      toast.success('成员已移除');
    },
    onError: (mutationError: unknown) => {
      toast.error(getSettingsErrorMessage(mutationError, '移除成员失败'));
    },
  });

  const members = data?.members;
  const users = members?.userList ?? [];
  const departments = members?.departmentList ?? [];
  const chats = members?.groupChatList ?? [];
  const hasSpecialScope =
    members?.allEmployees === true ||
    members?.public === true ||
    members?.presetGroup?.isContainsAdmin === true;

  if (isError && isPermissionDenied(error)) {
    return <AccessDenied />;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          共 {data?.total ?? users.length} 位成员
          {data?.hasMore ? '（仅展示前 100 位）' : ''}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setDialogOpen(true)}
        >
          <UserPlus className="size-4" />
          添加成员
        </Button>
      </div>

      {isError ? (
        <div className="space-y-3">
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertTitle>成员加载失败</AlertTitle>
            <AlertDescription>
              {getSettingsErrorMessage(error, '暂时无法获取角色成员，请稍后重试')}
            </AlertDescription>
          </Alert>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void refetch();
            }}
            disabled={isFetching}
          >
            重试
          </Button>
        </div>
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <MemberRowSkeleton key={index} />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {users.length === 0 && !hasSpecialScope ? (
            <p className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
              该角色暂无成员
            </p>
          ) : (
            <div className="space-y-2">
              {users.map((user, index) => {
                const userId = user.userID ?? '';
                const name = readI18nText(user.name, userId || '未知用户');
                return (
                  <div
                    key={userId || `${role.bizID}-user-${index}`}
                    className="flex items-center justify-between gap-3 rounded-md border px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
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
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`移除成员 ${name}`}
                      disabled={userId === '' || removeMutation.isPending}
                      onClick={() => {
                        if (userId !== '') removeMutation.mutate([userId]);
                      }}
                    >
                      移除
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {hasSpecialScope || departments.length > 0 || chats.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {members?.allEmployees === true ? (
                <Badge variant="secondary">企业全员</Badge>
              ) : null}
              {members?.public === true ? (
                <Badge variant="secondary">互联网公开</Badge>
              ) : null}
              {members?.presetGroup?.isContainsAdmin === true ? (
                <Badge variant="secondary">应用开发者</Badge>
              ) : null}
              {departments.map((department, index) => (
                <Badge key={`dept-${department.id ?? index}`} variant="outline">
                  {readI18nText(department.name, '未命名部门')}
                </Badge>
              ))}
              {chats.map((chat, index) => (
                <Badge key={`chat-${chat.chatID ?? index}`} variant="outline">
                  {readI18nText(chat.name, '未命名群组')}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      )}

      <AddMembersDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        role={role}
      />
    </div>
  );
};

const columns: TableColumnsType<RoleInfo> = [
  { title: '创建时间', dataIndex: 'createdAt', width: 165, render: (value?: string) => value ? formatDateTime(value) : '平台未提供' },
  {
    title: '角色名称',
    dataIndex: 'name',
    width: 180,
    render: (value: string | undefined, record: RoleInfo) => value || record.bizID,
  },
  { title: '角色标识', dataIndex: 'bizID', width: 180 },
  {
    title: '角色描述',
    dataIndex: 'description',
    width: 320,
    render: (value: string | undefined) => value || '—',
  },
  {
    title: '成员',
    key: 'members',
    width: 120,
    render: (_value: unknown, record: RoleInfo) => {
      const count = record.roleMembers?.userList?.length ?? 0;
      return count > 0 ? `${count} 人` : '—';
    },
  },
];

const RolesTab = () => {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['roles'],
    queryFn: listRoles,
    retry: false,
  });

  if (isError && isPermissionDenied(error)) {
    return <AccessDenied />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          展开角色行可查看并维护成员；角色数据来自应用权限配置。
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void refetch();
          }}
          disabled={isFetching}
        >
          刷新
        </Button>
      </div>

      {isError ? (
        <div className="space-y-3">
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertTitle>角色列表加载失败</AlertTitle>
            <AlertDescription>
              {getSettingsErrorMessage(
                error,
                '暂时无法获取角色数据，请稍后重试（本地预览环境下平台网关可能不可达）',
              )}
            </AlertDescription>
          </Alert>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void refetch();
            }}
          >
            重试
          </Button>
        </div>
      ) : (
        <Table
          columns={columns}
          dataSource={data ?? []}
          rowKey="bizID"
          loading={isLoading}
          pagination={false}
          scroll={{ y: 500 }}
          expandable={{
            expandedRowRender: (record: RoleInfo) => <RoleMembersPanel role={record} />,
          }}
        />
      )}
    </div>
  );
};

export default RolesTab;
