import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ACCEPT_MODE_LABELS,
  DELIVERY_NODE_LABELS,
  FAULT_REASON_LABELS,
  SURVEY_CONCLUSION_LABELS,
  TICKET_SOURCE_LABELS,
  WARRANTY_STATE_LABELS,
  type Staff,
  type TicketDetail,
} from '@shared/delivery-source/api.interface';
import { listStaffOptions } from '@client/src/delivery/legacy/api/archive';
import { DetailSection } from './DetailSection';
import { formatDateTime } from '@client/src/delivery/legacy/pages/tickets/format';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { Image } from '@client/src/delivery/legacy/components/ui/image';

const text = (value?: string | null): string => (value && value.trim() !== '' ? value : '—');

const money = (value?: string | null): string => {
  if (!value) return '—';
  const amount = Number(value);
  return Number.isFinite(amount) ? `¥${amount.toFixed(2)}` : value;
};

const InfoRow = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="grid min-w-0 grid-cols-[96px_minmax(0,1fr)] items-baseline gap-3 border-b border-border/50 py-3 text-sm last:border-0">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className="min-w-0 break-words leading-6">{value}</span>
  </div>
);

const InfoSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <DetailSection title={title}>{children}</DetailSection>
);

export const TicketInfoCards = ({ ticket }: { ticket: TicketDetail }) => {
  const { data: staffOptions } = useQuery({
    queryKey: ['archive-options', 'staffs'],
    queryFn: listStaffOptions,
    staleTime: 60_000,
    retry: false,
  });
  const assistantIds = ticket.assistantStaffIds ?? [];
  const staffNameMap = new Map<string, string>(
    (staffOptions ?? []).map((item: Staff) => [item.id, item.name]),
  );
  const assistantLabel =
    assistantIds.length === 0
      ? '—'
      : assistantIds.map((id: string) => staffNameMap.get(id) ?? id).join('、');

  const region = [ticket.province, ticket.city, ticket.district]
    .filter((item: string | null) => Boolean(item))
    .join(' / ');
  const deviceCount = ticket.deviceIds?.length ?? 0;
  const hasAddress = Boolean(region) || Boolean(ticket.serviceAddress);
  const hasRelation = Boolean(
    ticket.projectId ||
    ticket.projectName ||
    ticket.contractId ||
    ticket.contractNo ||
    ticket.surveyTicketId ||
    ticket.surveyTicketNo ||
    deviceCount > 0,
  );
  const hasSurvey =
    ticket.ticketType === 'survey' &&
    Boolean(
      ticket.surveyConclusion ||
      ticket.surveyReport ||
      ticket.quoteAmount ||
      ticket.difficulty ||
      ticket.riskNote,
    );
  const hasFault = Boolean(ticket.faultReason || ticket.solution || ticket.chargeAmount);
  const hasCompletion = Boolean(
    ticket.checkinAt ||
    ticket.checkoutAt ||
    ticket.workMinutes !== null ||
    ticket.effectiveMinutes !== null ||
    ticket.acceptMode ||
    ticket.acceptAt ||
    ticket.rating !== null ||
    ticket.customerSignUrl ||
    ticket.reportUrl,
  );

  return (
    <div className="grid gap-5">
      <InfoSection title="基础信息">
        <div className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
          <InfoRow
            label="工单来源"
            value={ticket.source ? TICKET_SOURCE_LABELS[ticket.source] : '—'}
          />
          <InfoRow label="联系人" value={text(ticket.contactName)} />
          <InfoRow label="联系电话" value={text(ticket.contactPhone)} />
          <InfoRow label="协办人" value={assistantLabel} />
          <InfoRow label="客户" value={text(ticket.customerName)} />
          {ticket.currentNode ? (
            <InfoRow
              label="当前节点"
              value={ticket.currentNode ? DELIVERY_NODE_LABELS[ticket.currentNode] : '—'}
            />
          ) : null}
          {ticket.ticketType === 'aftersales' ? (
            <InfoRow
              label="保内状态"
              value={ticket.inWarranty ? WARRANTY_STATE_LABELS[ticket.inWarranty] : '—'}
            />
          ) : null}
          <InfoRow label="期望上门" value={formatDateTime(ticket.expectAt)} />
          <InfoRow label="预约时间" value={formatDateTime(ticket.appointmentAt)} />
          <InfoRow
            label="首次响应"
            value={
              ticket.firstResponseAt
                ? `${formatDateTime(ticket.firstResponseAt)}${
                    ticket.firstResponseOvertime ? '（超时）' : ''
                  }`
                : '—'
            }
          />
          <InfoRow label="响应备注" value={text(ticket.respondNote)} />
        </div>
      </InfoSection>

      {hasAddress && (
        <InfoSection title="服务地址">
          <div className="grid grid-cols-1 gap-y-3">
            <InfoRow label="省市区" value={region === '' ? '—' : region} />
            <InfoRow label="服务地址" value={text(ticket.serviceAddress)} />
          </div>
        </InfoSection>
      )}

      {hasRelation && (
        <InfoSection title="关联项目 / 合同 / 设备">
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
            <InfoRow
              label="关联项目"
              value={
                ticket.projectName ? (
                  ticket.projectId ? (
                    <Link
                      to={`/delivery/projects/${ticket.projectId}`}
                      className="text-primary hover:underline"
                    >
                      {ticket.projectName}
                    </Link>
                  ) : (
                    ticket.projectName
                  )
                ) : (
                  '—'
                )
              }
            />
            <InfoRow label="关联合同" value={text(ticket.contractNo)} />
            <InfoRow label="关联勘察工单" value={text(ticket.surveyTicketNo)} />
            <InfoRow label="关联设备" value={deviceCount > 0 ? `共 ${deviceCount} 台` : '—'} />
          </div>
        </InfoSection>
      )}

      {hasSurvey && (
        <InfoSection title="勘察结论 / 报价">
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
            <InfoRow
              label="勘察结论"
              value={
                ticket.surveyConclusion ? SURVEY_CONCLUSION_LABELS[ticket.surveyConclusion] : '—'
              }
            />
            <InfoRow label="报价金额" value={money(ticket.quoteAmount)} />
            <InfoRow label="施工难度" value={text(ticket.difficulty)} />
            <InfoRow label="风险说明" value={text(ticket.riskNote)} />
            <div className="sm:col-span-2">
              <InfoRow
                label="勘察报告"
                value={<span className="whitespace-pre-wrap">{text(ticket.surveyReport)}</span>}
              />
            </div>
          </div>
        </InfoSection>
      )}

      {hasFault && (
        <InfoSection title="故障原因 / 处理方案">
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
            <InfoRow
              label="故障原因"
              value={ticket.faultReason ? FAULT_REASON_LABELS[ticket.faultReason] : '—'}
            />
            <InfoRow label="收费金额" value={money(ticket.chargeAmount)} />
            <div className="sm:col-span-2">
              <InfoRow
                label="处理方案"
                value={<span className="whitespace-pre-wrap">{text(ticket.solution)}</span>}
              />
            </div>
          </div>
        </InfoSection>
      )}

      {hasCompletion && (
        <InfoSection title="完工 / 验收信息">
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
            <InfoRow label="签到时间" value={formatDateTime(ticket.checkinAt)} />
            <InfoRow label="签退时间" value={formatDateTime(ticket.checkoutAt)} />
            <InfoRow
              label="发生工时"
              value={ticket.workMinutes === null ? '—' : `${String(ticket.workMinutes)} 分钟`}
            />
            <InfoRow
              label="有效工时"
              value={
                ticket.effectiveMinutes === null ? '—' : `${String(ticket.effectiveMinutes)} 分钟`
              }
            />
            <InfoRow
              label="验收方式"
              value={ticket.acceptMode ? ACCEPT_MODE_LABELS[ticket.acceptMode] : '—'}
            />
            <InfoRow label="验收时间" value={formatDateTime(ticket.acceptAt)} />
            <InfoRow
              label="回访评分"
              value={ticket.rating === null ? '—' : `${String(ticket.rating)} 分`}
            />
            <InfoRow
              label="服务报告"
              value={
                ticket.reportUrl ? (
                  <UniversalLink
                    to={ticket.reportUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    查看报告
                  </UniversalLink>
                ) : (
                  '—'
                )
              }
            />
            <InfoRow
              label="客户签名"
              value={
                ticket.customerSignUrl ? (
                  <span className="flex flex-col gap-1">
                    <UniversalLink to={ticket.customerSignUrl} target="_blank" rel="noreferrer">
                      <Image
                        src={ticket.customerSignUrl}
                        width={120}
                        alt="客户签名"
                        className="h-20 w-[120px] rounded-md border bg-white object-contain"
                      />
                    </UniversalLink>
                    <UniversalLink
                      to={ticket.customerSignUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-primary hover:underline"
                    >
                      查看原图
                    </UniversalLink>
                  </span>
                ) : (
                  '—'
                )
              }
            />
          </div>
        </InfoSection>
      )}
    </div>
  );
};
