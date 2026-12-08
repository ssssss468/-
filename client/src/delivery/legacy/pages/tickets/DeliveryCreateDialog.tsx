import RegionSelect from './RegionSelect';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import dayjs from 'dayjs';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  SERVICE_LEVELS,
  manualDeliveryCreateSchema,
  readDeliveryFieldValues,
  ACCEPTANCE_REQUIREMENT_LABELS,
  type Contract,
  type Project,
  type DeliveryCreateContext,
  type DeliveryProjectManager,
} from '@shared/delivery-source/api.interface';
import { listContracts } from '@client/src/delivery/legacy/api/archive';
import { listProjects } from '@client/src/delivery/legacy/api/project';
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
import DeliveryLocationPicker from '../ticket-detail/DeliveryLocationPicker';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { useCreateDeliveryTicket } from './useTickets';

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
}
function Picker({ label, valueLabel, children, disabled }: PickProps) {
  return (
    <Popover>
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

export default function DeliveryCreateDialog({ open, onOpenChange }: Props) {
  const create = useCreateDeliveryTicket();
  const [mapOpen, setMapOpen] = useState(false),
    [contractSearch, setContractSearch] = useState(''),
    [projectSearch, setProjectSearch] = useState(''),
    [contractPage, setContractPage] = useState(1),
    [projectPage, setProjectPage] = useState(1);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null),
    [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const contracts = useQuery({
    queryKey: ['delivery-create-contracts', contractSearch, contractPage],
    queryFn: () =>
      listContracts({
        page: contractPage,
        pageSize: 30,
        keyword: contractSearch,
        status: 'effective',
      }),
    retry: false,
  });
  const projects = useQuery({
    queryKey: ['delivery-create-projects', projectSearch, projectPage],
    queryFn: () => listProjects({ page: projectPage, pageSize: 30, keyword: projectSearch }),
    retry: false,
  });
  const form = useForm<Values, unknown, Result>({
    resolver: zodResolver(manualDeliveryCreateSchema),
    defaultValues: {
      contractId: '',
      projectId: '',
      orderNo: '',
      needConstruction: false,
      debugMode: 'none',
      source: {
        salesUserId: '',
        serviceLevel: '',
        surveyTicketNo: '',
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
  ];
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
          params: { province: region[0], city: region[1], district: region[2] },
        })
      ).data,
    enabled: region.every(Boolean),
    retry: false,
  });
  const contextApplied = useRef('');
  useEffect(() => {
    const data = context.data;
    if (!data || data.contractId !== contractId || contextApplied.current === data.contractId)
      return;
    contextApplied.current = data.contractId;
    form.setValue('orderNo', '');
    form.setValue('needConstruction', data.needConstruction);
    form.setValue('debugMode', data.debugMode);
    form.setValue('source', {
      salesUserId: data.source.salesUserId,
      serviceLevel: SERVICE_LEVELS.find(level=>level===data.source.serviceLevel)??'',
      surveyTicketNo: data.source.surveyTicketNo,
      acceptanceRequirement: data.source.acceptanceRequirement,
    });
    if (data.projectId) {
      form.setValue('projectId', data.projectId);
      setSelectedProject(null);
    }
  }, [context.data, contractId, form]);
  const projectId = form.watch('projectId');
  const projectDetail = useQuery({
    queryKey: ['delivery-create-project', projectId],
    queryFn: async () =>
      (await axiosForBackend<Project>({ url: `/api/delivery-migrated/projects/${projectId}`, method: 'GET' })).data,
    enabled: !!projectId && !selectedProject,
    retry: false,
  });
  const project = selectedProject ?? projectDetail.data;
  const addressApplied = useRef('');
  useEffect(() => {
    if (!project || project.id !== projectId || addressApplied.current === project.id) return;
    addressApplied.current = project.id;
    form.setValue('values.province', project.province || '');
    form.setValue('values.city', project.city || '');
    form.setValue('values.district', project.district || '');
    form.setValue('values.serviceAddress', project.address || '');
    form.setValue('values.longitude', null);
    form.setValue('values.latitude', null);
  }, [project, projectId, form]);
  type TextName =
    | 'values.parkingContact'
    | 'values.parkingContactPhone'
    | 'values.operatorInfo'
    | 'values.operatorPhone'
    | 'values.serviceAddress'
    | 'values.province'
    | 'values.city'
    | 'values.district';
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
            <Input {...field} value={field.value || ''} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
  const read = (label: string, value: ReactNode) => (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="min-h-9 rounded-md border bg-muted/20 px-3 py-2 text-sm">{value || '—'}</div>
    </div>
  );
  const source = context.data?.source;
  const sourceBlock = (
    name: 'source.salesUserId' | 'source.surveyTicketNo' | 'source.acceptanceRequirement',
    label: string,
    value: ReactNode,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={() => (
        <FormItem>
          <FormLabel>{label} *</FormLabel>
          <div className="min-h-9 rounded-md border bg-muted/20 px-3 py-2 text-sm">
            {value || '—'}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
  const submit = async (values: Result) => {
    if (!manager.data?.staffId) {
      form.setError('values.province', { message: '请先匹配到有效的服务网格负责人' });
      return;
    }
    try {
      await create.mutateAsync(values);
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
                            {contracts.data?.items.map((item) => (
                              <Button
                                key={item.id}
                                type="button"
                                variant="ghost"
                                className="h-auto w-full justify-start whitespace-normal text-left"
                                onClick={() => {
                                  setSelectedContract(item);
                                  contextApplied.current = '';
                                  form.setValue('contractId', item.id, { shouldValidate: true });
                                  form.setValue('values.serviceMaterialCode', '');
                                }}
                              >
                                {item.docNo} · {item.title}
                              </Button>
                            ))}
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
                <FormField
                  control={form.control}
                  name="projectId"
                  render={() => (
                    <FormItem>
                      <FormLabel>项目名称 *</FormLabel>
                      <Picker
                        label="项目名称"
                        disabled={!!context.data?.projectId}
                        valueLabel={project?.name}
                      >
                        <Input
                          aria-label="搜索项目名称"
                          placeholder="输入项目名称"
                          value={projectSearch}
                          onChange={(event) => {
                            setProjectSearch(event.target.value);
                            setProjectPage(1);
                          }}
                        />
                        {projects.isLoading ? (
                          <Skeleton className="h-24 w-full" />
                        ) : projects.isError ? (
                          <p className="text-sm text-destructive">
                            {getErrorMessage(projects.error, '项目读取失败')}
                          </p>
                        ) : (
                          <div className="max-h-52 overflow-y-auto">
                            {projects.data?.items
                              .filter((item) => item.status !== 'disabled')
                              .map((item) => (
                                <Button
                                  key={item.id}
                                  type="button"
                                  variant="ghost"
                                  className="h-auto w-full justify-start whitespace-normal text-left"
                                  onClick={() => {
                                    setSelectedProject(item);
                                    form.setValue('projectId', item.id, { shouldValidate: true });
                                  }}
                                >
                                  {item.name}
                                </Button>
                              ))}
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={projectPage === 1}
                            onClick={() => setProjectPage((page) => page - 1)}
                          >
                            上一页
                          </Button>
                          <span className="text-xs">第 {projectPage} 页</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={projectPage * 30 >= (projects.data?.total ?? 0)}
                            onClick={() => setProjectPage((page) => page + 1)}
                          >
                            下一页
                          </Button>
                        </div>
                      </Picker>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="orderNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>关联订单 *</FormLabel>
                      <Select value={field.value || undefined} onValueChange={field.onChange} disabled={!context.data?.orderNo}><FormControl><SelectTrigger><SelectValue placeholder="请选择关联订单" /></SelectTrigger></FormControl><SelectContent>{context.data?.orderNo && <SelectItem value={context.data.orderNo}>{context.data.orderNo}</SelectItem>}</SelectContent></Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {sourceBlock(
                  'source.salesUserId',
                  '销售员',
                  source?.salesUserId ? (
                    <UserDisplay value={[source.salesUserId]} size="small" />
                  ) : null,
                )}
                <FormField control={form.control} name="source.serviceLevel" render={({field})=>(<FormItem><FormLabel>服务等级</FormLabel><Select value={field.value||undefined} onValueChange={field.onChange}><FormControl><SelectTrigger aria-label="服务等级"><SelectValue placeholder="请选择服务等级"/></SelectTrigger></FormControl><SelectContent>{SERVICE_LEVELS.map(level=><SelectItem key={level} value={level}>{level}</SelectItem>)}</SelectContent></Select><FormMessage/></FormItem>)}/>
                {read('施工要求', context.data ? (needConstruction ? '需施工' : '无需施工') : null)}
                {read(
                  '调试要求',
                  context.data
                    ? { onsite: '线下调试', remote: '线上调试', none: '无需调试' }[
                        context.data.debugMode
                      ]
                    : null,
                )}
                {sourceBlock(
                  'source.acceptanceRequirement',
                  '验收要求',
                  source?.acceptanceRequirement
                    ? ACCEPTANCE_REQUIREMENT_LABELS[source.acceptanceRequirement]
                    : null,
                )}
                {sourceBlock('source.surveyTicketNo', '勘察单号', source?.surveyTicketNo)}
                <div className="sm:col-span-2">
                  {read(
                    '勘察清单',
                    source?.surveyAttachmentNo === source?.surveyTicketNo &&
                      source?.surveyAttachments.length ? (
                      <div className="space-y-1">
                        {source.surveyAttachments.map((file) => (
                          <a
                            key={file.url}
                            href={file.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block text-primary underline"
                          >
                            {file.name}
                          </a>
                        ))}
                      </div>
                    ) : null,
                  )}
                </div>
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
              <div className="grid gap-4 sm:grid-cols-3">
                <RegionSelect value={{province:region[0]||'',city:region[1]||'',district:region[2]||''}} onChange={(value)=>{for(const key of ['province','city','district'] as const)form.setValue(`values.${key}`,value[key],{shouldDirty:true,shouldValidate:true});form.setValue('values.longitude',null);form.setValue('values.latitude',null);}} errors={{province:form.formState.errors.values?.province?.message,city:form.formState.errors.values?.city?.message,district:form.formState.errors.values?.district?.message}}/>
              </div>
              <FormField
                control={form.control}
                name="values.longitude"
                render={() => (
                  <FormItem>
                    <FormLabel>经纬度 *</FormLabel>
                    <div className="flex gap-2">
                      <Input
                        readOnly
                        aria-label="经纬度"
                        value={
                          form.watch('values.longitude') !== null &&
                          form.watch('values.latitude') !== null
                            ? form.watch('values.longitude') + '，' + form.watch('values.latitude')
                            : ''
                        }
                        placeholder="请选择位置"
                      />
                      <Button type="button" variant="outline" onClick={() => setMapOpen(true)}>
                        选择位置
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {text('values.serviceAddress', '详细地址')}
              <div className="grid gap-4 sm:grid-cols-2">
                {text('values.parkingContact', '车场联系人')}
                {text('values.parkingContactPhone', '车场联系人联系方式')}
                {text('values.operatorInfo', '运营方/使用方信息', false)}
                {text('values.operatorPhone', '运营方/使用方联系方式', false)}
                {read(
                  '项目负责人 *',
                  manager.isFetching ? (
                    <Skeleton className="h-5 w-24" />
                  ) : (
                    manager.data?.staffName || '尚未匹配到网格负责人'
                  ),
                )}
              </div>
              {manager.isError ? (
                <p className="text-sm text-destructive">
                  {getErrorMessage(manager.error, '服务网格匹配失败')}
                </p>
              ) : null}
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
        {mapOpen ? (
          <DeliveryLocationPicker
            longitude={form.getValues('values.longitude') ?? null}
            latitude={form.getValues('values.latitude') ?? null}
            address={form.getValues('values.serviceAddress') || ''}
            onClose={() => setMapOpen(false)}
            onSelect={(location) => {
              for (const key of [
                'province',
                'city',
                'district',
                'serviceAddress',
                'longitude',
                'latitude',
              ] as const)
                form.setValue(`values.${key}`, location[key], {
                  shouldDirty: true,
                  shouldValidate: true,
                });
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
