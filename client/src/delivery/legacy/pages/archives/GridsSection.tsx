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
  createGrid,
  listGrids,
  updateGrid,
  updateGridStatus,
} from '@client/src/delivery/legacy/api/archive';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Checkbox } from '@client/src/delivery/legacy/components/ui/checkbox';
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
import {
  ACTIVE_STATUSES,
  ACTIVE_STATUS_LABELS,
  type ActiveStatus,
  type Grid,
  type SaveGridRequest,
} from '@shared/delivery-source/api.interface';
import {
  ActiveStatusTag,
  ArchiveErrorState,
  ArchiveSectionCard,
  ArchiveTableSkeleton,
} from './ArchiveShared';
import { useDebouncedValue, useStaffOptions } from './useArchiveOptions';

const PAGE_SIZE = 10;

const gridSchema = z.object({
  province: z.string().min(1, '请输入省份').max(32, '省份不能超过 32 字'),
  city: z.string().min(1, '请输入城市').max(32, '城市不能超过 32 字'),
  district: z.string().min(1, '请输入区县').max(32, '区县不能超过 32 字'),
  name: z.string().max(100, '网格名称不能超过 100 字').optional(),
  staffId: z.string().optional(),
  backupStaffId: z.string().optional(),
  isHq: z.boolean().default(false),
  status: z.enum(ACTIVE_STATUSES),
});

type GridFormValues = z.input<typeof gridSchema>;

interface GridDialogProps {
  grid: Grid | null;
  onClose: () => void;
}

const GridDialog = ({ grid, onClose }: GridDialogProps) => {
  const queryClient = useQueryClient();
  const staffOptions = useStaffOptions();
  const form = useForm<GridFormValues>({
    resolver: zodResolver(gridSchema),
    defaultValues: {
      province: grid?.province ?? '',
      city: grid?.city ?? '',
      district: grid?.district ?? '',
      name: grid?.name ?? '',
      staffId: grid?.staffId ?? undefined,
      backupStaffId: grid?.backupStaffId ?? undefined,
      isHq: grid?.isHq ?? false,
      status: grid?.status ?? 'active',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (body: SaveGridRequest) =>
      grid ? updateGrid(grid.id, body) : createGrid(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'grids'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'grids'] });
      toast.success(grid ? '服务网格已更新' : '服务网格已创建');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error, '网格保存失败')),
  });

  const onSubmit: SubmitHandler<GridFormValues> = (values) => {
    const request: SaveGridRequest = {
      province: values.province.trim(),
      city: values.city.trim(),
      district: values.district.trim(),
      name: values.name?.trim() ? values.name.trim() : undefined,
      staffId: values.staffId,
      backupStaffId: values.backupStaffId,
      isHq: values.isHq,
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
          <DialogTitle>{grid ? '编辑服务网格' : '新建服务网格'}</DialogTitle>
          <DialogDescription>
            网格名称留空时按「省市区 + 服务网格」自动生成
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="province"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      省份
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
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
                    <FormLabel>
                      城市
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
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
                    <FormLabel>
                      区县
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="如 南山区" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>网格名称</FormLabel>
                  <FormControl>
                    <Input placeholder="留空则按省市区自动生成" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="staffId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>网格员</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择网格员" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(staffOptions.data ?? []).map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name}（{item.staffNo}）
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
                name="backupStaffId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>备份网格员</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择备份网格员" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(staffOptions.data ?? []).map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.name}（{item.staffNo}）
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-6">
              <FormField
                control={form.control}
                name="isHq"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => field.onChange(checked === true)}
                      />
                    </FormControl>
                    <FormLabel className="font-normal">总部直属网格</FormLabel>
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
            </div>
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

export const GridsSection = () => {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Grid | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const query = useQuery({
    queryKey: ['archive', 'grids', page, debouncedKeyword],
    queryFn: () => listGrids({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword }),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: ActiveStatus }) =>
      updateGridStatus(params.id, params.status),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'grids'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'grids'] });
      toast.success('网格状态已更新');
    },
    onError: (error) => toast.error(getErrorMessage(error, '状态更新失败')),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: Grid) => {
    setEditing(record);
    setDialogOpen(true);
  };

  const columns: TableColumnsType<Grid> = [
    { title: '网格编号', dataIndex: 'gridNo', width: 150, fixed: 'left' },
    {
      title: '网格名称',
      dataIndex: 'name',
      width: 220,
      render: (value: Grid['name'], record) => value || `${record.province}${record.city}${record.district}`,
    },
    { title: '省', dataIndex: 'province', width: 110 },
    { title: '市', dataIndex: 'city', width: 110 },
    { title: '区县', dataIndex: 'district', width: 110 },
    {
      title: '网格员',
      dataIndex: 'staffName',
      width: 120,
      render: (value: Grid['staffName']) => value ?? '—',
    },
    {
      title: '备份网格员',
      dataIndex: 'backupStaffName',
      width: 130,
      render: (value: Grid['backupStaffName']) => value ?? '—',
    },
    {
      title: '总部直属',
      dataIndex: 'isHq',
      width: 100,
      render: (value: Grid['isHq']) => (value ? '是' : '否'),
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
        title="服务网格"
        description={`共 ${query.data?.total ?? 0} 个网格，按省 / 市 / 区排序展示`}
        searchLabel="搜索网格编号、名称或省市区"
        searchPlaceholder="搜索编号 / 名称 / 省市区"
        searchValue={keyword}
        onSearchChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        actionLabel="新建网格"
        onAction={openCreate}
      >
        {query.isLoading ? (
          <ArchiveTableSkeleton columns={10} />
        ) : query.isError ? (
          <ArchiveErrorState
            message={getErrorMessage(query.error, '服务网格加载失败')}
            onRetry={() => query.refetch()}
          />
        ) : (
          <Table<Grid>
            rowKey="id"
            columns={columns}
            dataSource={query.data?.items ?? []}
            locale={{ emptyText: '暂无服务网格' }}
            scroll={{ x: 1300, y: 500 }}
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
        <GridDialog grid={editing} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
};
