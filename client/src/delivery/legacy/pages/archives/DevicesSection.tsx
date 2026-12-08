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
  createDevice,
  listDevices,
  updateDevice,
  updateDeviceStatus,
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
  DEVICE_STATUSES,
  DEVICE_STATUS_LABELS,
  type Device,
  type DeviceStatus,
  type SaveDeviceRequest,
} from '@shared/delivery-source/api.interface';
import {
  ArchiveErrorState,
  ArchiveSectionCard,
  ArchiveTableSkeleton,
  StatusTag,
  type StatusTone,
} from './ArchiveShared';
import { DateField } from './DateField';
import {
  useContractOptions,
  useDebouncedValue,
  useProjectOptions,
} from './useArchiveOptions';

const PAGE_SIZE = 10;

const DEVICE_STATUS_TONES: Record<DeviceStatus, StatusTone> = {
  in_use: 'success',
  disabled: 'neutral',
  repairing: 'warning',
  scrapped: 'danger',
};

const deviceSchema = z.object({
  sn: z.string().min(1, '请输入设备 SN').max(64, 'SN 不能超过 64 字'),
  name: z.string().min(1, '请输入设备名称').max(200, '名称不能超过 200 字'),
  model: z.string().max(100, '型号不能超过 100 字').optional(),
  projectId: z.string().optional(),
  contractId: z.string().optional(),
  status: z.enum(DEVICE_STATUSES),
  warrantyStart: z.string().optional(),
  warrantyEnd: z.string().optional(),
  maintenanceEnd: z.string().optional(),
  installedAt: z.string().optional(),
  partsBom: z.string().max(500, '部件 BOM 不能超过 500 字').optional(),
});

type DeviceFormValues = z.input<typeof deviceSchema>;

interface DeviceDialogProps {
  device: Device | null;
  onClose: () => void;
}

const DeviceDialog = ({ device, onClose }: DeviceDialogProps) => {
  const queryClient = useQueryClient();
  const projectOptions = useProjectOptions();
  const contractOptions = useContractOptions();
  const form = useForm<DeviceFormValues>({
    resolver: zodResolver(deviceSchema),
    defaultValues: {
      sn: device?.sn ?? '',
      name: device?.name ?? '',
      model: device?.model ?? '',
      projectId: device?.projectId ?? undefined,
      contractId: device?.contractId ?? undefined,
      status: device?.status ?? 'in_use',
      warrantyStart: device?.warrantyStart ?? undefined,
      warrantyEnd: device?.warrantyEnd ?? undefined,
      maintenanceEnd: device?.maintenanceEnd ?? undefined,
      installedAt: device?.installedAt ?? undefined,
      partsBom: device?.partsBom ?? '',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (body: SaveDeviceRequest) =>
      device ? updateDevice(device.id, body) : createDevice(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'devices'] });
      toast.success(device ? '设备已更新' : '设备已创建');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error, '设备保存失败')),
  });

  const onSubmit: SubmitHandler<DeviceFormValues> = (values) => {
    const request: SaveDeviceRequest = {
      sn: values.sn.trim(),
      name: values.name.trim(),
      model: values.model,
      projectId: values.projectId,
      contractId: values.contractId,
      status: values.status,
      warrantyStart: values.warrantyStart,
      warrantyEnd: values.warrantyEnd,
      maintenanceEnd: values.maintenanceEnd,
      installedAt: values.installedAt,
      partsBom: values.partsBom?.trim() || undefined,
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
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{device ? '编辑设备' : '新增设备'}</DialogTitle>
          <DialogDescription>设备以 SN 唯一标识，SN 不可重复</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="sn"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      设备 SN
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="请输入设备 SN" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      设备名称
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="如 车牌识别一体机" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="model"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>型号</FormLabel>
                    <FormControl>
                      <Input placeholder="可选" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>设备状态</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择设备状态" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DEVICE_STATUSES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {DEVICE_STATUS_LABELS[value]}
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
                name="projectId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>所属项目</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择项目" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(projectOptions.data ?? []).map((item) => (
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
                name="contractId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>关联合同</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择合同" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(contractOptions.data ?? []).map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.docNo} {item.title}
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
                name="warrantyStart"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>质保开始</FormLabel>
                    <FormControl>
                      <DateField
                        value={field.value}
                        placeholder="选择日期"
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="warrantyEnd"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>质保结束</FormLabel>
                    <FormControl>
                      <DateField
                        value={field.value}
                        placeholder="选择日期"
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="maintenanceEnd"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>维保结束</FormLabel>
                    <FormControl>
                      <DateField
                        value={field.value}
                        placeholder="选择日期"
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="installedAt"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>安装日期</FormLabel>
                    <FormControl>
                      <DateField
                        value={field.value}
                        placeholder="选择日期"
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="partsBom"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>部件 BOM</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      placeholder="关键部件清单，如 道闸主机 × 1、摄像机 × 2"
                      {...field}
                    />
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

export const DevicesSection = () => {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Device | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const query = useQuery({
    queryKey: ['archive', 'devices', page, debouncedKeyword],
    queryFn: () =>
      listDevices({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword }),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: DeviceStatus }) =>
      updateDeviceStatus(params.id, params.status),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'devices'] });
      toast.success('设备状态已更新');
    },
    onError: (error) => toast.error(getErrorMessage(error, '状态更新失败')),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: Device) => {
    setEditing(record);
    setDialogOpen(true);
  };

  const columns: TableColumnsType<Device> = [
    { title: '设备 SN', dataIndex: 'sn', width: 170, fixed: 'left' },
    { title: '设备名称', dataIndex: 'name', width: 180 },
    {
      title: '型号',
      dataIndex: 'model',
      width: 130,
      render: (value: Device['model']) => value ?? '—',
    },
    {
      title: '所属项目',
      dataIndex: 'projectName',
      width: 180,
      render: (value: Device['projectName']) => value ?? '—',
    },
    {
      title: '部件 BOM',
      dataIndex: 'partsBom',
      width: 200,
      ellipsis: true,
      render: (value: Device['partsBom']) => value ?? '—',
    },
    {
      title: '质保期',
      key: 'warranty',
      width: 190,
      render: (_value, record) =>
        record.warrantyStart || record.warrantyEnd
          ? `${record.warrantyStart ?? '—'} 至 ${record.warrantyEnd ?? '—'}`
          : '—',
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (value: DeviceStatus) => (
        <StatusTag
          label={DEVICE_STATUS_LABELS[value]}
          tone={DEVICE_STATUS_TONES[value]}
        />
      ),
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
                status: record.status === 'in_use' ? 'disabled' : 'in_use',
              })
            }
          >
            {record.status === 'in_use' ? '停用' : '启用'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <ArchiveSectionCard
        title="设备台账"
        description={`共 ${query.data?.total ?? 0} 台设备`}
        searchLabel="搜索设备 SN、名称或型号"
        searchPlaceholder="搜索 SN / 名称 / 型号"
        searchValue={keyword}
        onSearchChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        actionLabel="新增设备"
        onAction={openCreate}
      >
        {query.isLoading ? (
          <ArchiveTableSkeleton columns={8} />
        ) : query.isError ? (
          <ArchiveErrorState
            message={getErrorMessage(query.error, '设备台账加载失败')}
            onRetry={() => query.refetch()}
          />
        ) : (
          <Table<Device>
            rowKey="id"
            columns={columns}
            dataSource={query.data?.items ?? []}
            locale={{ emptyText: '暂无设备台账' }}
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
        <DeviceDialog device={editing} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
};
