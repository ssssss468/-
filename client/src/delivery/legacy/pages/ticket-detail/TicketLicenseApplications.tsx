import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileKey2, RefreshCw } from 'lucide-react';
import type {
  TicketLicenseApplicationProgress,
  TicketLicenseApplicationSummary,
} from '@shared/delivery-source/license.interface';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import {
  getTicketLicenseApplications,
  getTicketLicenseProgress,
} from '@client/src/delivery/legacy/api/ticket-license';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/delivery/legacy/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { formatDateTime } from '@client/src/delivery/legacy/pages/tickets/format';
import LicenseApprovalProgress from '@client/src/delivery/legacy/pages/licenses/LicenseApprovalProgress';

function statusTone(status: string): string {
  if (status.includes('拒绝')) return 'border-destructive/30 bg-destructive/10 text-destructive';
  if (status.includes('完成') || status.includes('通过')) {
    return 'border-emerald-300 bg-emerald-50 text-emerald-700';
  }
  if (status.includes('撤回')) return 'border-border bg-muted text-muted-foreground';
  return 'border-primary/30 bg-primary/10 text-primary';
}

function ProgressSkeleton() {
  return (
    <div className="space-y-5 py-2">
      {[0, 1, 2].map((key: number) => (
        <div key={key} className="flex gap-3">
          <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ApplicationProgress({
  ticketId,
  application,
}: {
  ticketId: string;
  application: TicketLicenseApplicationSummary;
}) {
  const query = useQuery<TicketLicenseApplicationProgress>({
    queryKey: ['ticket-license-progress', ticketId, application.id],
    queryFn: () => getTicketLicenseProgress(ticketId, application.id),
    retry: false,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">{application.proName}</p>
          <p className="text-xs text-muted-foreground">
            {application.applyType} · 申请时间 {formatDateTime(application.createdAt)}
            {application.applicantName ? ` · 申请人 ${application.applicantName}` : ''}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />
          刷新节点
        </Button>
      </div>
      {query.isLoading ? (
        <ProgressSkeleton />
      ) : query.isError ? (
        <div className="space-y-3 py-3">
          <p className="text-sm text-destructive">
            {getErrorMessage(query.error, '审批进度读取失败，请重试')}
          </p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            重试
          </Button>
        </div>
      ) : query.data?.nodes.length ? (
        <LicenseApprovalProgress approvalName={query.data.approvalName} nodes={query.data.nodes} />
      ) : query.data?.logs.length ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">审批流程节点尚未同步，以下为申请流转记录</p>
          <ol className="space-y-2">
            {query.data.logs.map((log, index: number) => (
              <li key={`${log.title}-${index}`} className="rounded-md border px-3 py-2">
                <p className="text-sm font-medium">{log.title}</p>
                {log.description && (
                  <p className="mt-1 text-xs text-muted-foreground">{log.description}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">尚未读取到审批节点</p>
      )}
    </div>
  );
}

export default function TicketLicenseApplications({ ticketId }: { ticketId: string }) {
  const [selected, setSelected] = useState<TicketLicenseApplicationSummary | null>(null);
  const query = useQuery({
    queryKey: ['ticket-license-applications', ticketId],
    queryFn: () => getTicketLicenseApplications(ticketId),
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const items = query.data?.items ?? [];

  return (
    <>
      <Card className="shadow-none">
        <CardHeader className="flex flex-row items-center justify-between gap-3 p-5 pb-3">
          <div className="flex items-center gap-2">
            <FileKey2 className="h-4 w-4 text-primary" />
            <CardTitle className="text-sm font-medium">软件授权申请</CardTitle>
            {!query.isLoading && items.length > 0 && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {items.length}
              </span>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-label="刷新软件授权申请"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          {query.isLoading ? (
            <div className="space-y-2">
              {[0, 1].map((key: number) => (
                <Skeleton key={key} className="h-16 w-full" />
              ))}
            </div>
          ) : query.isError ? (
            <div className="rounded-lg border border-dashed px-4 py-4 text-center">
              <p className="text-sm text-destructive">
                {getErrorMessage(query.error, '软件授权申请读取失败，请重试')}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void query.refetch()}
              >
                重试
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
              本工单暂未发起软件授权申请
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item: TicketLicenseApplicationSummary) => (
                <Button
                  key={item.id}
                  variant="outline"
                  className="h-auto w-full justify-between gap-4 whitespace-normal px-4 py-3 text-left"
                  aria-label={`查看软件授权申请 ${item.licenseCode} 的审批节点`}
                  onClick={() => setSelected(item)}
                >
                  <span className="min-w-0 space-y-1.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-primary">{item.licenseCode}</span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-medium ${statusTone(item.applyStatus)}`}
                      >
                        {item.applyStatus}
                      </span>
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {item.proName} · {item.applyType}
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      申请时间 {formatDateTime(item.createdAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                    审批节点
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </Button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <Dialog open={Boolean(selected)} onOpenChange={(open: boolean) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>软件授权审批进度</DialogTitle>
            <DialogDescription>
              {selected ? `${selected.licenseCode} · ${selected.proName}` : ''}
            </DialogDescription>
          </DialogHeader>
          {selected && <ApplicationProgress ticketId={ticketId} application={selected} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
