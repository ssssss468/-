import { briefingFile } from '../../../BriefingFile';
import { resolveConstructionBriefingFiles, resolveDebugBriefingFiles } from '@shared/delivery-source/delivery-fields';
import DeliveryReadonlyFields from '../../../DeliveryReadonlyFields';
import { debugModeLabel } from '@shared/delivery-source/debug-mode';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  SERVICE_LEVELS,
  ACCEPTANCE_REQUIREMENT_LABELS,
  deliveryFieldValuesSchema,
  editableDeliveryFieldValuesSchema,
  type DeliveryEditableField,
  type DeliveryFieldDocument,
  type DeliveryFieldValues,
  type DeliveryProjectManager,
  type TicketDetail,
} from '@shared/delivery-source/api.interface';
import {
  getDeliveryFieldOptions,
  getDeliveryFields,
  saveDeliveryFields,
} from '@client/src/delivery/legacy/api/delivery-fields';
import { formatDateTime } from '@client/src/delivery/legacy/pages/tickets/format';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@client/src/delivery/legacy/components/ui/card';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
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
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import DeliveryLocationPicker, { type PickedLocation } from './DeliveryLocationPicker';
import DeliveryProviderTransferFields from './DeliveryProviderTransferFields';
import DeliveryArchivePicker from '../../../DeliveryArchivePicker';
import SubsystemAssociationDialog from './SubsystemAssociationDialog';

interface ResolvedAddress {
  province: string;
  city: string;
  district: string;
  town: string;
  serviceAddress: string;
  longitude: number;
  latitude: number;
}

