import { formatDateTime } from '@client/src/delivery/legacy/utils/format';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  Table,
  type TableColumnsType,
} from '@lark-apaas/client-toolkit/antd-table';

import {
  createContact,
  listContacts,
  updateContact,
  updateContactStatus,
} from '@client/src/delivery/legacy/api/archive';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/delivery/legacy/components/ui/form';
import { CheckGroup } from '@client/src/delivery/legacy/components/check-group';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Switch } from '@client/src/delivery/legacy/components/ui/switch';
import {
  ACTIVE_STATUSES,
  ACTIVE_STATUS_LABELS,
  BUSINESS_ROLES,
  BUSINESS_ROLE_LABELS,
  CONTACT_ROLES,
  CONTACT_ROLE_LABELS,
  type ActiveStatus,
  type BusinessRole,
  type Contact,
  type ContactRole,
  type Project,
  type SaveContactRequest,
} from '@shared/delivery-source/api.interface';
import {
  ActiveStatusTag,
  ArchiveErrorState,
  ArchiveSectionCard,
  ArchiveTableSkeleton,
} from './ArchiveShared';
import {
  useCustomerOptions,
  useDebouncedValue,
  useProjectOptions,
} from './useArchiveOptions';

const PAGE_SIZE = 10;

const CONTACT_ROLE_OPTIONS = CONTACT_ROLES.map((value: ContactRole) => ({
  value,
  label: CONTACT_ROLE_LABELS[value],
}));

const BUSINESS_ROLE_OPTIONS = BUSINESS_ROLES.map((value: BusinessRole) => ({
  value,
  label: BUSINESS_ROLE_LABELS[value],
}));

const parseEnumList = <T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
): T[] =>
  (value ?? '')
    .split(',')
    .map((item: string) => item.trim())
    .filter((item: string): item is T =>
      (allowed as readonly string[]).includes(item),
    );

const formatEnumList = <T extends string>(
  value: string | null,
  labels: Record<T, string>,
  allowed: readonly T[],
): string => {
  if (!value) return '—';
  const items = parseEnumList(value, allowed);
  if (items.length === 0) return value;
  return items.map((item: T) => labels[item]).join('、');
};

const joinEnumList = (values: readonly string[]): string | undefined =>
  values.length > 0 ? values.join(',') : undefined;

const contactSchema = z.object({
  name: z.string().min(1, '请输入联系人姓名').max(100, '姓名不能超过 100 字'),
  phone: z.string().regex(/^1[3-9]\d{9}$/, '请输入正确的手机号'),
  customerId: z.string().optional(),
  projectIds: z.array(z.string()),
  role: z.array(z.enum(CONTACT_ROLES)),
  businessRoles: z.array(z.enum(BUSINESS_ROLES)),
  isSystemUser: z.boolean(),
  systemAccount: z.string().max(120, '系统账号不能超过 120 字').optional(),
  status: z.enum(ACTIVE_STATUSES),
});

type ContactFormValues = z.input<typeof contactSchema>;

interface ContactDialogProps {
  contact: Contact | null;
  onClose: () => void;
}

