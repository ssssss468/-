import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import dayjs from 'dayjs';
import { debugModeLabel, normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { erpContractStatusLabel, erpContractStatusRejectMessage } from '@shared/delivery-source/erp-contract-status';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  SERVICE_LEVELS,
  manualDeliveryCreateSchema,
  readDeliveryFieldValues,
  ACCEPTANCE_REQUIREMENT_LABELS,
  type DeliveryCreateContext,
  type DeliveryProjectManager,
} from '@shared/delivery-source/api.interface';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import {
  Dialog,
  DialogContent,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@client/src/delivery/legacy/components/ui/popover';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { useCreateDeliveryTicket } from './useTickets';
import DeliveryLocationPicker, { type PickedLocation } from '../ticket-detail/DeliveryLocationPicker';
import DeliveryArchivePicker from '../../../DeliveryArchivePicker';

interface ResolvedAddress {
  province: string;
  city: string;
  district: string;
  town: string;
  serviceAddress: string;
  longitude: number;
  latitude: number;
}

type Values = z.input<typeof manualDeliveryCreateSchema>;
type Result = z.output<typeof manualDeliveryCreateSchema>;
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}
interface PickProps {
  label: string;
  valueLabel?: string;
  children: ReactNode;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}
function Picker({ label, valueLabel, children, disabled, open, onOpenChange }: PickProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="w-full justify-start truncate font-normal"
          aria-label={label}
        >
          {valueLabel || '请选择' + label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 space-y-3">
        {children}
      </PopoverContent>
    </Popover>
  );
}

