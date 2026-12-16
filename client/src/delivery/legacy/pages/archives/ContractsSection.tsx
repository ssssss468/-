import { formatDateTime } from '@client/src/delivery/legacy/utils/format';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import {
  Table,
  type TableColumnsType,
} from '@lark-apaas/client-toolkit/antd-table';

import {
  createContract,
  listContracts,
  updateContract,
  updateContractStatus,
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
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import {
  CONTRACT_STATUSES,
  CONTRACT_STATUS_LABELS,
  DEBUG_MODES,
  DEBUG_MODE_LABELS,
  DOC_TYPES,
  DOC_TYPE_LABELS,
  WARRANTY_START_RULES,
  WARRANTY_START_RULE_LABELS,
  type ActiveStatus,
  type Contract,
  type ContractStatus,
  type SaveContractRequest,
} from '@shared/delivery-source/api.interface';
import {
  ArchiveErrorState,
  ArchiveSectionCard,
  ArchiveTableSkeleton,
  StatusTag,
  type StatusTone,
} from './ArchiveShared';
import {
  useDebouncedValue,
  useCustomerOptions,
  useProjectOptions,
} from './useArchiveOptions';

const PAGE_SIZE = 10;

const CONTRACT_STATUS_TONES: Record<ContractStatus, StatusTone> = {
  draft: 'neutral',
  effective: 'success',
  executing: 'info',
  completed: 'success',
  voided: 'danger',
};

const amountSchema = z
  .string()
  .refine(
    (value) => value === '' || /^\d+(\.\d{1,2})?$/.test(value),
    '请输入不小于 0、最多两位小数的金额',
  );

const contractSchema = z.object({
  title: z.string().min(1, '请输入单据标题').max(200, '标题不能超过 200 字'),
  docType: z.enum(DOC_TYPES),
  customerId: z.string().optional(),
  projectId: z.string().optional(),
  projectLocation: z.string().max(255, '项目地点不能超过 255 字').optional(),
  needSiteVisit: z.boolean().default(true),
  debugMode: z.enum(DEBUG_MODES).default('onsite'),
  needConstruction: z.boolean().default(false),
  warrantyStartRule: z.enum(WARRANTY_START_RULES).default('after_acceptance'),
  warrantyMonths: z
    .string()
    .regex(/^\d+$/, '请输入整数月数')
    .refine((value) => Number(value) <= 600, '质保月数不能超过 600'),
  amount: amountSchema,
  status: z.enum(CONTRACT_STATUSES),
  orderNo: z.string().max(64, '订单号不能超过 64 字').optional(),
  crmDocId: z.string().max(64, 'CRM 单据 ID 不能超过 64 字').optional(),
  remark: z.string().max(255, '备注不能超过 255 字').optional(),
});

type ContractFormValues = z.input<typeof contractSchema>;

interface ContractDialogProps {
  contract: Contract | null;
  onClose: () => void;
}

const ContractDialog = ({ contract, onClose }: ContractDialogProps) => {
  const queryClient = useQueryClient();
  const customerOptions = useCustomerOptions();
  const projectOptions = useProjectOptions();
  const form = useForm<ContractFormValues>({
    resolver: zodResolver(contractSchema),
    defaultValues: {
      title: contract?.title ?? '',
      docType: contract?.docType ?? 'opportunity',
      customerId: contract?.customerId ?? undefined,
      projectId: contract?.projectId ?? undefined,
      projectLocation: contract?.projectLocation ?? '',
      needSiteVisit: contract?.needSiteVisit ?? true,
      debugMode: normalizeDebugMode(contract?.debugMode) ?? 'onsite',
      needConstruction: contract?.needConstruction ?? false,
      warrantyStartRule: contract?.warrantyStartRule ?? 'after_acceptance',
      warrantyMonths: String(contract?.warrantyMonths ?? 12),
      amount: contract?.amount ?? '',
      status: contract?.status ?? 'draft',
      orderNo: contract?.orderNo ?? '',
      crmDocId: contract?.crmDocId ?? '',
      remark: contract?.remark ?? '',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (body: SaveContractRequest) =>
      contract ? updateContract(contract.id, body) : createContract(body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'contracts'] });
      queryClient.invalidateQueries({ queryKey: ['archive-options', 'contracts'] });
      toast.success(contract ? '单据已更新' : '单据已创建');
      onClose();
    },
    onError: (error) => toast.error(getErrorMessage(error, '单据保存失败')),
  });

  const onSubmit: SubmitHandler<ContractFormValues> = (values) => {
    const request: SaveContractRequest = {
      title: values.title.trim(),
      docType: values.docType,
      customerId: values.customerId,
      projectId: values.projectId,
      projectLocation: values.projectLocation,
      needSiteVisit: values.needSiteVisit,
      debugMode: values.debugMode,
      needConstruction: values.needConstruction,
      warrantyStartRule: values.warrantyStartRule,
      warrantyMonths: Number(values.warrantyMonths),
      amount: values.amount === '' ? undefined : Number(values.amount),
      status: values.status,
      orderNo: values.orderNo,
      crmDocId: values.crmDocId,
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
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{contract ? '编辑商机 / 合同' : '新建商机 / 合同'}</DialogTitle>
          <DialogDescription>
            单据编号（DOC-年月-序号）由系统自动生成
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    单据标题
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="请输入单据标题" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="docType"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>
                      单据类型
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择单据类型" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DOC_TYPES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {DOC_TYPE_LABELS[value]}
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
                name="status"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>单据状态</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择状态" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CONTRACT_STATUSES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {CONTRACT_STATUS_LABELS[value]}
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
                name="customerId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>关联客户</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择客户" />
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
                name="projectId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>关联项目</FormLabel>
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
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="projectLocation"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>项目地点</FormLabel>
                    <FormControl>
                      <Input placeholder="可选" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>合同金额（元）</FormLabel>
                    <FormControl>
                      <Input inputMode="decimal" placeholder="0.00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="debugMode"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>调试方式</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择调试方式" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DEBUG_MODES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {DEBUG_MODE_LABELS[value]}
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
                name="warrantyStartRule"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>质保起算</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="请选择质保起算规则" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {WARRANTY_START_RULES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {WARRANTY_START_RULE_LABELS[value]}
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
                name="warrantyMonths"
                render={({ field }) => (
                  <FormItem className="w-32">
                    <FormLabel>质保月数</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" placeholder="12" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-6">
              <FormField
                control={form.control}
                name="needSiteVisit"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => field.onChange(checked === true)}
                      />
                    </FormControl>
                    <FormLabel className="font-normal">需要现场勘察</FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="needConstruction"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => field.onChange(checked === true)}
                      />
                    </FormControl>
                    <FormLabel className="font-normal">含施工内容</FormLabel>
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="orderNo"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>订单号</FormLabel>
                    <FormControl>
                      <Input placeholder="可选" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="crmDocId"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>CRM 单据 ID</FormLabel>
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

export const ContractsSection = () => {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const query = useQuery({
    queryKey: ['archive', 'contracts', page, debouncedKeyword],
    queryFn: () =>
      listContracts({ page, pageSize: PAGE_SIZE, keyword: debouncedKeyword }),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { id: string; status: ActiveStatus }) =>
      updateContractStatus(params.id, params.status),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive', 'contracts'] });
      toast.success('单据状态已更新');
    },
    onError: (error) => toast.error(getErrorMessage(error, '状态更新失败')),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (record: Contract) => {
    setEditing(record);
    setDialogOpen(true);
  };

  const columns: TableColumnsType<Contract> = [
    { title: '单据编号', dataIndex: 'docNo', width: 150, fixed: 'left' },
    { title: '标题', dataIndex: 'title', width: 220 },
    {
      title: '类型',
      dataIndex: 'docType',
      width: 110,
      render: (value: Contract['docType']) => DOC_TYPE_LABELS[value],
    },
    {
      title: '客户',
      dataIndex: 'customerName',
      width: 180,
      render: (value: Contract['customerName']) => value ?? '—',
    },
    {
      title: '项目',
      dataIndex: 'projectName',
      width: 180,
      render: (value: Contract['projectName']) => value ?? '—',
    },
    {
      title: '金额（元）',
      dataIndex: 'amount',
      width: 130,
      align: 'right',
      render: (value: Contract['amount']) => {
        const amount = Number(value ?? 0);
        return Number.isFinite(amount) ? amount.toFixed(2) : '—';
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (value: ContractStatus) => (
        <StatusTag
          label={CONTRACT_STATUS_LABELS[value]}
          tone={CONTRACT_STATUS_TONES[value]}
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
                status: record.status === 'voided' ? 'active' : 'disabled',
              })
            }
          >
            {record.status === 'voided' ? '恢复' : '作废'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <ArchiveSectionCard
        title="商机 / 合同"
        description={`共 ${query.data?.total ?? 0} 张单据`}
        searchLabel="搜索单据编号或标题"
        searchPlaceholder="搜索编号 / 标题"
        searchValue={keyword}
        onSearchChange={(value) => {
          setKeyword(value);
          setPage(1);
        }}
        actionLabel="新建单据"
        onAction={openCreate}
      >
        {query.isLoading ? (
          <ArchiveTableSkeleton columns={8} />
        ) : query.isError ? (
          <ArchiveErrorState
            message={getErrorMessage(query.error, '商机合同加载失败')}
            onRetry={() => query.refetch()}
          />
        ) : (
          <Table<Contract>
            rowKey="id"
            columns={columns}
            dataSource={query.data?.items ?? []}
            locale={{ emptyText: '暂无商机或合同' }}
            scroll={{ x: 1200, y: 500 }}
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
        <ContractDialog contract={editing} onClose={() => setDialogOpen(false)} />
      ) : null}
    </>
  );
};
