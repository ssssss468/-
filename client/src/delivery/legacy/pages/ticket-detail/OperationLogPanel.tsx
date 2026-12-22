import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { ArrowRight, RotateCcw, UserRound } from 'lucide-react';
import { readTicketAudit } from '@shared/delivery-source/ticket-audit';
import type { TicketLogItem } from '@shared/delivery-source/api.interface';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/delivery/legacy/components/ui/card';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Label } from '@client/src/delivery/legacy/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { UserDisplay } from '@client/src/delivery/legacy/components/business-ui/user-display';
import { useUsersByIds } from '@client/src/delivery/legacy/components/business-ui/api/users/queries';
import { getI18nText } from '@client/src/delivery/legacy/components/business-ui/utils/user';
import DateRangeFilter from '@/components/filters/DateRangeFilter';

const ACTION_LABELS: Record<string, string> = {
  status_transition: '状态流转',
  review_operation: '评审执行操作',
  review_scene_created: 'PC评审建单',
  review_dispatch_fixture: '评审派单前置准备',
  review_fixture_repair: '评审前置字段校正',
  review_external_result: 'PC模拟外部回传',
  debugging_correctArrival: '更正调试到场时间',
  debugging_depart: '调试出发打卡',
  debugging_sign: '调试签到',
  debugging_save: '保存调试草稿',
  debugging_temporary: '暂存签退',
  debugging_task: '保存调试阶段结果',
  debugging_receipt: '提交验收回单',
  debugging_customer: '客户提交调试验收',
  debugging_review: '调试内部审核',
  construction_briefing_appointment: '预约项目交底',
  construction_briefing_checkin: '项目交底打卡',
  construction_briefing_save: '保存交底资料',
  construction_briefing_submit: '提交交底签字',
  construction_briefing_confirm: '施工人员签字确认',
  provider_assignment_card: '服务商确认通知',
  provider_assignment_completed: '服务商确认回填',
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
  construction_provider_transfer: '施工服务商转派',
  construction_review: '施工审核',
  construction_review_amend: '更正施工审核结果',
  subsystem_create: '创建子系统',
  subsystem_association: '关联子系统',
  project_association_completed: '完成项目关联',
  project_association_changed: '变更项目',
  project_association_voided: '作废项目关联待办',
  project_association_card: '项目关联卡片通知',
  association_operator_info_saved: '保存运营/使用方',
  debugging_operator_info: '保存运营/使用方',
  debugging_internal_transfer: '调试服务商转派',
  debugging_external_transfer_requested: '申请外部调试转派',
  debugging_briefing_saved: '保存调试交底资料',
  debugging_assist_assign: '指定协助调试服务商',
  debugging_assist_dispatch: '协助调试派单',
  debugging_review_notice: '调试审核通知',
  construction_review_notice: '施工审核通知',
  construction_cancel_external_debug: '取消外派调试服务商',
  delivery_acceptance_save: '暂存验收资料',
  delivery_acceptance_submit: '提交验收资料',
  debug_readiness: '调试准备状态更新',
  grid_association_archive_created: '新建正式档案',
};

const actionLabel = (action: string): string => ACTION_LABELS[action] ?? action;

const actionTone = (action: string): string => {
  if (action === 'status_transition') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (action.startsWith('subsystem')) return 'border-violet-200 bg-violet-50 text-violet-700';
  if (action.startsWith('project_association')) return 'border-cyan-200 bg-cyan-50 text-cyan-700';
  if (action === 'delivery_fields' || action === 'delivery_source')
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (action.includes('review')) return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-border bg-muted text-foreground/80';
};

interface OperationItem {
  id: string;
  at: string;
  action: string;
  label: string;
  summary: string;
  changes: Array<{ field: string; before: string; after: string }>;
  operatorId: string | null;
  operatorName: string | null;
}

const toOperation = (log: TicketLogItem): OperationItem => {
  const audit = readTicketAudit(log.content);
  return {
    id: log.id,
    at: log.createdAt,
    action: log.action,
    label: actionLabel(log.action),
    summary: audit ? audit.summary : (log.content ?? ''),
    changes: audit?.changes ?? [],
    operatorId: log.operatorId,
    operatorName: log.operatorName,
  };
};

const operatorKey = (log: TicketLogItem): string => log.operatorId ?? '__none__';

