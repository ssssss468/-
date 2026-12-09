import { useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {
  CONSTRUCTION_BASE_REQUIREMENTS,
  type ConstructionDocument,
  type TicketDetail,
} from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { TicketAttachment } from './TicketAttachment';
import { formatDateTime } from '../tickets/format';

/** PC only: show saved node data, never mount the worker execution form. */
export function DeliveryExecutionSnapshot({ ticket }: { ticket: TicketDetail }) {
  const query = useQuery({
    queryKey: ['construction-execution', ticket.id],
    queryFn: async () =>
      (
        await axiosForBackend<ConstructionDocument>({
          url: `/api/delivery-migrated/construction/tickets/${ticket.id}`,
          method: 'GET',
        })
      ).data,
    enabled: ticket.ticketType === 'delivery' && Boolean(ticket.needConstruction),
    retry: false,
  });
  if (ticket.ticketType !== 'delivery' || !ticket.needConstruction) return null;
  if (query.isLoading) return <Skeleton className="mb-5 h-12 w-full" />;
  if (query.isError)
    return (
      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <p className="text-destructive">施工节点资料读取失败</p>
        <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
          重试
        </Button>
      </div>
    );
  if (!query.data) return null;
  const { state, appointmentAt } = query.data;
  const groups = Object.entries(state.draft.files).filter(([, files]) => files.length);
  if (
    !appointmentAt &&
    !state.signIn &&
    !groups.length &&
    !state.draft.hiddenRecords.length &&
    !state.progress.length &&
    !state.submittedAt
  )
    return null;
  return (
    <details className="mb-5 rounded-lg border bg-muted/20 px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium">施工节点已保存资料</summary>
      <div className="mt-4 space-y-5">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {appointmentAt ? (
            <div>
              <dt className="text-xs text-muted-foreground">预约上门时间</dt>
              <dd className="mt-1">{formatDateTime(appointmentAt)}</dd>
            </div>
          ) : null}
          {state.signIn ? (
            <>
              <div>
                <dt className="text-xs text-muted-foreground">实际进场时间</dt>
                <dd className="mt-1">{formatDateTime(state.signIn.time)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">经纬度</dt>
                <dd className="mt-1">
                  {state.signIn.longitude}，{state.signIn.latitude}
                </dd>
              </div>
              {state.signIn.address ? (
                <div>
                  <dt className="text-xs text-muted-foreground">服务地址打卡</dt>
                  <dd className="mt-1">{state.signIn.address}</dd>
                </div>
              ) : null}
            </>
          ) : null}
        </dl>
        {state.draft.hiddenRecords.length ? (
          <section>
            <h3 className="mb-2 text-sm font-medium">隐蔽工程随工记录表</h3>
            <div className="space-y-3">
              {state.draft.hiddenRecords.map((record, index) => (
                <dl
                  key={index}
                  className="grid grid-cols-2 gap-3 border-t pt-3 text-sm sm:grid-cols-4"
                >
                  {(
                    [
                      ['part', '部位'],
                      ['item', '隐检项目'],
                      ['spec', '规格'],
                      ['quantity', '数量'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-1 break-words">{record[key] || '—'}</dd>
                    </div>
                  ))}
                </dl>
              ))}
            </div>
          </section>
        ) : null}
        {state.progress.length ? (
          <section>
            <h3 className="mb-2 text-sm font-medium">进度更新</h3>
            {state.progress.map((entry, index) => (
              <div key={index} className="space-y-1 border-t py-3 text-sm">
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(entry.time)} · {entry.pct}%
                </p>
                <p>{entry.note}</p>
                {entry.reason ? <p>{entry.reason}</p> : null}
              </div>
            ))}
          </section>
        ) : null}
        {groups.map(([category, files]) => (
          <section key={category}>
            <h3 className="mb-2 text-sm font-medium">
              {CONSTRUCTION_BASE_REQUIREMENTS.find((rule) => rule.key === category)?.label ??
                '附件'}
            </h3>
            <div className="flex flex-wrap gap-3">
              {files.map((file) => (
                <TicketAttachment key={file.filePath} url={file.url} name={file.name} />
              ))}
            </div>
          </section>
        ))}
        {state.customerReceivedAt ? (
          <p className="text-sm">客户已提交验收信息 · {formatDateTime(state.customerReceivedAt)}</p>
        ) : null}
      </div>
    </details>
  );
}
