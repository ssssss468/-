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
  createCustomer,
  listCustomers,
  updateCustomer,
  updateCustomerStatus,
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
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import {
  ACTIVE_STATUSES,
  ACTIVE_STATUS_LABELS,
  CUSTOMER_NATURES,
  CUSTOMER_NATURE_LABELS,
  CUSTOMER_TYPES,
  CUSTOMER_TYPE_LABELS,
  type ActiveStatus,
  type Customer,
  type SaveCustomerRequest,
} from '@shared/delivery-source/api.interface';
import {
  ActiveStatusTag,
  ArchiveErrorState,
  ArchiveSectionCard,
  ArchiveTableSkeleton,
} from './ArchiveShared';
import { useDebouncedValue } from './useArchiveOptions';

const PAGE_SIZE = 10;

const customerSchema = z.object({
  name: z.string().min(1, '请输入客户名称').max(200, '客户名称不能超过 200 字'),
  nature: z.enum(CUSTOMER_NATURES).optional(),
  customerType: z.enum(CUSTOMER_TYPES).optional(),
  province: z.string().max(32, '省份不能超过 32 字').optional(),
  city: z.string().max(32, '城市不能超过 32 字').optional(),
  district: z.string().max(32, '区县不能超过 32 字').optional(),
  dealerRoles: z.string().max(255, '经销商角色不能超过 255 字').optional(),
  crmCustomerId: z.string().max(64, 'CRM 客户 ID 不能超过 64 字').optional(),
  status: z.enum(ACTIVE_STATUSES),
  remark: z.string().max(255, '备注不能超过 255 字').optional(),
});

type CustomerFormValues = z.input<typeof customerSchema>;

interface CustomerDialogProps {
  customer: Customer | null;
  onClose: () => void;
}

const CustomerDialog = ({ customer, onClose }: CustomerDialogProps) => {
  const queryClient = useQueryClient();
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: customer?.name ?? '',
      nature: customer?.nature ?? undefined,
      customerType: customer?.customerType ?? undefined,
      province: customer?.province ?? '',
      city: customer?.city ?? '',
      district: customer?.district ?? '',
      dealerRoles: customer?.dealerRoles ?? '',
      crmCustomerId: customer?.crmCustomerId ?? '',
      status: customer?.status ?? 'active',
      remark: customer?.remark ?? '',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (body: SaveCustomerRequest) =>
      customer ? updateCustomer(customer.id, body) : createCustomer(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'customers'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'customers'] });
      toast.success(customer ? '客户已更新' : '客户已创建');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error, '客户保存失败')),
  });

  const onSubmit: SubmitHandler<CustomerFormValues> = (values) => {
    const request: SaveCustomerRequest = {
      name: values.name.trim(),
      nature: values.nature,
      customerType: values.customerType,
      province: values.province,
      city: values.city,
      district: values.district,
      dealerRoles: values.dealerRoles,
      crmCustomerId: values.crmCustomerId,
      status: values.status,
      remark: values.remark,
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
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{customer ? '编辑客户' : '新建客户'}</DialogTitle>
          <DialogDescription>
            客户编号（CUST-年月-序号）由系统自动生成
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    客户名称
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="请输入客户名称" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="nature"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>客户性质</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择客户性质" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CUSTOMER_NATURES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {CUSTOMER_NATURE_LABELS[value]}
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
                name="customerType"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>客户类型</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择客户类型" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CUSTOMER_TYPES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {CUSTOMER_TYPE_LABELS[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="province"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>省份</FormLabel>
                    <FormControl>
                      <Input placeholder="如 广东省" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>城市</FormLabel>
                    <FormControl>
                      <Input placeholder="如 深圳市" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="district"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>区县</FormLabel>
                    <FormControl>
                      <Input placeholder="如 南山区" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="dealerRoles"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>经销商角色</FormLabel>
                    <FormControl>
                      <Input placeholder="多个角色用逗号分隔" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="crmCustomerId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>CRM 客户 ID</FormLabel>
                    <FormControl>
                      <Input placeholder="可选" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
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
            <FormField
              control={form.control}
              name="remark"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>备注</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="可选" {...field} />
                  </FormControl>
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

export const CustomersSection = () => {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const query = useQuery({
    queryKey: ['archive', 'customers', page, debouncedKeyword],
    queryFn: () => listCustomers({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword }),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: ActiveStatus }) =>
      updateCustomerStatus(params.id, params.status),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'customers'] });
      toast.success('客户状态已更新');
    },
    onError: (error) => toast.error(getErrorMessage(error, '状态更新失败')),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: Customer) => {
    setEditing(record);
    setDialogOpen(true);
  };

  const columns: TableColumnsType<Customer> = [
    { title: '客户编号', dataIndex: 'customerNo', width: 150, fixed: 'left' },
    { title: '客户名称', dataIndex: 'name', width: 200 },
    {
      title: '客户性质',
      dataIndex: 'nature',
      width: 130,
      render: (value: Customer['nature']) =>
        value ? CUSTOMER_NATURE_LABELS[value] : '—',
    },
    {
      title: '客户类型',
      dataIndex: 'customerType',
      width: 180,
      render: (value: Customer['customerType']) =>
        value ? CUSTOMER_TYPE_LABELS[value] : '—',
    },
    {
      title: '所在地区',
      key: 'region',
      width: 200,
      render: (_value, record) =>
        [record.province, record.city, record.district].filter(Boolean).join(' / ') ||
        '—',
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

  const errorMessage = query.error
    ? getErrorMessage(query.error, '客户档案加载失败')
    : '';

  return (
    <>
      <ArchiveSectionCard
        title="客户档案"
        description={`共 ${query.data?.total ?? 0} 位客户`}
        searchLabel="搜索客户编号或名称"
        searchPlaceholder="搜索编号 / 名称"
        searchValue={keyword}
        onSearchChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        actionLabel="新建客户"
        onAction={openCreate}
      >
        {query.isLoading ? (
          <ArchiveTableSkeleton columns={7} />
        ) : query.isError ? (
          <ArchiveErrorState message={errorMessage} onRetry={() => query.refetch()} />
        ) : (
          <Table<Customer>
            rowKey="id"
            columns={columns}
            dataSource={query.data?.items ?? []}
            locale={{ emptyText: '暂无客户档案' }}
            scroll={{ x: 1000, y: 500 }}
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
        <CustomerDialog customer={editing} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
};
