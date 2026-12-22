import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  ACTION_RESULT_LABELS,
  DELIVERY_NODE_LABELS,
  type DeliveryNode,
  CHECKOUT_TYPE_LABELS,
  DISPATCH_OP_TYPE_LABELS,
  DISPATCH_REASON_LABELS,
  EXEC_RECORD_TYPE_LABELS,
  LOCATION_ABNORMAL_LABELS,
  type DispatchRecord,
  type ExecRecord,
  type TicketDetail,
  type TicketLogItem,
} from '@shared/delivery-source/api.interface';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/delivery/legacy/components/ui/card';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { TicketAttachment } from './TicketAttachment';
import { DeliveryExecutionPanels } from './DeliveryExecutionPanels';
import { isAssistWorkRecord, readAssistWorkRecord } from './DebugAssistWork';
import { readTicketAudit, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';
import OperationLogPanel from './OperationLogPanel';

const ACTION_LABELS: Record<string, string> = {review_operation:'评审执行操作',review_scene_created:'PC评审建单',review_dispatch_fixture:'评审派单前置准备',review_fixture_repair:'评审前置字段校正',review_external_result:'PC模拟外部回传',
  debugging_correctArrival:'更正调试到场时间',
  debugging_depart:'调试出发打卡',debugging_sign:'调试签到',debugging_save:'保存调试草稿',debugging_temporary:'暂存签退',debugging_task:'保存调试阶段结果',debugging_receipt:'提交验收回单',debugging_customer:'客户提交调试验收',debugging_review:'调试内部审核',
  construction_briefing_appointment:'预约项目交底',
  construction_briefing_checkin:'项目交底打卡',
  construction_briefing_save:'保存交底资料',
  construction_briefing_submit:'提交交底签字',
  construction_briefing_confirm:'施工人员签字确认',
  provider_assignment_card:'服务商确认通知',
  provider_assignment_completed:'服务商确认回填',
  create: '创建工单',
  dispatch: '派单',
  transfer: '转派',
  reassign: '改派',
  reject: '拒单',
  accept: '接单',
  respond: '响应',
  checkin: '签到',
  checkout: '签退',
  procedure: '工序提交',
  survey_submit: '勘察填报',
  survey_confirm: '勘察审核',
  acceptance: '验收确认',
  fault_handle: '故障处理',
  project: '生成项目档案',
  review: '回访闭环',
  cancel: '作废工单',
  close: '闭环',
  delivery_fields: '保存工单信息',
  edit: '修改工单信息',
  delivery_source: '维护合同来源信息',
  construction_appointment: '预约上门',
  construction_sign: '施工签到',
  construction_save: '保存施工资料',
  construction_progress: '进度更新',
  construction_submit: '完工影像提交',
  construction_customer_acceptance: '客户扫码验收',
  construction_dispatch_received: '施工派单结果回填',
  subsystem_create: '创建子系统',
  subsystem_association: '关联子系统',
};

interface TimelineEvent {
  id: string;
  at: string;
  title: string;
  description: string;
  changes?: TicketAuditChange[];
  photos?: string[];
  node?: DeliveryNode | null;
  details?: Record<string, unknown>;
  operatorId?: string | null;
}

const joinParts = (parts: string[]): string =>
  parts.filter((part: string) => part !== '').join(' · ');

const dispatchEvent = (record: DispatchRecord): TimelineEvent => ({
  id: `dispatch-${record.id}`,
  at: record.createdAt,
  title: `派单记录 · ${DISPATCH_OP_TYPE_LABELS[record.opType]}`,
  description: joinParts([
    record.dispatchNo ? `记录编号：${record.dispatchNo}` : '',
    record.fromStaffName || record.toStaffName
      ? `${record.fromStaffName ?? '—'} → ${record.toStaffName ?? '—'}`
      : '',
    record.reason ? `原因：${DISPATCH_REASON_LABELS[record.reason]}` : '',
    record.reasonNote ?? '',
    record.operatorName ? `操作人：${record.operatorName}` : '',
  ]),
});

const execEvent = (record: ExecRecord): TimelineEvent => ({
  id: `exec-${record.id}`,
  at: record.happenedAt,
  title: `执行记录 · ${EXEC_RECORD_TYPE_LABELS[record.recordType]}`,
  description: joinParts([
    record.recordNo ? `记录编号：${record.recordNo}` : '',
    record.staffName ?? '',
    record.procedureName ? `工序：${record.procedureName}` : '',
    record.actionName ? `动作：${record.actionName}` : '',
    record.actionResult ? ACTION_RESULT_LABELS[record.actionResult] : '',
    record.checkItemName
      ? `检查项：${record.checkItemName}${
          record.checkItemResult ? ` ${record.checkItemResult}` : ''
        }`
      : '',
    record.checkoutType ? CHECKOUT_TYPE_LABELS[record.checkoutType] : '',
    record.location ? `地点：${record.location}` : '',
    record.distanceMeters === null ? '' : `距服务地址 ${String(record.distanceMeters)} 米`,
    record.locationAbnormal && record.locationAbnormal !== 'normal'
      ? `定位异常：${LOCATION_ABNORMAL_LABELS[record.locationAbnormal]}`
      : '',
    record.workMinutes === null ? '' : `工时 ${String(record.workMinutes)} 分钟`,
    record.note ?? '',
  ]),
  photos: record.photos ?? [],
  node: record.deliveryNode,
  details: {
    记录编号: record.recordNo,
    执行人员: record.staffName,
    所属节点: record.deliveryNode ? DELIVERY_NODE_LABELS[record.deliveryNode] : '未记录节点',
    执行时间: record.happenedAt,
    ...Object.fromEntries(
      Object.entries(record.executionPayload ?? {}).filter(
        ([key]) => !['advanceNode', 'revision', 'staffId', 'ticketId'].includes(key)
          && !(record.deliveryNode === 'construction' && record.recordType === 'checkin' && ['longitude','latitude'].includes(key))
        ).map(([key,value]) => {
          if (record.deliveryNode !== 'debugging' || key !== 'debugging' || !value || typeof value !== 'object') return [key,value];
          const details = value as Record<string, unknown>;
          if (!Array.isArray(details.visits)) return [key,value];
          const visits = details.visits.map(visit => {
            if (!visit || typeof visit !== 'object') return visit;
            const display = { ...visit };
            delete display.longitude;
            delete display.latitude;
            return display;
          });
          return [key, { ...details, visits }];
        }),
    ),
  },
});

const logDescription = (log: TicketLogItem): string => {
  const audit = readTicketAudit(log.content);
  if (audit) return audit.summary;
  return log.content ?? '';
};

const logEvent = (log: TicketLogItem): TimelineEvent => {
  const audit = readTicketAudit(log.content);
  return {
    id: `log-${log.id}`,
    at: log.createdAt,
    title: `操作日志 · ${ACTION_LABELS[log.action] ?? log.action}`,
    operatorId: log.operatorId,
    description: joinParts([
      logDescription(log),
      log.operatorName ? `操作人：${log.operatorName}` : '',
    ]),
    changes: audit?.changes.length ? audit.changes : undefined,
  };
};

const FIELD_LABELS: Record<string, string> = {
  appointmentAt: '预约上门时间',
  time: '实际进场时间',
  longitude: '经度',
  latitude: '纬度',
  address: '服务地址打卡',
  files: '施工资料',
  hiddenRecords: '隐蔽工程随工记录表',
  progressPct: '完成比例%',
  progressNote: '当日进度说明',
  abnormalReason: '异常归因',
  location: '服务地址打卡',
  distanceMeters: '距离服务地址（米）',
  locationAbnormal: '定位情况',
  photos: '现场影像',
  procedureName: '工序名称',
  actionName: '动作名称',
  actionResult: '处理结果',
  note: '备注',
  workMinutes: '工时（分钟）',
  checkItemName: '检查项',
  checkItemResult: '检查结果',
  checkoutType: '签退类型',
};
const detailText = (value: unknown): string =>
  value === null || value === undefined
    ? '—'
    : typeof value === 'boolean'
      ? value
        ? '是'
        : '否'
      : typeof value === 'object'
        ? JSON.stringify(value, null, 2)
        : String(value);

export const TicketTimeline = ({
  ticket,
  view = 'execution',
}: {
  ticket: TicketDetail;
  view?: 'execution' | 'operations';
}) => {
  const [filter, setFilter] = useState<string>(() =>
    ticket.ticketType === 'delivery' ? (ticket.currentNode ?? 'construction') : 'execution',
  );
  const operations = view === 'operations';
  const debugAssistRecords = !operations && filter === 'debugging'
    ? ticket.execRecords.filter((record) => record.deliveryNode === 'debugging' && isAssistWorkRecord(record))
    : [];
  const legacyAssistRecords = debugAssistRecords.filter(record => !readAssistWorkRecord(record));
  const debugAssistHours = debugAssistRecords
    .map(readAssistWorkRecord)
    .filter((value): value is NonNullable<typeof value> => value !== null)
    .sort((a, b) => dayjs(a.happenedAt).valueOf() - dayjs(b.happenedAt).valueOf());
  const debugRecords = !operations && filter === 'debugging'
    ? ticket.execRecords.filter((record) => record.deliveryNode === 'debugging'
      && !isAssistWorkRecord(record) && record.procedureName !== '调试执行快照')
    : [];
  const events = useMemo<TimelineEvent[]>(() => {
    const records = operations
      ? ticket.logs.map(logEvent)
      : ticket.ticketType === 'delivery' && filter === 'debugging'
        ? debugRecords.map(execEvent)
        : ticket.ticketType === 'delivery'
          ? ticket.execRecords.filter((record) => record.deliveryNode === filter).map(execEvent)
        : [...ticket.execRecords.map(execEvent), ...ticket.dispatches.map(dispatchEvent)];
    return records.sort((a, b) =>
      operations
        ? dayjs(b.at).valueOf() - dayjs(a.at).valueOf()
        : dayjs(a.at).valueOf() - dayjs(b.at).valueOf(),
    );
  }, [ticket, filter, operations, debugRecords]);
  const filters =
    ticket.ticketType === 'delivery'
      ? [
          ['construction', '施工'],
          ['debugging', '调试'],
          ['acceptance', '验收'],
        ]
      : [];
  if (operations) return <OperationLogPanel logs={ticket.logs} />;
  return (
    <Card className="shadow-none">
      <CardHeader className="gap-4 p-5 sm:p-6">
        <CardTitle className="text-sm font-semibold">
          {operations ? '操作日志' : ticket.ticketType === 'delivery' ? '交付执行记录' : '工单记录'}
        </CardTitle>
        {!operations && filters.length ? (
          <div
            aria-label="记录分类"
            className="flex flex-wrap gap-1 rounded-lg bg-muted/40 p-1 w-fit"
          >
            {filters.map(([value, label]) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={filter === value}
                className={
                  filter === value
                    ? 'bg-background text-primary shadow-sm'
                    : 'text-muted-foreground'
                }
                onClick={() => setFilter(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="p-5 pt-0 sm:px-6">
        {!operations && filter === 'debugging' ? (
          <div className="space-y-5">
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">调试</h3>
              <DeliveryExecutionPanels ticket={ticket} filter={filter} />
            </section>
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">协助调试</h3>
              {debugAssistHours.length ? (
                <ul className="space-y-2">
                  {debugAssistHours.map((item, index) => (
                    <li
                      key={`${item.happenedAt}-${index}`}
                      className="rounded-lg border bg-background p-4 text-sm"
                    >
                      <p>{item.spanText}</p>
                      <p className="mt-1 text-muted-foreground">
                        {[item.staffName || '协助调试人员', `工时 ${item.hours} 分钟`]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                legacyAssistRecords.length ? (
                  <ul className="space-y-2">
                    {legacyAssistRecords.map(record => (
                      <li key={record.id} className="rounded-lg border bg-background p-4 text-sm">
                        <p>{dayjs(record.happenedAt).format('YYYY-MM-DD HH:mm')}</p>
                        <p className="mt-1 text-muted-foreground">
                          {[record.staffName || '协助调试人员', record.workMinutes === null ? '' : `工时 ${record.workMinutes} 分钟`, record.note || '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">暂无协助调试执行工时</p>
                )
              )}
            </section>
          </div>
        ) : null}
        {!operations && (filter === 'construction' || filter === 'acceptance') ? (
          <DeliveryExecutionPanels ticket={ticket} filter={filter} />
        ) : null}
        {!operations && filter !== 'debugging' && (events.length === 0 ? (
          <div className="rounded-lg bg-muted/20 py-12 text-center text-sm text-muted-foreground">
            暂无对应的执行记录
          </div>
        ) : (
          <ol className="relative ml-1 space-y-0 border-l pl-6">
            {events.map((event, index) => (
              <li
                key={event.id}
                className="relative border-b border-border/60 py-5 first:pt-1 last:border-0 last:pb-1"
              >
                <span
                  className={
                    'absolute -left-[29px] h-2 w-2 rounded-full bg-primary/60 ' +
                    (index === 0 ? 'top-2' : 'top-6')
                  }
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-medium">
                    {operations ? event.title.replace('操作日志 · ', '') : event.title}
                  </h3>
                  <time className="text-xs tabular-nums text-muted-foreground">
                    {dayjs(event.at).format('YYYY-MM-DD HH:mm:ss')}
                  </time>
                </div>
                {operations ? (
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                    <span>操作人</span>
                    {event.operatorId ? (
                      <UserDisplay value={[event.operatorId]} size="small" />
                    ) : (
                      <span>
                        {event.operatorId === null
                          ? (ticket.logs.find((log) => event.id === 'log-' + log.id)
                              ?.operatorName ?? '未记录操作人')
                          : '未记录操作人'}
                      </span>
                    )}
                  </div>
                ) : null}
                {event.description ? (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                    {event.description}
                  </p>
                ) : null}
                {event.changes?.length ? (
                  <ul className="mt-2 space-y-1 text-sm leading-6 text-muted-foreground">
                    {event.changes.map((change, changeIndex) => (
                      <li key={changeIndex} className="break-words">
                        {change.field}：{change.before} → {change.after}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {event.details ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs text-primary">查看详情</summary>
                    <dl className="mt-3 grid gap-x-5 gap-y-3 rounded-lg bg-muted/25 p-4 text-sm sm:grid-cols-[130px_minmax(0,1fr)]">
                      {Object.entries(event.details)
                        .filter(
                          ([, value]) => value !== undefined && value !== null && value !== '',
                        )
                        .map(([key, value]) => (
                          <div key={key} className="contents">
                            <dt className="text-xs text-muted-foreground">
                              {FIELD_LABELS[key] || key}
                            </dt>
                            <dd className="whitespace-pre-wrap break-words">{detailText(value)}</dd>
                          </div>
                        ))}
                    </dl>
                  </details>
                ) : null}
                {event.photos?.length ? (
                  <div className="mt-3 flex flex-wrap gap-3">
                    {event.photos.map((url, index) => (
                      <TicketAttachment
                        key={index}
                        url={url}
                        name={'现场资料 ' + String(index + 1)}
                      />
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        ))}
      </CardContent>
    </Card>
  );
};