export default function OperationLogPanel({ logs }: { logs: TicketLogItem[] }) {
  const [action, setAction] = useState('all');
  const [operator, setOperator] = useState('all');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');

  const operatorIds = useMemo(
    () => [...new Set(logs.map((log: TicketLogItem) => log.operatorId).filter((id): id is string => Boolean(id)))],
    [logs],
  );
  const usersQuery = useUsersByIds(operatorIds);
  const userInfoMap = usersQuery.data?.data?.userInfoMap ?? {};

  const actionOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of logs) map.set(log.action, actionLabel(log.action));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'zh-Hans-CN'));
  }, [logs]);

  const operatorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of logs) {
      const key = operatorKey(log);
      if (map.has(key)) continue;
      const resolved = log.operatorId
        ? getI18nText(userInfoMap[log.operatorId]?.name)
        : '';
      map.set(
        key,
        resolved || log.operatorName?.trim() || (log.operatorId ? '已记录操作人' : '未记录操作人'),
      );
    }
    return [...map.entries()];
  }, [logs, userInfoMap]);

  const items = useMemo(() => {
    const startAt = start ? dayjs(start).startOf('day').valueOf() : null;
    const endAt = end ? dayjs(end).endOf('day').valueOf() : null;
    return logs
      .filter((log: TicketLogItem) => {
        if (action !== 'all' && log.action !== action) return false;
        if (operator !== 'all' && operatorKey(log) !== operator) return false;
        const at = dayjs(log.createdAt).valueOf();
        if (startAt !== null && at < startAt) return false;
        if (endAt !== null && at > endAt) return false;
        return true;
      })
      .map(toOperation)
      .sort((a, b) => dayjs(b.at).valueOf() - dayjs(a.at).valueOf());
  }, [logs, action, operator, start, end]);

  const filtered = action !== 'all' || operator !== 'all' || Boolean(start) || Boolean(end);
  const reset = () => {
    setAction('all');
    setOperator('all');
    setStart('');
    setEnd('');
  };

  return (
    <Card className="shadow-none">
      <CardHeader className="gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">操作日志</CardTitle>
          <span className="text-xs text-muted-foreground">
            共 {logs.length} 条{filtered ? `，当前筛选 ${items.length} 条` : ''}
          </span>
        </div>
        <div
          className="grid gap-x-4 gap-y-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-4"
          aria-label="操作日志筛选"
        >
          <div className="space-y-1.5">
            <Label htmlFor="operation-log-action">操作类型</Label>
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger id="operation-log-action" className="h-9 w-full">
                <SelectValue placeholder="全部类型" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                {actionOptions.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="operation-log-operator">操作人</Label>
            <Select value={operator} onValueChange={setOperator}>
              <SelectTrigger id="operation-log-operator" className="h-9 w-full">
                <SelectValue placeholder="全部操作人" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部操作人</SelectItem>
                {operatorOptions.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>操作时间</Label>
            <DateRangeFilter
              start={start}
              end={end}
              onChange={(value, endValue) => {
                setStart(value);
                setEnd(endValue);
              }}
              label="操作时间"
            />
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="h-9 w-full"
              disabled={!filtered}
              onClick={reset}
            >
              <RotateCcw className="mr-1 size-3.5" />
              重置筛选
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-0 sm:px-6">
        {items.length === 0 ? (
          <div className="rounded-lg bg-muted/20 py-12 text-center text-sm text-muted-foreground">
            {logs.length === 0 ? '暂无操作日志' : '没有符合筛选条件的操作日志'}
          </div>
        ) : (
          <ol className="relative ml-1 space-y-4 border-l pl-6">
            {items.map((item) => (
              <li key={item.id} className="relative">
                <span className="absolute -left-[29px] top-4 size-2.5 rounded-full border-2 border-background bg-primary" />
                <div className="rounded-lg border border-border/70 bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={
                          'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ' +
                          actionTone(item.action)
                        }
                      >
                        {item.label}
                      </span>
                      <time className="text-xs tabular-nums text-muted-foreground">
                        {dayjs(item.at).format('YYYY-MM-DD HH:mm:ss')}
                      </time>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <UserRound className="size-3.5 shrink-0" aria-hidden />
                      <span>操作人</span>
                      {item.operatorId ? (
                        <UserDisplay value={[item.operatorId]} size="small" />
                      ) : (
                        <span>{item.operatorName?.trim() || '未记录操作人'}</span>
                      )}
                    </div>
                  </div>
                  {item.summary ? (
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground/80">
                      {item.summary}
                    </p>
                  ) : null}
                  {item.changes.length ? (
                    <div className="mt-3 overflow-hidden rounded-md border border-border/60">
                      <div className="hidden grid-cols-[minmax(110px,160px)_minmax(0,1fr)] gap-x-3 bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground sm:grid">
                        <span>变更字段</span>
                        <span>变更前 → 变更后</span>
                      </div>
                      <ul className="divide-y divide-border/60">
                        {item.changes.map((change, index) => (
                          <li
                            key={`${item.id}-${index}`}
                            className="grid gap-x-3 gap-y-1 px-3 py-2 text-sm sm:grid-cols-[minmax(110px,160px)_minmax(0,1fr)] sm:items-center"
                          >
                            <span className="font-medium text-foreground/90">{change.field}</span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="max-w-full break-words rounded bg-muted px-1.5 py-0.5 text-xs leading-5 text-muted-foreground">
                                {change.before || '—'}
                              </span>
                              <ArrowRight
                                className="size-3.5 shrink-0 text-muted-foreground"
                                aria-hidden
                              />
                              <span className="max-w-full break-words rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium leading-5 text-primary">
                                {change.after || '—'}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
