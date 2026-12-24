import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { ArrowLeft, FileText, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@client/src/components/ui/button';
import { Skeleton } from '@client/src/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import type {
  LicenseApprovalProgressNode,
  LicenseDetailData,
  LicenseItem,
} from '@shared/delivery-source/license.interface';
import type { LicenseAuthorizationResult } from '@shared/delivery-source/license-authorization';
import {
  licenseAttachmentsError,
  type LicenseAttachment,
} from '@shared/delivery-source/license-attachments';
import {
  LICENSE_PARK_CODE_STATUS_LABELS,
  type LicenseParkCodeBackfillState,
} from '@shared/delivery-source/license-parkcode-backfill';
import LicenseApprovalProgress from '../../licenses/LicenseApprovalProgress';
import LicenseAuthorizationForm from '../../licenses/LicenseAuthorizationForm';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import {
  hasSavedValue,
  licenseDetailRows,
  licenseStatusTone,
  readLicenseMobileError,
  savedDateTime,
  savedText,
} from './license-mobile-utils';

interface LicenseMobileDetailProps {
  row: LicenseItem;
  onBack: () => void;
  onChanged: () => void;
  onEdit: (detail: LicenseDetailData) => void;
}

interface ProgressPayload {
  list_data?: Array<{ title: string; description?: string }>;
  nodes?: LicenseApprovalProgressNode[];
  approval_name?: string;
}

type ConfirmAction = 'cancel' | 'relaunch';

const RECORD_LABELS: Record<string, string> = {
  channel_code: '通道编码', channel_id: '通道ID', remaining: '剩余数量', entry_id: '分录ID', material_id: '物料ID',
  erp_number: 'ERP单号', order_no: 'ERP单号', material_name: '物料名称', material_code: '物料编码',
  channel_name: '通道名称', channel_mac: 'MAC地址', use_count: '使用数量', quantity: '使用数量',
  id: '通道ID', name: '通道名称', code: '通道编码', entranceName: '通道名称', customCode: '通道编码',
  pro_name: '子系统名称', related_project_name: '项目名称', park_code: '车场编码',
  subsystem_id: '子系统ID', software_type: '软件类型', file_list: '附件资料',
};

