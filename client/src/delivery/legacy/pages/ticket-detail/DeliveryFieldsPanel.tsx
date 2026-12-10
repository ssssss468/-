import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import dayjs from 'dayjs';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { getDataloom } from '@lark-apaas/client-toolkit/dataloom';
import { getDefaultBucketId } from '@lark-apaas/client-toolkit/tools/storage';
import {
  SERVICE_LEVELS,
  ACCEPTANCE_REQUIREMENT_LABELS,
  deliveryFieldValuesSchema,
  type DeliveryFieldDocument,
  type DeliveryFieldValues,
  type DeliverySubsystem,
  type Staff,
  type TicketDetail,
} from '@shared/delivery-source/api.interface';
import {
  getDeliveryFields,
  listDeliverySubsystems,
  saveDeliveryFields,
} from '@client/src/delivery/legacy/api/delivery-fields';
import { listStaffOptions } from '@client/src/delivery/legacy/api/archive';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@client/src/delivery/legacy/components/ui/card';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Checkbox } from '@client/src/delivery/legacy/components/ui/checkbox';
import {
  Form,
  FormField,
  FormControl,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/delivery/legacy/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@client/src/delivery/legacy/components/ui/tabs';
import DeliveryLocationPicker from './DeliveryLocationPicker';
import DeliverySubsystemDialog from './DeliverySubsystemDialog';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

type FormInput = z.input<typeof deliveryFieldValuesSchema>;
type TextName =
  | 'province'
  | 'city'
  | 'district'
  | 'town'
  | 'serviceAddress'
  | 'parkingContact'
  | 'parkingContactPhone'
  | 'operatorPhone';

function ReadField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-xs text-muted-foreground">{label.replace(/ \*$/, '')}</p>
      <div className="min-h-6 whitespace-pre-wrap break-words text-sm leading-6">
        {value === '' || value === null || value === undefined ? '—' : value}
      </div>
    </div>
  );
}