const ContactDialog = ({ contact, onClose }: ContactDialogProps) => {
  const queryClient = useQueryClient();
  const customerOptions = useCustomerOptions();
  const projectOptions = useProjectOptions();
  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: contact?.name ?? '',
      phone: contact?.phone ?? '',
      customerId: contact?.customerId ?? undefined,
      projectIds: contact?.projectIds ?? [],
      role: parseEnumList(contact?.role, CONTACT_ROLES),
      businessRoles: parseEnumList(contact?.businessRoles, BUSINESS_ROLES),
      isSystemUser: contact?.isSystemUser ?? false,
      systemAccount: contact?.systemAccount ?? '',
      status: contact?.status ?? 'active',
    },
  });

  const isSystemUser = form.watch('isSystemUser');
  const projectOptionList = (projectOptions.data ?? []).map((item: Project) => ({
    value: item.id,
    label: item.name,
  }));

  const saveMutation = useMutation({
    mutationFn: (body: SaveContactRequest) =>
      contact ? updateContact(contact.id, body) : createContact(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'contacts'] });
      toast.success(contact ? '联系人已更新' : '联系人已创建');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error, '联系人保存失败')),
  });

  const onSubmit: SubmitHandler<ContactFormValues> = (values) => {
    const systemAccount = values.systemAccount?.trim() ?? '';
    const request: SaveContactRequest = {
      name: values.name.trim(),
      phone: values.phone.trim(),
      customerId: values.customerId,
      projectIds: values.projectIds.length > 0 ? values.projectIds : undefined,
      role: joinEnumList(values.role),
      businessRoles: joinEnumList(values.businessRoles),
      isSystemUser: values.isSystemUser,
      systemAccount:
        values.isSystemUser && systemAccount !== '' ? systemAccount : undefined,
      status: values.status,
    };
    saveMutation.mutate(request);
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contact ? '编辑联系人' : '新建联系人'}</DialogTitle>
          <DialogDescription>联系人编号由系统生成，手机号不可重复</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      姓名
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="请输入姓名" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      手机号
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="请输入 11 位手机号" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="customerId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>所属客户</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="请选择所属客户" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {(customerOptions.data ?? []).map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="projectIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>所属项目</FormLabel>
                  <FormControl>
                    <CheckGroup
                      idPrefix="contact-project"
                      value={field.value}
                      options={projectOptionList}
                      onChange={field.onChange}
                      scrollable
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>联系人角色</FormLabel>
                  <FormControl>
                    <CheckGroup
                      idPrefix="contact-role"
                      value={field.value}
                      options={CONTACT_ROLE_OPTIONS}
                      onChange={field.onChange}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="businessRoles"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>商机 / 项目角色</FormLabel>
                  <FormControl>
                    <CheckGroup
                      idPrefix="contact-business-role"
                      value={field.value}
                      options={BUSINESS_ROLE_OPTIONS}
                      onChange={field.onChange}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="isSystemUser"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-md border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>是否系统用户</FormLabel>
                    <p className="text-xs text-muted-foreground">
                      开启后可填写该联系人的系统登录账号
                    </p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="systemAccount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>系统账号</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="系统登录账号"
                      disabled={!isSystemUser}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>状态</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="请选择状态" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ACTIVE_STATUSES.map((value) => (
                        <SelectItem key={value} value={value}>
                          {ACTIVE_STATUS_LABELS[value]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                取消
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? '保存中' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export const ContactsSection = () => {
  const queryClient = useQueryClient();
  const projectOptions = useProjectOptions();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);
  const projectNameMap = new Map<string, string>(
    (projectOptions.data ?? []).map((item: Project) => [item.id, item.name]),
  );

  const query = useQuery({
    queryKey: ['archive', 'contacts', page, debouncedKeyword],
    queryFn: () => listContacts({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword }),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: ActiveStatus }) =>
      updateContactStatus(params.id, params.status),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'contacts'] });
      toast.success('联系人状态已更新');
    },
    onError: (error) => toast.error(getErrorMessage(error, '状态更新失败')),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: Contact) => {
    setEditing(record);
    setDialogOpen(true);
  };

  const columns: TableColumnsType<Contact> = [
    { title: '联系人编号', dataIndex: 'contactNo', width: 150, fixed: 'left' },
    { title: '姓名', dataIndex: 'name', width: 120 },
    { title: '手机号', dataIndex: 'phone', width: 140 },
    {
      title: '所属客户',
      dataIndex: 'customerName',
      width: 200,
      render: (value: Contact['customerName']) => value ?? '—',
    },
    {
      title: '所属项目',
      dataIndex: 'projectIds',
      width: 200,
      render: (_value: Contact['projectIds'], record: Contact) => {
        const names = (record.projectIds ?? [])
          .map((id: string) => projectNameMap.get(id))
          .filter((name: string | undefined): name is string => Boolean(name));
        return names.length > 0 ? names.join('、') : '—';
      },
    },
    {
      title: '联系人角色',
      dataIndex: 'role',
      width: 170,
      render: (value: Contact['role']) =>
        formatEnumList(value, CONTACT_ROLE_LABELS, CONTACT_ROLES),
    },
    {
      title: '商机 / 项目角色',
      dataIndex: 'businessRoles',
      width: 150,
      render: (value: Contact['businessRoles']) =>
        formatEnumList(value, BUSINESS_ROLE_LABELS, BUSINESS_ROLES),
    },
    {
      title: '系统账号',
      dataIndex: 'systemAccount',
      width: 150,
      render: (value: Contact['systemAccount']) => value ?? '—',
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (value: ActiveStatus) => <ActiveStatusTag status={value} />,
    },
    { title: '创建时间', dataIndex: 'createdAt', width: 165, render: (value: string) => formatDateTime(value) },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_value, record) => (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={statusMutation.isPending}
            onClick={() =>
              statusMutation.mutate({
                id: record.id,
                status: record.status === 'active' ? 'disabled' : 'active',
              })
            }
          >
            {record.status === 'active' ? '停用' : '启用'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <ArchiveSectionCard
        title="联系人"
        description={`共 ${query.data?.total ?? 0} 位联系人`}
        searchLabel="搜索联系人编号、姓名或手机号"
        searchPlaceholder="搜索编号 / 姓名 / 手机号"
        searchValue={keyword}
        onSearchChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        actionLabel="新建联系人"
        onAction={openCreate}
      >
        {query.isLoading ? (
          <ArchiveTableSkeleton columns={10} />
        ) : query.isError ? (
          <ArchiveErrorState
            message={getErrorMessage(query.error, '联系人档案加载失败')}
            onRetry={() => query.refetch()}
          />
        ) : (
          <Table<Contact>
            rowKey="id"
            columns={columns}
            dataSource={query.data?.items ?? []}
            locale={{ emptyText: '暂无联系人档案' }}
            scroll={{ x: 1650, y: 500 }}
            pagination={{
              current: page,
              pageSize: PAGE_SIZE,
              total: query.data?.total ?? 0,
              showSizeChanger: false,
              onChange: (nextPage: number) => setPage(nextPage),
            }}
          />
        )}
      </ArchiveSectionCard>
      {dialogOpen ? (
        <ContactDialog contact={editing} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
};