function DetailGrid({ rows }: { rows: Array<{ label: string; value: string }> }) {
  if (!rows.length) return null;
  return (
    <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
      {rows.map(row => (
        <div key={row.label} className="contents">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="whitespace-pre-wrap break-words text-foreground">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="license-mobile-card space-y-3 p-4">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function SavedRecords({ label, value }: { label: string; value: unknown }) {
  if (!hasSavedValue(value)) return null;
  const records = Array.isArray(value) && value.every(item => item && typeof item === 'object' && !Array.isArray(item))
    ? value as Record<string, unknown>[]
    : null;
  if (!records) {
    return <InfoCard title={label}><p className="whitespace-pre-wrap break-words text-sm">{savedText(value)}</p></InfoCard>;
  }
  const keys = [...new Set(records.flatMap(record => Object.keys(record)))].filter(key => key !== 'subsystem_ref');
  return (
    <InfoCard title={label}>
      <div className="space-y-3">
        {records.map((record, index) => (
          <div key={index} className="space-y-2 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
            <p className="text-xs font-medium text-muted-foreground">第 {index + 1} 项</p>
            <DetailGrid rows={keys.filter(key => hasSavedValue(record[key])).map(key => ({
              label: key === 'software_type'
                ? '软件类型'
                : RECORD_LABELS[key] ?? key,
              value: savedText(record[key]),
            }))} />
          </div>
        ))}
      </div>
    </InfoCard>
  );
}

function AuthorizationResultCard({ result }: { result: LicenseAuthorizationResult }) {
  const files = [
    ...(result.files ?? []),
    ...(result.channels ?? []).flatMap(channel => channel.file_list ?? []),
  ];
  return (
    <InfoCard title={result.kind === 'platform' ? '平台开通记录' : '授权结果'}>
      <p className="text-sm text-muted-foreground">
        {result.operatorName || '—'} · {result.completedAt ? savedDateTime(result.completedAt) : '—'}
      </p>
      {result.explanation && <p className="whitespace-pre-wrap break-words text-sm">{result.explanation}</p>}
      {!licenseAttachmentsError(files) && files.length > 0 && (
        <div className="grid grid-cols-1 gap-2">
          {files.map(file => (
            <TicketAttachment key={file.filePath} name={file.name} url={file.url} />
          ))}
        </div>
      )}
    </InfoCard>
  );
}

function ProgressSkeleton() {
  return (
    <div className="license-mobile-card space-y-4 p-4" aria-busy="true">
      {[0, 1, 2].map(item => (
        <div key={item} className="flex gap-3">
          <Skeleton className="size-6 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function LicenseMobileDetail({
  row,
  onBack,
  onChanged,
  onEdit,
}: LicenseMobileDetailProps) {
  const [tab, setTab] = useState<'info' | 'progress'>('info');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [authorizing, setAuthorizing] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['mobile-license-detail', row.id],
    queryFn: async () => {
      const response = await http.post<{ data: { license_data: LicenseDetailData } }>(
        '/api/delivery-migrated/software-licenses/detail',
        { id: row.id },
      );
      if (response.status === 403) throw new Error('当前账号无软件授权申请权限');
      const data = response.data?.data?.license_data;
      if (!data || typeof data !== 'object') throw new Error('授权详情数据不完整');
      return data;
    },
    retry: false,
    refetchOnWindowFocus: 'always',
  });

  const progressQuery = useQuery({
    queryKey: ['mobile-license-progress', row.id],
    queryFn: async () => {
      const response = await http.post<{ data: ProgressPayload }>(
        '/api/delivery-migrated/software-licenses/progress',
        { apply_id: row.id },
      );
      if (response.status === 403) throw new Error('当前账号无软件授权申请权限');
      return response.data?.data ?? {};
    },
    enabled: tab === 'progress' && !!detailQuery.data,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const actionMutation = useMutation({
    mutationFn: async (action: ConfirmAction) => {
      const response = await http.post(`/api/delivery-migrated/software-licenses/${action}`, { id: row.id });
      if (response.status === 403) throw new Error('当前账号无软件授权申请权限');
      return response.data;
    },
    retry: false,
    onSuccess: (_data, action) => {
      toast.success(action === 'cancel' ? '申请已撤回' : '申请已重新发起');
      setConfirmAction(null);
      void detailQuery.refetch();
      void progressQuery.refetch();
      onChanged();
    },
    onError: error => {
      toast.error(readLicenseMobileError(error, '操作失败，请稍后重试'));
    },
  });

  const detail: LicenseDetailData = detailQuery.data ?? {};
  const status = typeof detail.apply_status_code === 'number'
    ? detail.apply_status_code : row.apply_status_code;
  const isApplicant = row.is_applicant === true;
  const canModify = isApplicant && [5, 6].includes(status ?? -1);
  const canCancel = isApplicant && status === 1 && detail.feishu_status === 'PENDING';
  const canRelaunch = isApplicant && [0, 5, 6].includes(status ?? -1);
  const canAuthorize = Boolean(detail.handel_license_status ?? row.handel_license_status);
  const licenseCode = hasSavedValue(detail.license_code) ? String(detail.license_code) : (row.license_code ?? '未生成编号');
  const projectName = hasSavedValue(detail.project_name) ? String(detail.project_name) : (row.project_name || '未命名软件授权申请');
  const statusLabel = hasSavedValue(detail.apply_status) ? String(detail.apply_status) : (row.apply_status || '未知状态');
  const applyType = hasSavedValue(detail.apply_type) ? String(detail.apply_type) : (row.apply_type || '软件授权申请');
  const applyUser = hasSavedValue(detail.apply_user) ? String(detail.apply_user) : (row.apply_user || '—');
  const applyTime = detail.apply_time ?? row.apply_time;
  const remark = hasSavedValue(detail.remark) ? String(detail.remark) : (row.remark || '');
  const parkState = detail.parkcode_backfill as LicenseParkCodeBackfillState | null | undefined;
  const fileList = Array.isArray(detail.file_list) && !licenseAttachmentsError(detail.file_list)
    ? detail.file_list as LicenseAttachment[] : [];
  const authorizationResult = detail.authorization_result as LicenseAuthorizationResult | null | undefined;

  return (
    <div>
      <header className="mb-4 flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label="返回申请列表" onClick={onBack}>
          <ArrowLeft className="size-5" aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">软件授权申请</p>
          <h1 className="truncate text-lg font-semibold">申请详情</h1>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="刷新申请详情"
          disabled={detailQuery.isFetching}
          onClick={() => { void detailQuery.refetch(); if (tab === 'progress') void progressQuery.refetch(); }}
        >
          <RefreshCw className={`size-5 ${detailQuery.isFetching ? 'animate-spin' : ''}`} aria-hidden />
        </Button>
      </header>

      {detailQuery.isPending ? (
        <div className="space-y-4" aria-busy="true">
          <div className="license-mobile-card space-y-3 p-4">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
          <div className="license-mobile-card space-y-3 p-4">
            {[0, 1, 2, 3, 4].map(item => <Skeleton key={item} className="h-4 w-full" />)}
          </div>
        </div>
      ) : detailQuery.isError ? (
        <div className="license-mobile-card space-y-3 p-6 text-center">
          <p role="alert" className="text-sm text-destructive">
            {readLicenseMobileError(detailQuery.error, '授权详情读取失败，请稍后重试')}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void detailQuery.refetch()}>
            重新加载
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <section className="license-mobile-card space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-muted-foreground">
                  {licenseCode}
                </p>
                <h2 className="mt-1 break-words text-lg font-semibold leading-snug">
                  {projectName}
                </h2>
              </div>
              <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-medium ${licenseStatusTone(status)}`}>
                {statusLabel}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>{applyType}</span>
              <span>{applyUser}</span>
              <span>{savedDateTime(applyTime)}</span>
            </div>
            {remark && (
              <p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-sm text-foreground">
                备注：{remark}
              </p>
            )}
            {(canModify || canCancel || canRelaunch || canAuthorize) && (
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                {canModify && (
                  <Button type="button" size="sm" className="min-h-10 flex-1" onClick={() => onEdit(detail)}>
                    修改申请
                  </Button>
                )}
                {canCancel && (
                  <Button type="button" variant="outline" size="sm" className="min-h-10 flex-1" onClick={() => setConfirmAction('cancel')}>
                    撤回申请
                  </Button>
                )}
                {canRelaunch && (
                  <Button type="button" size="sm" className="min-h-10 flex-1" onClick={() => setConfirmAction('relaunch')}>
                    重新发起
                  </Button>
                )}
                {canAuthorize && (
                  <Button type="button" variant={authorizing ? 'outline' : 'default'} size="sm" className="min-h-10 flex-1"
                    onClick={() => setAuthorizing(value => !value)}>
                    {authorizing ? '收起授权办理' : '授权办理'}
                  </Button>
                )}
              </div>
            )}
          </section>

          {authorizing && canAuthorize && (
            <section className="license-mobile-card space-y-3 p-4">
              <h2 className="text-base font-semibold">授权办理</h2>
              <LicenseAuthorizationForm
                detail={detail}
                onSaved={() => {
                  setAuthorizing(false);
                  toast.success('授权结果已保存');
                  void detailQuery.refetch();
                  onChanged();
                }}
              />
            </section>
          )}

          <div className="license-mobile-tabs" role="tablist" aria-label="申请详情视图">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'info'}
              className={tab === 'info' ? 'text-primary' : 'text-muted-foreground'}
              onClick={() => setTab('info')}
            >
              申请信息
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'progress'}
              className={tab === 'progress' ? 'text-primary' : 'text-muted-foreground'}
              onClick={() => setTab('progress')}
            >
              审批进度
            </button>
          </div>

          {tab === 'info' ? (
            <>
              <InfoCard title="申请信息">
                <DetailGrid rows={licenseDetailRows(detail)} />
              </InfoCard>

              <InfoCard title="车场编码与回填">
                <DetailGrid rows={[
                  { label: '提交时车场编码', value: savedText(detail.submitted_park_code) },
                  { label: '当前正式车场编码', value: savedText(detail.park_code) },
                ]} />
                {parkState && (
                  <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                    <div>
                      <p className="text-sm font-medium">
                        ParkCode自动回填：{LICENSE_PARK_CODE_STATUS_LABELS[parkState.status] ?? parkState.status}
                      </p>
                      <p className="mt-1 break-words text-sm text-muted-foreground">{parkState.message}</p>
                    </div>
                    <DetailGrid rows={[
                      { label: '来源审批实例', value: parkState.instanceCode || '—' },
                      { label: '最近处理时间', value: savedDateTime(parkState.lastAttemptAt) },
                      { label: '回填完成时间', value: savedDateTime(parkState.completedAt) },
                    ]} />
                    {Array.isArray(parkState.results) && parkState.results.length > 0 && (
                      <div className="space-y-2">
                        {parkState.results.map(result => (
                          <div key={result.targetId} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                            <p className="font-medium">
                              {result.source === 'main' ? '主子系统' : `延期第${(result.rowIndex ?? 0) + 1}项`}
                            </p>
                            <p className="mt-1 text-muted-foreground">
                              审批编码：{result.approvedCode || '—'} · 正式编码：{result.officialCode || '—'}
                            </p>
                            <p className="mt-1 break-words">{result.message}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">实际授权结果按原办理流程单独记录。</p>
                  </div>
                )}
              </InfoCard>

              <SavedRecords label="申请通道" value={detail.channel_result} />
              <SavedRecords label="ERP订单明细" value={detail.erp_order_list} />
              <SavedRecords label="其他申请延期子系统" value={detail.extension_projects} />
              <SavedRecords
                label="云通道明细"
                value={detail.channel_rows ?? detail.cloud_channel_rows ?? detail.cloud_channel_ids}
              />

              {fileList.length > 0 && (
                <InfoCard title="申请文件">
                  <div className="grid grid-cols-1 gap-2">
                    {fileList.map(file => (
                      <TicketAttachment key={file.filePath} name={file.name} url={file.url} />
                    ))}
                  </div>
                </InfoCard>
              )}

              {authorizationResult && <AuthorizationResultCard result={authorizationResult} />}

              {detail.activation_code && (
                <InfoCard title="授权激活码">
                  <p className="whitespace-pre-wrap break-all rounded-lg bg-slate-50 p-3 font-mono text-sm">
                    {String(detail.activation_code)}
                  </p>
                </InfoCard>
              )}
            </>
          ) : progressQuery.isPending ? (
            <ProgressSkeleton />
          ) : progressQuery.isError ? (
            <div className="license-mobile-card space-y-3 p-6 text-center">
              <p role="alert" className="text-sm text-destructive">
                {readLicenseMobileError(progressQuery.error, '审批进度读取失败，请稍后重试')}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => void progressQuery.refetch()}>
                重新加载
              </Button>
            </div>
          ) : progressQuery.data?.nodes?.length ? (
            <section className="license-mobile-card p-4">
              <LicenseApprovalProgress
                approvalName={progressQuery.data.approval_name}
                nodes={progressQuery.data.nodes}
              />
            </section>
          ) : progressQuery.data?.list_data?.length ? (
            <section className="license-mobile-card space-y-3 p-4">
              <h2 className="text-base font-semibold">审批进度</h2>
              <div className="space-y-3">
                {progressQuery.data.list_data.map((item, index) => (
                  <div key={`${item.title}-${index}`} className="flex gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <span className="mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium">{item.title}</p>
                      {item.description && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">{item.description}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <div className="license-mobile-card p-6 text-center">
              <FileText className="mx-auto size-8 text-muted-foreground" aria-hidden />
              <p className="mt-2 text-sm text-muted-foreground">尚未读取到审批进度</p>
            </div>
          )}
        </div>
      )}

      <Dialog open={!!confirmAction} onOpenChange={open => { if (!open) setConfirmAction(null); }}>
        <DialogContent className="delivery-dialog">
          <DialogHeader>
            <DialogTitle>{confirmAction === 'cancel' ? '撤回软件授权申请？' : '重新发起软件授权申请？'}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {confirmAction === 'cancel'
              ? '撤回后将停止当前审批，可在申请列表查看状态。'
              : '重新发起后将按当前申请资料重新提交审批。'}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={actionMutation.isPending} onClick={() => setConfirmAction(null)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={actionMutation.isPending}
              onClick={() => { if (confirmAction) actionMutation.mutate(confirmAction); }}
            >
              {actionMutation.isPending ? '处理中…' : confirmAction === 'cancel' ? '确认撤回' : '确认重新发起'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