function FieldsSkeleton() {
  return (
    <div className="grid gap-6">
      {[0, 1].map((key: number) => (
        <Card key={key}>
          <CardHeader className="p-5">
            <Skeleton className="h-5 w-44" />
          </CardHeader>
          <CardContent className="grid gap-4 p-5 pt-0 sm:grid-cols-2">
            {[0, 1, 2, 3].map((field: number) => (
              <div key={field} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function DeliveryFieldsForm({
  document,
  ticket,
  initiallyEditing = false,
  onSaved,
  onCancel,
}: {
  initiallyEditing?: boolean;
  onSaved?: () => void;
  onCancel?: () => void;
  document: DeliveryFieldDocument;
  ticket: TicketDetail;
}) {
  const cache = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [editing, setEditing] = useState(
    () => initiallyEditing || searchParams.get('edit') === '1',
  );
  useEffect(() => {
    if (searchParams.get('edit') !== '1') return;
    setEditing(true);
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [mapOpen, setMapOpen] = useState(false);
  const [subsystemOpen, setSubsystemOpen] = useState(false);
  const form = useForm<FormInput, unknown, DeliveryFieldValues>({
    resolver: zodResolver(deliveryFieldValuesSchema),
    defaultValues: {
      ...document.values,
      serviceLevel:
        document.values.serviceLevel ||
        (SERVICE_LEVELS.find((level) => level === document.source.serviceLevel) ?? ''),
    },
  });
  const people = useQuery({
    queryKey: ['archive-options', 'staffs'],
    queryFn: listStaffOptions,
    retry: false,
  });
  const subsystems = useQuery({
    queryKey: ['delivery-subsystems', ticket.id],
    queryFn: () => listDeliverySubsystems(ticket.id),
    retry: false,
  });
  const selectedIds = form.watch('subsystemIds') ?? [];
  const counts = form.watch('subsystemCounts') ?? [];
  const files = form.watch('acceptanceFiles') ?? [];
  const save = useMutation({
    mutationFn: (values: DeliveryFieldValues) =>
      saveDeliveryFields(ticket.id, { revision: document.revision, values }),
    retry: false,
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['delivery-fields', ticket.id] });
      await cache.invalidateQueries({ queryKey: ['delivery-subsystems', ticket.id] });
      await cache.invalidateQueries({ queryKey: ['ticket', ticket.id] });
      await cache.invalidateQueries({ queryKey: ['m-ticket', ticket.id] });
      await cache.invalidateQueries({ queryKey: ['tickets', 'list'] });
      toast.success('交付工单字段已保存');
      onSaved?.();
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '字段保存失败，请重试')),
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const dataloom = await getDataloom();
      const path = `delivery/${ticket.id}/${crypto.randomUUID()}-${file.name.replace(/[^\p{L}\p{N}._-]/gu, '_')}`;
      const result = await dataloom.storage
        .from(getDefaultBucketId())
        .uploadFile(file, { filePath: path });
      if (result.error !== null) throw result.error;
      if (!result.data?.download_url || !result.data.file_path)
        throw new Error('附件上传未返回有效地址');
      return { name: file.name, url: result.data.download_url, filePath: result.data.file_path };
    },
    retry: false,
    onSuccess: (file) => {
      form.setValue('acceptanceFiles', [...(form.getValues('acceptanceFiles') ?? []), file], {
        shouldDirty: true,
      });
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '附件上传失败')),
  });
  const input = (name: TextName, label: string, required = true) =>
    !editing ? (
      <ReadField key={name} label={label} value={document.values[name]} />
    ) : (
      <FormField
        key={name}
        control={form.control}
        name={name}
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              {label}
              {required ? ' *' : ''}
            </FormLabel>
            <FormControl>
              <Input {...field} value={field.value ?? ''} onChange={event=>{field.onChange(event);if(['province','city','district'].includes(name)){form.setValue('town','',{shouldDirty:true});form.setValue('longitude',null,{shouldDirty:true});form.setValue('latitude',null,{shouldDirty:true});}}}/>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    );
  const personInput = (name: 'debugStaffId', label: string) =>
    !editing ? (
      <ReadField
        label={label}
        value={
          (people.data ?? []).find((person: Staff) => person.id === document.values[name])?.name
        }
      />
    ) : (
      <FormField
        control={form.control}
        name={name}
        render={({ field }) => (
          <FormItem>
            <FormLabel>{label} *</FormLabel>
            <Select
              value={field.value || '__none'}
              onValueChange={(value: string) => field.onChange(value === '__none' ? '' : value)}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="选择实际执行人员" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="__none">尚未指定</SelectItem>
                {(people.data ?? [])
                  .filter((value: Staff) => value.status === 'active')
                  .map((value: Staff) => (
                    <SelectItem key={value.id} value={value.id}>
                      {value.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
    );
  const toggleSubsystem = (subsystem: DeliverySubsystem, checked: boolean) => {
    const ids = form.getValues('subsystemIds') ?? [];
    const nextIds = checked
      ? [...new Set([...ids, subsystem.id])]
      : ids.filter((value: string) => value !== subsystem.id);
    form.setValue('subsystemIds', nextIds, { shouldDirty: true });
    const nextCounts = (form.getValues('subsystemCounts') ?? []).filter((value) =>
      nextIds.includes(value.subsystemId),
    );
    if (
      checked &&
      subsystem.systemSoftware.trim().toUpperCase() === 'ACMS' &&
      !subsystem.parkcode &&
      !nextCounts.some((value) => value.subsystemId === subsystem.id)
    ) {
      nextCounts.push({
        subsystemId: subsystem.id,
        carparkCount: subsystem.carparkCount,
        channelCount: subsystem.channelCount,
      });
    }
    form.setValue('subsystemCounts', nextCounts, { shouldDirty: true });
  };
  const req = [
    document.needConstruction === null ? '—' : document.needConstruction ? '需施工' : '无需施工',
    document.debugMode === 'onsite'
      ? '线下调试'
      : document.debugMode === 'remote'
        ? '线上调试'
        : document.debugMode === 'none'
          ? '无需调试'
          : '—',
    document.source.acceptanceRequirement
      ? ACCEPTANCE_REQUIREMENT_LABELS[document.source.acceptanceRequirement]
      : '—',
  ];
  return (
    <>
      <Form {...form}>
        <form className="grid gap-5" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
          <Card className="shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 p-5">
              <CardTitle className="text-sm">基础信息</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-x-10 gap-y-6 p-5 pt-0 sm:grid-cols-2">
              <ReadField
                label="项目名称"
                value={
                  document.projectId ? (
                    <Link
                      className="text-primary hover:underline"
                      to={`/delivery/projects/${document.projectId}`}
                    >
                      {document.projectName || '—'}
                    </Link>
                  ) : (
                    '尚未关联项目'
                  )
                }
              />
              <ReadField label="销售合同 *" value={document.contractNo} />
              {editing ? (
                <FormField
                  control={form.control}
                  name="serviceLevel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>服务等级</FormLabel>
                      <Select value={field.value || undefined} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger aria-label="服务等级">
                            <SelectValue placeholder="请选择服务等级" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {SERVICE_LEVELS.map((level) => (
                            <SelectItem key={level} value={level}>
                              {level}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <ReadField label="服务等级" value={document.source.serviceLevel} />
              )}
              <ReadField label="关联订单" value={document.erpOrderNo} />
              <ReadField
                label="销售员 *"
                value={
                  document.source.salesUserId ? (
                    <UserDisplay value={[document.source.salesUserId]} size="small" />
                  ) : null
                }
              />
              <ReadField label="施工要求 *" value={req[0]} />
              <ReadField label="调试要求 *" value={req[1]} />
              <ReadField label="验收要求 *" value={req[2]} />
              <ReadField label="项目负责人 *" value={document.projectManagerName} />
              <ReadField label="勘察单号 *" value={document.surveyTicketNo} />
              <div className="space-y-2">
                <p className="text-sm font-medium">勘察清单</p>
                {document.surveyAttachments.length ? (
                  document.surveyAttachments.map((file, index) => (
                    <UniversalLink
                      key={index}
                      to={file.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block break-all text-sm text-primary underline"
                    >
                      {file.name}
                    </UniversalLink>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">暂未同步勘察清单</p>
                )}
              </div>
              <div className="space-y-2 sm:col-span-2">
                <p className="text-sm font-medium">物料清单</p>
                {document.materialRows.length ? (
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40">
                        <tr>
                          <th className="p-3 text-left font-medium">服务物料编码</th>
                          <th className="p-3 text-left font-medium">物料清单</th>
                        </tr>
                      </thead>
                      <tbody>
                        {document.materialRows.map((row, index) => (
                          <tr key={index} className="border-t">
                            <td className="p-3">{row.serviceMaterialCode || '—'}</td>
                            <td className="whitespace-pre-wrap p-3">{row.materialList}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">暂未同步物料明细</p>
                )}
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-none">
            <CardHeader className="p-5">
              <CardTitle className="text-sm">服务信息</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-x-10 gap-y-6 p-5 pt-0 sm:grid-cols-2">
              <div className="space-y-3 sm:col-span-2">
                <p className="text-sm font-medium">服务地址{editing ? ' *' : ''}</p>
                <div className="grid gap-4 sm:grid-cols-3">
                  {input('province', '省')}
                  {input('city', '市')}
                  {input('district', '区')}
                  {input('town', '所属镇／街道', false)}
                </div>
                {editing ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">经纬度 *</p>
                    <div className="flex gap-2">
                      <Input
                        readOnly
                        aria-label="经纬度"
                        value={
                          form.watch('longitude') !== null && form.watch('latitude') !== null
                            ? String(form.watch('longitude')) +
                              ', ' +
                              String(form.watch('latitude'))
                            : ''
                        }
                        placeholder="请选择位置"
                      />
                      <Button type="button" variant="outline" onClick={() => setMapOpen(true)}>
                        选择位置
                      </Button>
                    </div>
                  </div>
                ) : (
                  <ReadField
                    label="经纬度"
                    value={
                      document.values.longitude !== null && document.values.latitude !== null
                        ? String(document.values.longitude) +
                          '，' +
                          String(document.values.latitude)
                        : null
                    }
                  />
                )}
                {input('serviceAddress', '详细地址')}
              </div>
              {editing ? (
                <FormField
                  control={form.control}
                  name="operatorInfo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>运营方/使用方</FormLabel>
                      <FormControl>
                        <Input {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <ReadField label="运营方/使用方" value={document.values.operatorInfo} />
              )}
              {input('operatorPhone', '运营方/使用方联系方式', false)}
              {input('parkingContact', '车场联系人')}
              {input('parkingContactPhone', '车场联系人联系方式')}
            </CardContent>
          </Card>
          <Tabs defaultValue={ticket.currentNode ?? 'construction'}>
            <TabsList
              aria-label="交付节点"
              className="grid h-auto w-full grid-cols-3 gap-1 rounded-lg border bg-background p-1"
            >
              {[
                ['construction', '施工'],
                ['debugging', '调试'],
                ['acceptance', '验收'],
              ].map(([value, label], index) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="h-10 rounded-md border-0 text-muted-foreground data-[state=active]:bg-primary/5 data-[state=active]:text-primary data-[state=active]:shadow-none"
                >
                  <span className="mr-1 text-xs opacity-60">{index + 1}</span>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="construction">
              <Card className="shadow-none">
                <CardHeader className="p-5">
                  <CardTitle className="text-base">施工节点</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-5 p-5 pt-0 sm:grid-cols-2">
                  <ReadField label="勘察单号 *" value={document.surveyTicketNo} />
                  {(['plannedConstructionStart', 'plannedConstructionEnd'] as const).map((name) =>
                    !editing ? (
                      <ReadField
                        key={name}
                        label={
                          name === 'plannedConstructionStart'
                            ? '预期施工开始时间'
                            : '预期施工结束时间'
                        }
                        value={
                          document.values[name]
                            ? dayjs(document.values[name]).format('YYYY-MM-DD HH:mm')
                            : null
                        }
                      />
                    ) : (
                      <FormField
                        key={name}
                        control={form.control}
                        name={name}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              {name === 'plannedConstructionStart'
                                ? '预期施工开始时间'
                                : '预期施工结束时间'}{' '}
                              *
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="datetime-local"
                                value={
                                  field.value ? dayjs(field.value).format('YYYY-MM-DDTHH:mm') : ''
                                }
                                onChange={(event) =>
                                  field.onChange(
                                    event.target.value
                                      ? dayjs(event.target.value).toISOString()
                                      : '',
                                  )
                                }
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ),
                  )}
                  {
                    <ReadField
                      label="施工服务商 *"
                      value={
                        (people.data ?? []).find(
                          (person: Staff) => person.id === document.values.constructionStaffId,
                        )?.name
                      }
                    />
                  }
                  {document.needConstruction ? (
                    document.debugMode !== 'none' ? (
                      <ReadField
                        label="调试服务商"
                        value={
                          (people.data ?? []).find(
                            (p: Staff) => p.id === document.values.debugStaffId,
                          )?.name
                        }
                      />
                    ) : null
                  ) : null}
                  {document.needConstruction === false ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      按合同要求无需施工，仍保留施工节点信息。
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="debugging">
              <Card className="shadow-none">
                <CardHeader className="p-5">
                  <CardTitle className="text-base">调试节点</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-5 p-5 pt-0 sm:grid-cols-2">
                  {!document.needConstruction ? (
                    personInput('debugStaffId', '调试服务商')
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      交底办理人沿用施工节点指定的调试服务商。
                    </p>
                  )}
                  <div className="space-y-3 sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm font-medium">关联子系统{editing ? ' *' : ''}</p>
                      {editing ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!document.projectId || !document.contractId}
                          onClick={() => setSubsystemOpen(true)}
                        >
                          创建子系统
                        </Button>
                      ) : null}
                    </div>
                    {!editing && !selectedIds.length ? (
                      <p className="text-sm text-muted-foreground">尚未关联子系统</p>
                    ) : null}
                    {subsystems.isLoading ? (
                      <Skeleton className="h-20 w-full" />
                    ) : subsystems.isError ? (
                      <p className="text-sm text-destructive">
                        {getErrorMessage(subsystems.error, '子系统加载失败')}
                      </p>
                    ) : !subsystems.data?.length ? (
                      <p className="text-sm text-muted-foreground">
                        当前项目暂无子系统，可在工单内创建。
                      </p>
                    ) : (
                      subsystems.data
                        .filter(
                          (item: DeliverySubsystem) => editing || selectedIds.includes(item.id),
                        )
                        .map((item: DeliverySubsystem) => (
                          <label
                            key={item.id}
                            className="flex items-start gap-3 rounded-md border p-3"
                          >
                            {editing ? (
                              <Checkbox
                                checked={selectedIds.includes(item.id)}
                                aria-label={`关联子系统 ${item.name}`}
                                onCheckedChange={(checked) =>
                                  toggleSubsystem(item, checked === true)
                                }
                              />
                            ) : null}
                            <span className="min-w-0 text-sm">
                              {item.name}
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {item.productType} · {item.systemSoftware}
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                创建时间：{dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}
                              </span>
                            </span>
                          </label>
                        ))
                    )}
                    {subsystems.data
                      ?.filter((item: DeliverySubsystem) => selectedIds.includes(item.id))
                      .map((item: DeliverySubsystem) => {
                        const countIndex = counts.findIndex(
                          (value) => value.subsystemId === item.id,
                        );
                        const offline =
                          item.systemSoftware.trim().toUpperCase() === 'ACMS' && !item.parkcode;
                        return (
                          <div key={item.id} className="space-y-3 rounded-md border p-4">
                            <p className="text-sm font-medium">{item.name}</p>
                            <ReadField label="parkcode" value={item.parkcode} />
                            <div className="grid gap-4 sm:grid-cols-2">
                              {(['carparkCount', 'channelCount'] as const).map((name) =>
                                editing && offline && countIndex >= 0 ? (
                                  <FormField
                                    key={name}
                                    control={form.control}
                                    name={`subsystemCounts.${countIndex}.${name}`}
                                    render={({ field }) => (
                                      <FormItem>
                                        <FormLabel>
                                          {name === 'carparkCount' ? '车场数' : '通道数'}
                                        </FormLabel>
                                        <FormControl>
                                          <Input
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={field.value ?? ''}
                                            onChange={(event) =>
                                              field.onChange(
                                                event.target.value === ''
                                                  ? null
                                                  : Number(event.target.value),
                                              )
                                            }
                                          />
                                        </FormControl>
                                        <FormMessage />
                                      </FormItem>
                                    )}
                                  />
                                ) : (
                                  <ReadField
                                    key={name}
                                    label={name === 'carparkCount' ? '车场数' : '通道数'}
                                    value={
                                      item[name] === null ? '待车场系统回填' : String(item[name])
                                    }
                                  />
                                ),
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                  {document.debugMode === "none" ? (
                    <p className="text-sm text-muted-foreground sm:col-span-2">按合同要求无需调试，仍保留调试节点信息。</p>
                  ) : null}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="acceptance">
              <Card className="shadow-none">
                <CardHeader className="p-5">
                  <CardTitle className="text-base">验收节点</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 p-5 pt-0">
                  <ReadField label="验收要求" value={req[2]} />
                  {editing ? (
                    <FormItem>
                      <FormLabel htmlFor={`acceptance-${ticket.id}`}>附件</FormLabel>
                      <Input
                        id={`acceptance-${ticket.id}`}
                        type="file"
                        disabled={upload.isPending}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) upload.mutate(file);
                          event.target.value = '';
                        }}
                      />
                    </FormItem>
                  ) : null}
                  {files.map((file, index: number) => (
                    <div
                      key={file.filePath}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
                    >
                      <UniversalLink
                        to={file.url}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all text-primary underline"
                      >
                        {file.name}
                      </UniversalLink>
                      {editing ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            form.setValue(
                              'acceptanceFiles',
                              files.filter((_value, valueIndex: number) => valueIndex !== index),
                              { shouldDirty: true },
                            )
                          }
                        >
                          移除
                        </Button>
                      ) : null}
                    </div>
                  ))}
                  {document.source.acceptanceRequirement === "none" ? (
                    <p className="text-sm text-muted-foreground">按合同要求无需验收，仍保留验收节点信息。</p>
                  ) : null}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
          {editing ? (
            <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-3 rounded-lg border bg-background px-5 py-3">
              <Button
                type="button"
                variant="ghost"
                disabled={save.isPending || upload.isPending}
                onClick={() => {
                  form.reset(document.values);
                  setEditing(false);
                  onCancel?.();
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={save.isPending || upload.isPending}>
                保存工单信息
              </Button>
            </div>
          ) : null}
        </form>
      </Form>
      {mapOpen ? (
        <DeliveryLocationPicker
          longitude={form.getValues('longitude') ?? null}
          latitude={form.getValues('latitude') ?? null}
          address={form.getValues('serviceAddress') ?? ''}
          onClose={() => setMapOpen(false)}
          onSelect={(location) => {
            form.setValue('longitude', location.longitude, { shouldDirty: true });
            form.setValue('latitude', location.latitude, { shouldDirty: true });
            form.setValue('province', location.province, { shouldDirty: true });
            form.setValue('city', location.city, { shouldDirty: true });
            form.setValue('district', location.district, { shouldDirty: true });
            form.setValue('town', location.town, { shouldDirty: true });
            form.setValue('serviceAddress', location.serviceAddress, { shouldDirty: true });
          }}
        />
      ) : null}
      {subsystemOpen ? (
        <DeliverySubsystemDialog
          document={document}
          onClose={() => setSubsystemOpen(false)}
          onCreated={(item: DeliverySubsystem) => toggleSubsystem(item, true)}
        />
      ) : null}
    </>
  );
}

export default function DeliveryFieldsPanel({
  ticket,
  initiallyEditing,
  onSaved,
  onCancel,
}: {
  ticket: TicketDetail;
  initiallyEditing?: boolean;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const query = useQuery({
    queryKey: ['delivery-fields', ticket.id],
    queryFn: () => getDeliveryFields(ticket.id),
    retry: false,
  });
  if (query.isLoading) return <FieldsSkeleton />;
  if (query.isError)
    return (
      <Card className="shadow-none">
        <CardContent className="space-y-3 p-5">
          <p className="text-sm text-destructive">
            {getErrorMessage(query.error, '交付工单字段加载失败')}
          </p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            重试
          </Button>
        </CardContent>
      </Card>
    );
  if (!query.data) return null;
  return (
    <div className="grid gap-4">
      <DeliveryFieldsForm
        key={`${ticket.id}-${query.data.revision}-${JSON.stringify(query.data.source)}`}
        document={query.data}
        ticket={ticket}
        initiallyEditing={initiallyEditing}
        onSaved={onSaved}
        onCancel={onCancel}
      />
    </div>
  );
}
