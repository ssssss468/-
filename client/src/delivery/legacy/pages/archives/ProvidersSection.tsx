import { formatDateTime } from '@client/src/delivery/legacy/utils/format';
import { useState } from 'react';
import { Link } from 'react-router-dom';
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
  createProvider,
  listProviders,
  updateProvider,
  updateProviderStatus,
} from '@client/src/delivery/legacy/api/archive';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { CheckGroup } from '@client/src/delivery/legacy/components/check-group';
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
  ADMISSION_STATUSES,
  ADMISSION_STATUS_LABELS,
  PROVIDER_RATINGS,
  PROVIDER_TYPES,
  PROVIDER_TYPE_LABELS,
  type ActiveStatus,
  type AdmissionStatus,
  type Grid,
  type Provider,
  type ProviderRating,
  type SaveProviderRequest,
} from '@shared/delivery-source/api.interface';
import {
  ActiveStatusTag,
  ArchiveErrorState,
  ArchiveSectionCard,
  ArchiveTableSkeleton,
  StatusTag,
  type StatusTone,
} from './ArchiveShared';
import { useDebouncedValue, useGridOptions } from './useArchiveOptions';

const PAGE_SIZE = 10;

const ADMISSION_TONES: Record<AdmissionStatus, StatusTone> = {
  pending: 'warning',
  approved: 'success',
  suspended: 'warning',
  eliminated: 'danger',
};

const toProviderRating = (
  value: string | null | undefined,
): ProviderRating | undefined => {
  if (value === 'S' || value === 'A' || value === 'B' || value === 'C') {
    return value;
  }
  return undefined;
};

const providerSchema = z.object({
  name: z.string().min(1, '请输入服务商名称').max(200, '名称不能超过 200 字'),
  providerType: z.enum(PROVIDER_TYPES),
  admissionStatus: z.enum(ADMISSION_STATUSES),
  serviceRegion: z.string().max(255, '服务区域不能超过 255 字').optional(),
  qualificationUrl: z.string().max(500, '资质文件地址不能超过 500 字').optional(),
  constructionTypes: z
    .string()
    .max(255, '可承接施工类型不能超过 255 字')
    .optional(),
  gridIds: z.array(z.string()),
  settlementAccount: z
    .string()
    .max(255, '结算账户信息不能超过 255 字')
    .optional(),
  invoiceInfo: z.string().max(255, '开票信息不能超过 255 字').optional(),
  rating: z.enum(PROVIDER_RATINGS).optional(),
  status: z.enum(ACTIVE_STATUSES),
});

type ProviderFormValues = z.input<typeof providerSchema>;

interface ProviderDialogProps {
  provider: Provider | null;
  onClose: () => void;
}