type FormInput = z.input<typeof deliveryFieldValuesSchema>;
const PROJECT_ASSOCIATION_STATUSES = new Set([
  'pending_project',
  'pending_dispatch',
  'pending_construction',
  'pending_debug_approval',
]);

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
  providerInfo,
}: {
  initiallyEditing?: boolean;
  onSaved?: () => void;
  onCancel?: () => void;
  document: DeliveryFieldDocument;
  ticket: TicketDetail;
  providerInfo: React.ReactNode;
}) {
  const cache = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const editable = new Set<DeliveryEditableField>(document.editableFields ?? []);
  const canEdit = (field: DeliveryEditableField): boolean => editable.has(field);
  const hasEditable = editable.size > 0;
  const [editing, setEditing] = useState(
    () => initiallyEditing || searchParams.get('edit') === '1',
  );
  const [subsystemDialogOpen, setSubsystemDialogOpen] = useState(false);
  useEffect(() => {
    if (searchParams.get('edit') !== '1') return;
    setEditing(true);
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const form = useForm<FormInput, unknown, DeliveryFieldValues>({
    resolver: zodResolver(editableDeliveryFieldValuesSchema),
    defaultValues: {
      ...document.values,
      serviceLevel:
        document.values.serviceLevel ||
        (SERVICE_LEVELS.find((level) => level === document.source.serviceLevel) ?? ''),
    },
  });
  /* 服务地址单字段识别状态（与新建弹窗同口径）：初始值取已存地址视为已识别。 */
  const initialAddress = document.values.serviceAddress ?? '';
  const hasStoredAddress =
    !!initialAddress &&
    document.values.longitude !== null &&
    document.values.latitude !== null &&
    !!document.values.province;
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const [addressSource, setAddressSource] = useState<'map' | 'text'>('text');
  const [addressEdited, setAddressEdited] = useState(false);
  const [resolved, setResolved] = useState<ResolvedAddress | null>(
    hasStoredAddress
      ? ({
          province: document.values.province ?? '',
          city: document.values.city ?? '',
          district: document.values.district ?? '',
          town: document.values.town ?? '',
          serviceAddress: initialAddress,
          longitude: document.values.longitude ?? 0,
          latitude: document.values.latitude ?? 0,
        } as ResolvedAddress)
      : null,
  );
  const resolveSequence = useRef(0);
  const resolveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * 编辑态地址识别：输入 600ms 防抖后请求 geocode；
   * 改地址立即失效旧结果清空行政区坐标；乱序丢弃；原文保留在输入框。
   */
  const resolveAddress = (rawAddress: string, immediate = false) => {
    const address = rawAddress.trim();
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    const request = ++resolveSequence.current;
    setAddressSource('text');
    setAddressEdited(true);
    setResolving(false);
    setResolved(null);
    setResolveError('');
    for (const key of ['province', 'city', 'district', 'town'] as const)
      form.setValue(key, '', { shouldDirty: true });
    form.setValue('longitude', null, { shouldDirty: true });
    form.setValue('latitude', null, { shouldDirty: true });
    if (!address) return;
    const run = async () => {
      setResolving(true);
      try {
        const { data } = await axiosForBackend.get<ResolvedAddress>(
          '/api/delivery-migrated/maps/geocode',
          { params: { address } },
        );
        if (request !== resolveSequence.current) return;
        setResolved(data);
        setResolveError('');
        for (const key of ['province', 'city', 'district', 'town'] as const)
          form.setValue(key, data[key], { shouldDirty: true, shouldValidate: true });
        form.setValue('longitude', data.longitude, { shouldDirty: true, shouldValidate: true });
        form.setValue('latitude', data.latitude, { shouldDirty: true, shouldValidate: true });
      } catch (cause) {
        if (request !== resolveSequence.current) return;
        setResolveError(getErrorMessage(cause, '地址识别失败，请修改地址后重试'));
      } finally {
        if (request === resolveSequence.current) setResolving(false);
      }
    };
    if (immediate) void run();
    else resolveTimer.current = setTimeout(() => void run(), 600);
  };
  const selectLocation = (location: PickedLocation) => {
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    ++resolveSequence.current;
    setResolving(false);
    setResolveError('');
    setResolved(location);
    setAddressSource('map');
    setAddressEdited(true);
    // 一次回填地址整组，保留原负责人 ID；新匹配仅作预览，由服务端落库。
    form.reset({ ...form.getValues(), ...location }, { keepDefaultValues: true });
  };
  const region = [form.watch('province'), form.watch('city'), form.watch('district'), form.watch('town')];
  const manager = useQuery({
    queryKey: ['delivery-edit-manager', ...region],
    queryFn: async () => (await axiosForBackend<DeliveryProjectManager>({
      url: '/api/delivery-migrated/delivery/project-manager', method: 'GET',
      params: { province: region[0], city: region[1], district: region[2], town: region[3] },
    })).data,
    enabled: editing && canEdit('serviceAddress') && addressEdited && !!resolved && region.slice(0, 3).every(Boolean),
    retry: false,
  });
  const staffOptions = useQuery({
    queryKey: ['delivery-field-options', ticket.id],
    queryFn: () => getDeliveryFieldOptions(ticket.id),
    enabled: editing && canEdit('projectManagerStaffId'),
    retry: false,
  });
  useEffect(() => {
    const matchedId = manager.data?.staffId;
    if (addressEdited && matchedId) form.setValue('projectManagerStaffId', matchedId, { shouldDirty: true });
  }, [addressEdited, manager.data?.staffId, form]);
  useEffect(
    () => () => {
      if (resolveTimer.current) clearTimeout(resolveTimer.current);
      ++resolveSequence.current;
    },
    [],
  );
  const save = useMutation({
    mutationFn: (values: DeliveryFieldValues) =>
      saveDeliveryFields(ticket.id, { revision: document.revision, values, ...(addressEdited ? { addressSource } : {}) }),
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
  const req = [
    document.needConstruction === null ? '—' : document.needConstruction ? '需施工' : '无需施工',
    debugModeLabel(document.debugMode) || '—',
    document.source.acceptanceRequirement
      ? ACCEPTANCE_REQUIREMENT_LABELS[document.source.acceptanceRequirement]
      : '—',
  ];
  const visible = deliveryRequirementVisibility(document);
  const constructionBriefings = resolveConstructionBriefingFiles(document.values);
  const debugBriefings = resolveDebugBriefingFiles(document.values);
  if (!editing) return <>
    <DeliveryReadonlyFields document={document} afterBasicInfo={providerInfo} allowProjectNavigation hideKeys={['ticketNo', 'title', 'createdAt', 'status', 'currentNode', 'constructionStaffName', 'constructionTeamName', 'constructionContactPhone', 'debugStaffName', 'debugTeamName', 'debugContactPhone', 'assistDebugStaffName']} projectAction={(
    <Button asChild size="sm" variant="outline"><Link to={'/delivery/associate/' + ticket.id}>{document.projectId ? '变更项目' : '关联项目'}</Link></Button>
  )} documentsAction={(
    <Button type="button" size="sm" variant="outline" onClick={() => setSubsystemDialogOpen(true)}>
      {document.values.subsystemIds.length ? '变更关联子系统' : '关联子系统'}
    </Button>
  )} />
    {subsystemDialogOpen && <SubsystemAssociationDialog
      ticketId={ticket.id}
      title={document.values.subsystemIds.length ? '变更关联子系统' : '关联子系统'}
      onClose={() => setSubsystemDialogOpen(false)}
    />}
  </>;
  return (
    <>
      <Form {...form}>
        <form className="grid gap-5" onSubmit={form.handleSubmit((values) => {
          if (!hasEditable) return;
          if (addressEdited && (!resolved || resolving || manager.isFetching || !manager.data?.staffId)) {
            form.setError('serviceAddress', { message: resolving ? '正在识别服务地址…' :
              resolveError || (manager.isFetching ? '正在匹配项目负责人…' :
                !resolved ? '请填写服务地址并等待自动识别完成' : '服务地址未匹配到启用的网格负责人，请核对地址或网格配置') });
            return;
          }
          save.mutate(values);
        })}>
          {!hasEditable && (
            <p role="status" className="text-sm text-muted-foreground">
              当前角色没有可编辑的工单字段。
            </p>
          )}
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
              {canEdit('serviceLevel') ? (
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
              <ReadField
                label="销售员 *"
                value={document.source.salesName || (document.source.salesUserId
                  ? <UserDisplay value={[document.source.salesUserId]} size="small" /> : null)}
              />
              <ReadField label="施工要求 *" value={req[0]} />
              <ReadField label="调试要求 *" value={req[1]} />
              <ReadField label="验收要求 *" value={req[2]} />
              {visible.construction && (['plannedConstructionStart', 'plannedConstructionEnd'] as const).map((name) => {
                const label = name === 'plannedConstructionStart' ? '预期施工开始时间' : '预期施工结束时间';
                return canEdit(name) ? (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <FormControl>
                          <Input
                            type="datetime-local"
                            aria-label={label}
                            value={field.value ? dayjs(field.value).format('YYYY-MM-DDTHH:mm') : ''}
                            onChange={(event) =>
                              field.onChange(event.target.value ? dayjs(event.target.value).toISOString() : '')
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
                    label={label}
                    value={document.values[name] ? formatDateTime(document.values[name]) : null}
                  />
                );
              })}
              {visible.construction && (canEdit('constructionChecklistUrl') ? (
                <FormField
                  control={form.control}
                  name="constructionChecklistUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>施工清单</FormLabel>
                      <FormControl>
                        <Input
                          aria-label="施工清单"
                          placeholder="请填写 http(s) 文档链接"
                          value={field.value ?? ''}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <ReadField
                  label="施工清单"
                  value={
                    document.values.constructionChecklistUrl ? (
                      <UniversalLink
                        className="break-all text-primary hover:underline"
                        to={document.values.constructionChecklistUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        点击查看文档
                      </UniversalLink>
                    ) : (
                      '待服务商确认页填写后自动回填'
                    )
                  }
                />
              ))}
              {visible.construction && <ReadField
                label="施工交底资料"
                value={constructionBriefings.length
                  ? constructionBriefings.map((file, index) => (
                      <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
                    ))
                  : '待服务商确认页填写后自动回填'}
              />}
              {visible.debugging && <ReadField
                label="调试交底资料"
                value={debugBriefings.length
                  ? debugBriefings.map((file, index) => (
                      <span key={index} className="block">{briefingFile(file.name, file.url)}</span>
                    ))
                  : (document.debugMode === 'none' ? '无需调试' : '待施工派单或调试交底资料补充页填写后自动回填')}
              />}
              <div className="space-y-2 sm:col-span-2">
                <p className="text-sm font-medium">物料清单</p>
                {document.materialRows.length ? (
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40">
                        <tr>
                          <th className="p-3 text-left font-medium">产品类型</th>
                          <th className="p-3 text-left font-medium">物料编码</th>
                          <th className="p-3 text-left font-medium">物料名称</th>
                          <th className="p-3 text-left font-medium">规格型号</th>
                          <th className="p-3 text-left font-medium">销售数量</th>
                        </tr>
                      </thead>
                      <tbody>
                        {document.materialRows.map((row, index) => (
                          <tr key={index} className="border-t">
                            <td className="p-3">{row.productType || '—'}</td>
                            <td className="p-3">{row.serviceMaterialCode || '—'}</td>
                            <td className="whitespace-pre-wrap p-3">{row.materialList || '—'}</td>
                            <td className="p-3">{row.specification || '—'}</td>
                            <td className="p-3">{row.quantity === null || row.quantity === undefined ? '—' : row.quantity}</td>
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
          {providerInfo}
          <Card className="shadow-none">
            <CardHeader className="p-5">
              <CardTitle className="text-sm">服务信息</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-x-10 gap-y-6 p-5 pt-0 sm:grid-cols-2">
              <div className="space-y-3 sm:col-span-2">
                <p className="text-sm font-medium">服务地址{canEdit('serviceAddress') ? ' *' : ''}</p>
                {canEdit('serviceAddress') ? (
                  <FormField
                    control={form.control}
                    name="serviceAddress"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex items-start gap-2">
                          <FormControl>
                            <Input
                              className="min-w-0 flex-1"
                              aria-label="服务地址"
                              disabled={save.isPending}
                              placeholder="输入或粘贴完整地址，如：广东省深圳市南山区粤海街道软件园"
                              value={field.value ?? ''}
                              onChange={(event) => {
                                field.onChange(event);
                                resolveAddress(event.target.value);
                              }}
                            />
                          </FormControl>
                          <Button type="button" variant="outline" disabled={save.isPending} onClick={() => setMapOpen(true)}>地图选址</Button>
                        </div>
                        <div aria-live="polite" className="space-y-1 text-sm">
                          {resolving ? (
                            <p className="text-muted-foreground">正在识别地址…</p>
                          ) : resolveError ? (
                            <p role="alert" className="text-destructive">
                              {resolveError} 请修改地址后自动重新识别，或
                              <Button
                                type="button"
                                variant="ghost"
                                className="h-auto px-1 py-0"
                                onClick={() => resolveAddress(field.value ?? '', true)}
                              >
                                重新识别
                              </Button>
                            </p>
                          ) : resolved ? (
                            <p className="text-muted-foreground">
                              已识别：{resolved.province} {resolved.city} {resolved.district}
                              {resolved.town ? ' ' + resolved.town : ''}（经度 {resolved.longitude}，纬度{' '}
                              {resolved.latitude}）
                            </p>
                          ) : (
                            <p className="text-muted-foreground">输入地址后自动识别省市区与经纬度</p>
                          )}
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <ReadField
                    label="服务地址"
                    value={document.values.serviceAddress}
                  />
                )}
                {canEdit('projectManagerStaffId') ? (
                  <FormField
                    control={form.control}
                    name="projectManagerStaffId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>项目负责人 *</FormLabel>
                        <Select
                          value={field.value || undefined}
                          onValueChange={field.onChange}
                          disabled={save.isPending || addressEdited || staffOptions.isLoading}
                        >
                          <FormControl>
                            <SelectTrigger aria-label="项目负责人">
                              <SelectValue placeholder={staffOptions.isLoading ? '正在读取人员…' : '请选择项目负责人'} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {(staffOptions.data?.staff ?? []).map((person) => (
                              <SelectItem key={person.id} value={person.id}>
                                {person.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {staffOptions.isError && (
                          <p role="alert" className="text-xs text-destructive">
                            {getErrorMessage(staffOptions.error, '人员选项读取失败')}
                          </p>
                        )}
                        {addressEdited && (
                          <p className="text-xs text-muted-foreground">
                            {manager.isFetching
                              ? '正在匹配项目负责人…'
                              : manager.isError
                                ? getErrorMessage(manager.error, '服务网格匹配失败')
                                : '按服务地址自动匹配网格负责人'}
                          </p>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <ReadField label="项目负责人 *" value={
                    editing && addressEdited
                      ? !resolved ? '待地址识别' : manager.isFetching ? '正在匹配…' :
                        manager.isError ? getErrorMessage(manager.error, '服务网格匹配失败') :
                        manager.data?.staffName || '尚未匹配到服务网格的网格员'
                      : document.projectManagerName
                  } />
                )}
                {editing ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">经纬度{canEdit('serviceAddress') ? ' *' : ''}</p>
                    <Input
                      readOnly
                      aria-label="经纬度"
                      value={
                        resolved
                          ? String(resolved.longitude) + '，' + String(resolved.latitude)
                          : '待地址识别'
                      }
                      placeholder="待地址识别"
                    />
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
              </div>
              {canEdit('operatorInfo') ? (
                <FormField
                  control={form.control}
                  name="operatorInfo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>运营/使用方</FormLabel>
                      <DeliveryArchivePicker
                        kind="parties"
                        ariaLabel="运营/使用方"
                        placeholder="请选择运营/使用方"
                        value={field.value ?? ''}
                        disabled={save.isPending}
                        onSelect={(item) => field.onChange(item.name)}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <ReadField label="运营/使用方" value={document.values.operatorInfo || (
                  ticket.dispatchMode === 'none' ? '无需填写' : (
                    <>
                      待调试服务商填写
                      <Link
                        className="ml-2 text-primary hover:underline"
                        to={'/delivery/associate/' + ticket.id}
                      >
                        去关联
                      </Link>
                    </>
                  )
                )} />
              )}
              {canEdit('parkingContact') ? (
                <FormField
                  control={form.control}
                  name="parkingContact"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>现场联系人 *</FormLabel>
                      <DeliveryArchivePicker
                        kind="contacts"
                        ariaLabel="现场联系人"
                        placeholder="请选择现场联系人"
                        value={field.value ?? ''}
                        disabled={save.isPending}
                        onSelect={(item) => {
                          field.onChange(item.name);
                          form.setValue('parkingContactId', item.id, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          form.setValue('operatorInfo', item.organization ?? '', {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                          if (item.phone) {
                            form.setValue('parkingContactPhone', item.phone, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                          }
                        }}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <ReadField label="现场联系人" value={document.values.parkingContact} />
              )}
              {canEdit('parkingContactPhone') ? (
                <FormField
                  control={form.control}
                  name="parkingContactPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>现场联系人联系方式 *</FormLabel>
                      <FormControl>
                        <Input aria-label="现场联系人联系方式" {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <ReadField label="现场联系人联系方式" value={document.values.parkingContactPhone} />
              )}
            </CardContent>
          </Card>
          {editing ? (
            <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-3 rounded-lg border bg-background px-5 py-3">
              <Button
                type="button"
                variant="ghost"
                disabled={save.isPending}
                onClick={() => {
                  if (resolveTimer.current) clearTimeout(resolveTimer.current);
                  ++resolveSequence.current;
                  form.reset(document.values);
                  setAddressEdited(false);
                  setAddressSource('text');
                  setResolveError('');
                  setResolving(false);
                  setResolved(hasStoredAddress ? {
                    ...document.values,
                    longitude: document.values.longitude!,
                    latitude: document.values.latitude!,
                  } : null);
                  setMapOpen(false);
                  setEditing(false);
                  onCancel?.();
                }}
              >
                取消
              </Button>
              <Button type="submit" disabled={save.isPending || !hasEditable}>
                保存工单信息
              </Button>
            </div>
          ) : null}
        </form>
      </Form>
      {mapOpen && <DeliveryLocationPicker
        longitude={form.getValues('longitude') ?? null}
        latitude={form.getValues('latitude') ?? null}
        address={form.getValues('serviceAddress') || ''}
        onClose={() => setMapOpen(false)}
        onSelect={selectLocation}
      />}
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
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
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
  const visible = deliveryRequirementVisibility(query.data);
  return (
    <div className="grid gap-4">
      <DeliveryFieldsForm
        key={`${ticket.id}-${query.data.revision}-${JSON.stringify(query.data.source)}`}
        document={query.data}
        ticket={ticket}
        initiallyEditing={initiallyEditing}
        onSaved={onSaved}
        onCancel={onCancel}
        providerInfo={
          (visible.construction || visible.debugging) ? <Card className="shadow-none">
            <CardHeader className="p-5">
              <CardTitle className="text-sm">服务商信息</CardTitle>
            </CardHeader>
            <CardContent className="p-5 pt-0">
              <DeliveryProviderTransferFields
                document={query.data}
                refresh={async () => {
                  await query.refetch({ throwOnError: true });
                }}
              />
            </CardContent>
          </Card> : null
        }
      />
    </div>
  );
}