interface ErpContractItem {
  recordId: string;
  docNo: string;
  title: string;
  customerName: string | null;
  approvalStatus: string;
  owner: string | null;
  salesName?: string | null;
  /** ERP 订单交货地点（CRM_Contract.F_ora_Remarks1）。 */
  deliveryAddress?: string | null;
}
interface ContractListResult {
  items: ErpContractItem[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}
const CONTRACT_SEARCH_CACHE_MS = 60_000;
const contractSearchCache = new Map<string, { expires: number; value: ContractListResult }>();
const contractSearchPending = new Map<string, Promise<ContractListResult>>();
function loadContractSearch(keyword: string, page: number): Promise<ContractListResult> {
  const key = [keyword.trim(), page].join('|');
  const cached = contractSearchCache.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
  const pending = contractSearchPending.get(key);
  if (pending) return pending;
  const request = axiosForBackend<ContractListResult>({
    url: '/api/delivery-migrated/delivery/erp-contracts',
    method: 'GET',
    params: { keyword: keyword.trim(), page, pageSize: 30 },
  }).then((response) => {
    const value = response.data;
    if (contractSearchCache.size >= 100) contractSearchCache.clear();
    contractSearchCache.set(key, { expires: Date.now() + CONTRACT_SEARCH_CACHE_MS, value });
    return value;
  });
  contractSearchPending.set(key, request);
  const cleanup = () => {
    if (contractSearchPending.get(key) === request) contractSearchPending.delete(key);
  };
  void request.then(cleanup, cleanup);
  return request;
}

export default function DeliveryCreateDialog({ open, onOpenChange }: Props) {
  const create = useCreateDeliveryTicket();
  const [mapOpen, setMapOpen] = useState(false);
  useEffect(() => {
    if (!open) setMapOpen(false);
    if (!open) setContractOpen(false);
  }, [open]);
  const [contractSearch, setContractSearch] = useState(''),
    [debouncedContractSearch, setDebouncedContractSearch] = useState(''),
    [contractPage, setContractPage] = useState(1),
    [contractOpen, setContractOpen] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedContractSearch(contractSearch.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [contractSearch]);
  const [selectedContract, setSelectedContract] = useState<ErpContractItem | null>(null);
  /* 服务地址单字段识别状态：识别中、错误信息、已识别结果、序列号（忽略乱序返回）。 */
  const [resolving, setResolving] = useState(false),
    [resolveError, setResolveError] = useState(''),
    [resolved, setResolved] = useState<ResolvedAddress | null>(null);
  const resolveSequence = useRef(0),
    resolveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contracts = useQuery({
    queryKey: ['delivery-create-erp-contracts', debouncedContractSearch, contractPage],
    queryFn: () => loadContractSearch(debouncedContractSearch, contractPage),
    enabled: open && contractOpen,
    retry: false,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const form = useForm<Values, unknown, Result>({
    resolver: zodResolver(manualDeliveryCreateSchema),
    defaultValues: {
      contractId: '',
      projectId: '',
      needConstruction: false,
      debugMode: 'none',
      source: {
        salesUserId: '',
        salesName: '',
        serviceLevel: '',
        acceptanceRequirement: null,
      },
      values: readDeliveryFieldValues({}),
    },
  });
  const contractId = form.watch('contractId'),
    needConstruction = form.watch('needConstruction');
  const region = [
    form.watch('values.province'),
    form.watch('values.city'),
    form.watch('values.district'),
    form.watch('values.town'),
  ];
  /**
   * 服务地址单字段识别：停止输入 600ms 后自动请求；
   * 修改地址立即失效旧结果并清空行政区坐标；乱序响应按序列号丢弃。
   * 输入框保留用户原文（serviceAddress 不回写识别结果），识别只回填行政区与坐标。
   */
  const resolveAddress = useCallback((rawAddress: string, immediate = false) => {
    const address = rawAddress.trim();
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    const request = ++resolveSequence.current;
    form.setValue('addressSource', 'text');
    setResolving(false);
    setResolved(null);
    setResolveError('');
    for (const key of ['province', 'city', 'district', 'town'] as const)
      form.setValue(`values.${key}`, '', { shouldDirty: true });
    form.setValue('values.longitude', null, { shouldDirty: true });
    form.setValue('values.latitude', null, { shouldDirty: true });
    if (!address) return;
    const run = async () => {
      setResolving(true);
      try {
        const { data } = await axiosForBackend.get<ResolvedAddress>('/api/delivery-migrated/maps/geocode', {
          params: { address },
        });
        if (request !== resolveSequence.current) return; // 乱序返回，丢弃
        setResolved(data);
        setResolveError('');
        for (const key of ['province', 'city', 'district', 'town'] as const)
          form.setValue(`values.${key}`, data[key], { shouldDirty: true, shouldValidate: true });
        form.setValue('values.longitude', data.longitude, { shouldDirty: true, shouldValidate: true });
        form.setValue('values.latitude', data.latitude, { shouldDirty: true, shouldValidate: true });
      } catch (cause) {
        if (request !== resolveSequence.current) return;
        setResolveError(getErrorMessage(cause, '地址识别失败，请修改地址后重试'));
      } finally {
        if (request === resolveSequence.current) setResolving(false);
      }
    };
    if (immediate) void run();
    else resolveTimer.current = setTimeout(() => void run(), 600);
  }, [form]);
  const selectLocation = (location: PickedLocation) => {
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    ++resolveSequence.current;
    setResolving(false);
    setResolveError('');
    setResolved(location);
    form.setValue('addressSource', 'map');
    form.setValue('values', { ...form.getValues('values'), ...location }, { shouldDirty: true, shouldValidate: true });
    form.clearErrors('values.serviceAddress');
  };
  useEffect(
    () => () => {
      if (resolveTimer.current) clearTimeout(resolveTimer.current);
      ++resolveSequence.current;
    },
    [],
  );
  const context = useQuery({
    queryKey: ['delivery-create-context', contractId],
    queryFn: async () =>
      (
        await axiosForBackend<DeliveryCreateContext>({
          url: `/api/delivery-migrated/delivery/contracts/${contractId}/create-context`,
          method: 'GET',
        })
      ).data,
    enabled: !!contractId,
    retry: false,
  });
  const manager = useQuery({
    queryKey: ['delivery-create-manager', ...region],
    queryFn: async () =>
      (
        await axiosForBackend<DeliveryProjectManager>({
          url: '/api/delivery-migrated/delivery/project-manager',
          method: 'GET',
          params: { province: region[0], city: region[1], district: region[2], town: region[3] },
        })
      ).data,
    enabled: region.slice(0,3).every(Boolean),
    retry: false,
  });
  const contextApplied = useRef('');
  const autoAddress = useRef('');
  useEffect(() => {
    const data = context.data;
    if (!data || data.contractId !== contractId || contextApplied.current === data.contractId)
      return;
    contextApplied.current = data.contractId;
    form.setValue('needConstruction', data.needConstruction);
    form.setValue('debugMode', normalizeDebugMode(data.debugMode) ?? data.debugMode);
    form.setValue('source', {
      salesUserId: data.source.salesUserId,
      salesName: data.source.salesName ?? '',
      serviceLevel: SERVICE_LEVELS.find(level=>level===data.source.serviceLevel)??'',
      acceptanceRequirement: data.source.acceptanceRequirement,
    });
    form.setValue('projectId', '');
    const deliveryAddress = (data.source.deliveryAddress ?? '').trim();
    if (deliveryAddress) {
      autoAddress.current = deliveryAddress;
      form.setValue('values.serviceAddress', deliveryAddress, { shouldDirty: true, shouldValidate: true });
      resolveAddress(deliveryAddress, true);
    } else if (autoAddress.current && (form.getValues('values.serviceAddress') ?? '').trim() === autoAddress.current) {
      autoAddress.current = '';
      form.setValue('values.serviceAddress', '', { shouldDirty: true });
      resolveAddress('', true);
    }
  }, [context.data, contractId, form, resolveAddress]);
  type TextName =
    | 'values.parkingContact'
    | 'values.parkingContactPhone';
  const text = (name: TextName, label: string, required = true) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>
            {label}
            {required ? ' *' : ''}
          </FormLabel>
          <FormControl>
            <Input {...field} value={field.value || ''} aria-required={required} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
  /* emptyLabel：合同自动带出的三项要求取空时展示空（用户在创建页不可编辑）；默认仍为 — */
  const read = (label: string, value: ReactNode, emptyLabel = '—') => (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="min-h-9 rounded-md border bg-muted/20 px-3 py-2 text-sm">{value || emptyLabel}</div>
    </div>
  );
  const source = context.data?.source;
  const sourceBlock = (
    name: 'source.salesUserId' | 'source.acceptanceRequirement',
    label: string,
    value: ReactNode,
    opts?: { required?: boolean; emptyLabel?: string },
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={() => (
        <FormItem>
          <FormLabel>{label}{opts?.required === false ? '' : ' *'}</FormLabel>
          <div className="min-h-9 rounded-md border bg-muted/20 px-3 py-2 text-sm">
            {value || (opts?.emptyLabel ?? '—')}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
  const submit = async (values: Result) => {
    if (!resolved) {
      form.setError('values.serviceAddress', {
        message: resolving ? '正在识别服务地址…' : resolveError || '请填写服务地址并等待自动识别完成',
      });
      return;
    }
    if (manager.isFetching || !manager.data?.staffId) {
      form.setError('values.serviceAddress', { message: values.values.town ? '服务地址未匹配到启用的网格员，请核对地址或网格配置' : '地址未能识别出所属行政区，请补充更详细的地址以确定网格员' });
      return;
    }
    try {
      /* 勘察工单已取消：创建页提交 body 不携带勘察单号 surveyTicketNo（后端字段保留，移动端同样不提交）。 */
      const { surveyTicketNo: _surveyTicketNo, ...source } = values.source;
      await create.mutateAsync({ ...values, source } as Result);
      onOpenChange(false);
    } catch {
      /* Mutation reports the server error. */
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!create.isPending) onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>新建交付工单</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-6" onSubmit={form.handleSubmit(submit)}>
            <section className="space-y-4">
              <h3 className="border-b pb-2 text-sm font-semibold">基础信息</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="contractId"
                  render={() => (
                    <FormItem>
                      <FormLabel>销售合同 *</FormLabel>
                      <Picker
                        label="销售合同"
                        open={contractOpen}
                        onOpenChange={setContractOpen}
                        valueLabel={
                          selectedContract
                            ? selectedContract.docNo + ' · ' + selectedContract.title
                            : undefined
                        }
                      >
                        <Input
                          aria-label="搜索销售合同"
                          placeholder="输入合同号或名称"
                          value={contractSearch}
                          onChange={(event) => {
                            setContractSearch(event.target.value);
                            setContractPage(1);
                          }}
                        />
                        {contracts.isLoading ? (
                          <Skeleton className="h-24 w-full" />
                        ) : contracts.isError ? (
                          <p className="text-sm text-destructive">
                            {getErrorMessage(contracts.error, '销售合同读取失败')}
                          </p>
                        ) : (
                          <div className="max-h-52 overflow-y-auto">
                            {contracts.data?.items.filter((item) => Boolean(item.docNo)).map((item) => (
                              <Button
                                key={item.recordId}
                                type="button"
                                variant="ghost"
                                className="h-auto w-full min-w-0 justify-start whitespace-normal break-words text-left"
                                onClick={async () => {
                                  const reject = erpContractStatusRejectMessage(item.approvalStatus);
                                  if (reject) {
                                    form.setError('contractId', { message: reject });
                                    return;
                                  }
                                  try {
                                    const ensured = (
                                      await axiosForBackend<{ contractId: string | null; created: boolean; error?: string }>({
                                        url: '/api/delivery-migrated/delivery/erp-contracts/ensure',
                                        method: 'POST',
                                        data: item,
                                      })
                                    ).data;
                                    if (!ensured.contractId) throw new Error(ensured.error || '合同同步失败，请重试');
                                    setSelectedContract(item);
                                    setContractOpen(false);
                                    contextApplied.current = '';
                                    form.setValue('contractId', ensured.contractId, { shouldValidate: true });
                                    form.setValue('values.serviceMaterialCode', '');
                                  } catch (error) {
                                    form.setError('contractId', {
                                      message: getErrorMessage(error, error instanceof Error && error.message ? error.message : '销售合同同步失败'),
                                    });
                                  }
                                }}
                              >
                                {item.docNo} · {item.title}{item.customerName ? '（' + item.customerName + '）' : ''} · {erpContractStatusLabel(item.approvalStatus)}
                              </Button>
                            ))}
                            {contracts.data && !contracts.data.items.some((item) => Boolean(item.docNo)) && (
                              <p className="px-2 py-1 text-sm text-muted-foreground">未找到匹配的销售合同</p>
                            )}
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={contractPage === 1}
                            onClick={() => setContractPage((page) => page - 1)}
                          >
                            上一页
                          </Button>
                          <span className="text-xs">第 {contractPage} 页</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={contractPage * 30 >= (contracts.data?.total ?? 0)}
                            onClick={() => setContractPage((page) => page + 1)}
                          >
                            下一页
                          </Button>
                        </div>
                      </Picker>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {sourceBlock(
                  'source.salesUserId',
                  '销售员',
                  source?.salesUserId ? (
                    <UserDisplay value={[source.salesUserId]} size="small" />
                  ) : form.watch('source.salesName') ? (
                    form.watch('source.salesName')
                  ) : null,
                )}
                {read('施工要求', context.data ? (needConstruction ? '需施工' : '无需施工') : null, '')}
                {read(
                  '调试要求',
                  context.data
                    ? debugModeLabel(context.data.debugMode)
                    : null,
                  '',
                )}
                {sourceBlock(
                  'source.acceptanceRequirement',
                  '验收要求',
                  source?.acceptanceRequirement
                    ? ACCEPTANCE_REQUIREMENT_LABELS[source.acceptanceRequirement]
                    : null,
                  { required: false, emptyLabel: '' },
                )}
              </div>
              {context.isLoading ? (
                <Skeleton className="h-10 w-full" />
              ) : context.isError ? (
                <p className="text-sm text-destructive">
                  {getErrorMessage(context.error, '合同来源读取失败')}
                </p>
              ) : null}
            </section>
            <section className="space-y-4">
              <h3 className="border-b pb-2 text-sm font-semibold">服务信息</h3>
              <FormField
                control={form.control}
                name="values.serviceAddress"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>服务地址 *</FormLabel>
                    <div className="flex items-start gap-2">
                      <FormControl>
                        <Input
                          className="min-w-0 flex-1"
                          aria-label="服务地址"
                          disabled={create.isPending}
                          placeholder="输入或粘贴完整地址，如：广东省深圳市南山区粤海街道软件园"
                          value={field.value || ''}
                          onChange={(event) => {
                            field.onChange(event.target.value);
                            resolveAddress(event.target.value);
                          }}
                        />
                      </FormControl>
                      <Button type="button" variant="outline" disabled={create.isPending} onClick={() => setMapOpen(true)}>地图选址</Button>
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
                            onClick={() => resolveAddress(field.value || '', true)}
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
              <div>
                {read(
                  '项目负责人 *',
                  manager.isFetching ? (
                    <Skeleton className="h-5 w-24" />
                  ) : (
                    manager.data?.staffName || '尚未匹配到服务网格的网格员'
                  ),
                )}
              </div>
              {manager.isError ? (
                <p className="text-sm text-destructive">
                  {getErrorMessage(manager.error, '服务网格匹配失败')}
                </p>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="values.parkingContact"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>现场联系人 *</FormLabel>
                      <DeliveryArchivePicker
                        kind="contacts"
                        ariaLabel="现场联系人"
                        placeholder="请选择现场联系人"
                        value={field.value || ''}
                        disabled={create.isPending}
                        onSelect={(item) => {
                          form.setValue('values.parkingContactId', item.id, {
                            shouldDirty: true,
                            shouldValidate: false,
                          });
                          form.setValue('values.operatorInfo', item.organization ?? '', {
                            shouldDirty: true,
                            shouldValidate: false,
                          });
                          if (item.phone) {
                            form.setValue('values.parkingContactPhone', item.phone, {
                              shouldDirty: true,
                              shouldValidate: false,
                            });
                          }
                          form.setValue('values.parkingContact', item.name, {
                            shouldDirty: true,
                            shouldTouch: true,
                            shouldValidate: true,
                          });
                        }}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {text('values.parkingContactPhone', '现场联系人联系方式')}
                <FormField
                  control={form.control}
                  name="values.operatorInfo"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>运营/使用方</FormLabel>
                      <FormControl>
                        <Input
                          readOnly
                          value={field.value || ''}
                          placeholder="选择已有联系人后自动带出所属单位"
                          aria-label="运营/使用方"
                          className="bg-muted/20"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
            </section>
            {needConstruction ? (
              <section className="space-y-4">
                <h3 className="border-b pb-2 text-sm font-semibold">施工计划</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(['plannedConstructionStart', 'plannedConstructionEnd'] as const).map((name) => (
                    <FormField
                      key={name}
                      control={form.control}
                      name={`values.${name}`}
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
                                    event.target.value ? dayjs(event.target.value).toISOString() : '',
                                  )
                                }
                              />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
                </div>
              </section>
            ) : null}
            <DialogFooter className="sticky -bottom-6 border-t bg-background py-4">
              <Button
                type="button"
                variant="outline"
                disabled={create.isPending}
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={
                  create.isPending || context.isFetching || manager.isFetching || context.isError
                }
              >
                {create.isPending ? '创建中…' : '创建工单'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
        {mapOpen && <DeliveryLocationPicker
          longitude={form.getValues('values.longitude') ?? null}
          latitude={form.getValues('values.latitude') ?? null}
          address={form.getValues('values.serviceAddress') || ''}
          onClose={() => setMapOpen(false)}
          onSelect={selectLocation}
        />}
      </DialogContent>
    </Dialog>
  );
}
