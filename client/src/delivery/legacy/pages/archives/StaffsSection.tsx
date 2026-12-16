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
  createStaff,
  listStaffs,
  updateStaff,
  updateStaffStatus,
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
import {
  ACTIVE_STATUSES,
  ACTIVE_STATUS_LABELS,
  BUSY_STATUSES,
  BUSY_STATUS_LABELS,
  STAFF_TYPES,
  STAFF_TYPE_LABELS,
  type ActiveStatus,
  type BusyStatus,
  type Grid,
  type SaveStaffRequest,
  type Staff,
} from '@shared/delivery-source/api.interface';
import {
  ActiveStatusTag,
  ArchiveErrorState,
  ArchiveSectionCard,
  ArchiveTableSkeleton,
} from './ArchiveShared';
import {
  useDebouncedValue,
  useGridOptions,
  useProviderOptions,
} from './useArchiveOptions';

const PAGE_SIZE = 10;

const parseScore = (value: string | undefined): number | undefined => {
  const text = value?.trim() ?? '';
  if (text === '') return undefined;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const staffSchema = z.object({
  name: z.string().min(1, '请输入姓名').max(100, '姓名不能超过 100 字'),
  phone: z.string().regex(/^1[3-9]\d{9}$/, '请输入正确的手机号'),
  staffType: z.enum(STAFF_TYPES),
  providerId: z.string().optional(),
  department: z.string().max(120, '所属部门不能超过 120 字').optional(),
  gridId: z.string().optional(),
  productCategories: z
    .string()
    .max(255, '服务产品类别不能超过 255 字')
    .optional(),
  commonLocation: z.string().max(255, '常用位置不能超过 255 字').optional(),
  score: z
    .string()
    .optional()
    .refine(
      (value) =>
        value === undefined ||
        value.trim() === '' ||
        /^\d{1,3}(\.\d{1,2})?$/.test(value.trim()),
      '请输入 0-999 的数字评分',
    ),
  busyStatus: z.enum(BUSY_STATUSES),
  skills: z.string().max(255, '技能不能超过 255 字').optional(),
  serviceRegion: z.string().max(255, '服务区域不能超过 255 字').optional(),
  status: z.enum(ACTIVE_STATUSES),
});

type StaffFormValues = z.input<typeof staffSchema>;

interface StaffDialogProps {
  staff: Staff | null;
  onClose: () => void;
}

const StaffDialog = ({ staff, onClose }: StaffDialogProps) => {
  const queryClient = useQueryClient();
  const providerOptions = useProviderOptions();
  const gridOptions = useGridOptions();
  const form = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema),
    defaultValues: {
      name: staff?.name ?? '',
      phone: staff?.phone ?? '',
      staffType: staff?.staffType ?? 'internal_service',
      providerId: staff?.providerId ?? undefined,
      department: staff?.department ?? '',
      gridId: staff?.gridId ?? undefined,
      productCategories: staff?.productCategories ?? '',
      commonLocation: staff?.commonLocation ?? '',
      score:
        staff?.score === null || staff?.score === undefined
          ? ''
          : String(staff?.score),
      busyStatus: staff?.busyStatus ?? 'idle',
      skills: staff?.skills ?? '',
      serviceRegion: staff?.serviceRegion ?? '',
      status: staff?.status ?? 'active',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (body: SaveStaffRequest) =>
      staff ? updateStaff(staff.id, body) : createStaff(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'staffs'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'staffs'] });
      toast.success(staff ? '人员档案已更新' : '人员档案已创建');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error, '人员保存失败')),
  });

  const onSubmit: SubmitHandler<StaffFormValues> = (values) => {
    const request: SaveStaffRequest = {
      name: values.name.trim(),
      phone: values.phone.trim(),
      staffType: values.staffType,
      providerId: values.providerId,
      department: values.department?.trim() || undefined,
      gridId: values.gridId,
      productCategories: values.productCategories?.trim() || undefined,
      commonLocation: values.commonLocation?.trim() || undefined,
      score: parseScore(values.score),
      busyStatus: values.busyStatus,
      skills: values.skills,
      serviceRegion: values.serviceRegion,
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
          <DialogTitle>{staff ? '编辑人员档案' : '新建人员档案'}</DialogTitle>
          <DialogDescription>人员编号由系统按年月自动生成</DialogDescription>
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
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="staffType"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      人员类型
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择人员类型" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {STAFF_TYPES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {STAFF_TYPE_LABELS[value]}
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
                name="providerId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>所属服务商</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择服务商" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(providerOptions.data ?? []).map((item) => (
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
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="department"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>所属部门</FormLabel>
                    <FormControl>
                      <Input placeholder="如 服务部" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="gridId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>负责网格</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择负责网格" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(gridOptions.data ?? []).map((item: Grid) => (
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
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="productCategories"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>服务产品类别</FormLabel>
                    <FormControl>
                      <Input placeholder="如 道闸、车牌识别，多个用逗号分隔" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="commonLocation"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>常用位置</FormLabel>
                    <FormControl>
                      <Input placeholder="如 深圳南山" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="score"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>工程师评分</FormLabel>
                    <FormControl>
                      <Input inputMode="decimal" placeholder="如 4.5" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="busyStatus"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>当前忙碌状态</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择忙碌状态" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {BUSY_STATUSES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {BUSY_STATUS_LABELS[value]}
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
              name="skills"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>技能</FormLabel>
                  <FormControl>
                    <Input placeholder="如 道闸安装、摄像机调试" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="serviceRegion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>服务区域</FormLabel>
                  <FormControl>
                    <Input placeholder="如 广东省深圳市南山区" {...field} />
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

export const StaffsSection = () => {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const query = useQuery({
    queryKey: ['archive', 'staffs', page, debouncedKeyword],
    queryFn: () => listStaffs({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword }),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: ActiveStatus }) =>
      updateStaffStatus(params.id, params.status),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'staffs'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'staffs'] });
      toast.success('人员状态已更新');
    },
    onError: (error) => toast.error(getErrorMessage(error, '状态更新失败')),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: Staff) => {
    setEditing(record);
    setDialogOpen(true);
  };

  const columns: TableColumnsType<Staff> = [
    { title: '人员编号', dataIndex: 'staffNo', width: 150, fixed: 'left' },
    { title: '姓名', dataIndex: 'name', width: 120 },
    { title: '手机号', dataIndex: 'phone', width: 140 },
    {
      title: '人员类型',
      dataIndex: 'staffType',
      width: 150,
      render: (value: Staff['staffType']) => STAFF_TYPE_LABELS[value],
    },
    {
      title: '所属服务商',
      dataIndex: 'providerName',
      width: 190,
      render: (value: Staff['providerName']) => value ?? '—',
    },
    {
      title: '所属部门',
      dataIndex: 'department',
      width: 150,
      render: (value: Staff['department']) => value ?? '—',
    },
    {
      title: '负责网格',
      dataIndex: 'gridName',
      width: 170,
      render: (value: Staff['gridName']) => value ?? '—',
    },
    {
      title: '忙碌状态',
      dataIndex: 'busyStatus',
      width: 110,
      render: (value: BusyStatus | null) =>
        value ? BUSY_STATUS_LABELS[value] : '—',
    },
    {
      title: '评分',
      dataIndex: 'score',
      width: 90,
      render: (value: Staff['score']) =>
        value === null || value === undefined ? '—' : String(value),
    },
    {
      title: '服务区域',
      dataIndex: 'serviceRegion',
      width: 160,
      render: (value: Staff['serviceRegion']) => value ?? '—',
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
      render: (_value, record) => record.staffNo.startsWith('BASE-') ? (
        <Button asChild variant="ghost" size="sm">
          <Link to={`/directory/staff/${encodeURIComponent(record.staffNo.slice(5))}`}>正式档案</Link>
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
        title="人员档案"
        description={`共 ${query.data?.total ?? 0} 位人员`}
        searchLabel="搜索人员编号、姓名或手机号"
        searchPlaceholder="搜索编号 / 姓名 / 手机号"
        searchValue={keyword}
        onSearchChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        actionLabel="新建人员"
        onAction={openCreate}
      >
        {query.isLoading ? (
          <ArchiveTableSkeleton columns={12} />
        ) : query.isError ? (
          <ArchiveErrorState
            message={getErrorMessage(query.error, '人员档案加载失败')}
            onRetry={() => query.refetch()}
          />
        ) : (
          <Table<Staff>
            rowKey="id"
            columns={columns}
            dataSource={query.data?.items ?? []}
            locale={{ emptyText: '暂无人员档案' }}
            scroll={{ x: 1700, y: 500 }}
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
        <StaffDialog staff={editing} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
};