const ProviderDialog = ({ provider, onClose }: ProviderDialogProps) => {
  const queryClient = useQueryClient();
  const gridOptions = useGridOptions();
  const gridOptionList = (gridOptions.data ?? []).map((item: Grid) => ({
    value: item.id,
    label: item.name,
  }));
  const form = useForm<ProviderFormValues>({
    resolver: zodResolver(providerSchema),
    defaultValues: {
      name: provider?.name ?? '',
      providerType: provider?.providerType ?? 'construction_unit',
      admissionStatus: provider?.admissionStatus ?? 'pending',
      serviceRegion: provider?.serviceRegion ?? '',
      qualificationUrl: provider?.qualificationUrl ?? '',
      constructionTypes: provider?.constructionTypes ?? '',
      gridIds: provider?.gridIds ?? [],
      settlementAccount: provider?.settlementAccount ?? '',
      invoiceInfo: provider?.invoiceInfo ?? '',
      rating: toProviderRating(provider?.rating),
      status: provider?.status ?? 'active',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (body: SaveProviderRequest) =>
      provider ? updateProvider(provider.id, body) : createProvider(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'providers'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'providers'] });
      toast.success(provider ? '服务商已更新' : '服务商已创建');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error, '服务商保存失败')),
  });

  const onSubmit: SubmitHandler<ProviderFormValues> = (values) => {
    const request: SaveProviderRequest = {
      name: values.name.trim(),
      providerType: values.providerType,
      admissionStatus: values.admissionStatus,
      serviceRegion: values.serviceRegion,
      qualificationUrl: values.qualificationUrl?.trim() || undefined,
      constructionTypes: values.constructionTypes?.trim() || undefined,
      gridIds: values.gridIds.length > 0 ? values.gridIds : undefined,
      settlementAccount: values.settlementAccount?.trim() || undefined,
      invoiceInfo: values.invoiceInfo?.trim() || undefined,
      rating: values.rating,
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
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{provider ? '编辑服务商' : '新建服务商'}</DialogTitle>
          <DialogDescription>服务商编号由系统按年月自动生成</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    服务商名称
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="请输入服务商名称" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="providerType"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      服务商类型
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择类型" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PROVIDER_TYPES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {PROVIDER_TYPE_LABELS[value]}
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
                name="admissionStatus"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>准入状态</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择准入状态" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ADMISSION_STATUSES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {ADMISSION_STATUS_LABELS[value]}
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
                name="serviceRegion"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>服务区域</FormLabel>
                    <FormControl>
                      <Input placeholder="如 深圳市" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rating"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>评级</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择评级" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PROVIDER_RATINGS.map((value) => (
                          <SelectItem key={value} value={value}>
                            {value} 级
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="qualificationUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>资质文件</FormLabel>
                  <FormControl>
                    <Input placeholder="填写资质文件地址，可为空" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="constructionTypes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>可承接施工类型</FormLabel>
                  <FormControl>
                    <Input placeholder="如 道闸安装、管网施工" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="gridIds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>服务网格</FormLabel>
                  <FormControl>
                    <CheckGroup
                      idPrefix="provider-grid"
                      value={field.value}
                      options={gridOptionList}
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
              name="settlementAccount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>结算账户信息</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder="开户行、户名、账号"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="invoiceInfo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>开票信息</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder="抬头、税号等开票信息"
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
                <FormItem className="w-40">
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

export const ProvidersSection = () => {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Provider | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const query = useQuery({
    queryKey: ['archive', 'providers', page, debouncedKeyword],
    queryFn: () =>
      listProviders({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword }),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: ActiveStatus }) =>
      updateProviderStatus(params.id, params.status),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'providers'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'providers'] });
      toast.success('服务商状态已更新');
    },
    onError: (error) => toast.error(getErrorMessage(error, '状态更新失败')),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: Provider) => {
    setEditing(record);
    setDialogOpen(true);
  };

  const columns: TableColumnsType<Provider> = [
    { title: '服务商编号', dataIndex: 'providerNo', width: 150, fixed: 'left' },
    { title: '名称', dataIndex: 'name', width: 210 },
    {
      title: '类型',
      dataIndex: 'providerType',
      width: 130,
      render: (value: Provider['providerType']) => PROVIDER_TYPE_LABELS[value],
    },
    {
      title: '准入状态',
      dataIndex: 'admissionStatus',
      width: 110,
      render: (value: AdmissionStatus) => (
        <StatusTag
          label={ADMISSION_STATUS_LABELS[value]}
          tone={ADMISSION_TONES[value]}
        />
      ),
    },
    {
      title: '服务区域',
      dataIndex: 'serviceRegion',
      width: 170,
      render: (value: Provider['serviceRegion']) => value ?? '—',
    },
    {
      title: '评级',
      dataIndex: 'rating',
      width: 80,
      render: (value: Provider['rating']) => (value ? `${value} 级` : '—'),
    },
    {
      title: '工程师数',
      dataIndex: 'engineerCount',
      width: 100,
      render: (value: Provider['engineerCount']) => String(value),
    },
    {
      title: '平均评分',
      dataIndex: 'avgScore',
      width: 100,
      render: (value: Provider['avgScore']) =>
        value === null ? '—' : String(value),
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
      render: (_value, record) => record.providerNo.startsWith('BASE-') ? (
        <Button asChild variant="ghost" size="sm">
          <Link to={`/directory/providers/${encodeURIComponent(record.providerNo.slice(5))}`}>正式档案</Link>
        </Button>
      ) : (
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
        title="服务商"
        description={`共 ${query.data?.total ?? 0} 家服务商`}
        searchLabel="搜索服务商编号或名称"
        searchPlaceholder="搜索编号 / 名称"
        searchValue={keyword}
        onSearchChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        actionLabel="新建服务商"
        onAction={openCreate}
      >
        {query.isLoading ? (
          <ArchiveTableSkeleton columns={10} />
        ) : query.isError ? (
          <ArchiveErrorState
            message={getErrorMessage(query.error, '服务商档案加载失败')}
            onRetry={() => query.refetch()}
          />
        ) : (
          <Table<Provider>
            rowKey="id"
            columns={columns}
            dataSource={query.data?.items ?? []}
            locale={{ emptyText: '暂无服务商档案' }}
            scroll={{ x: 1350, y: 500 }}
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
        <ProviderDialog provider={editing} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
};
