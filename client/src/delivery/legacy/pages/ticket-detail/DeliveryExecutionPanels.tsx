import AcceptanceExecutionPanel from '../m/components/AcceptanceExecutionPanel';
import BriefingPanel from '../m/components/BriefingPanel';
import ConstructionExecutionPanel from './ConstructionExecutionPanel';
import DebuggingExecutionPanel from '../m/components/DebuggingExecutionPanel';
import { useQuery } from '@tanstack/react-query';
import { getDeliveryFields } from '@client/src/delivery/legacy/api/delivery-fields';
import type { DeliveryNode, TicketDetail } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';

function ExecutionStatusNotice({
  title,
  status,
  description,
  retry,
}: {
  title: string;
  status: 'pending' | 'error' | 'skipped';
  description: string;
  retry?: () => void;
}) {
  return (
    <section className="min-w-0 space-y-2 rounded-xl border bg-background p-4 [overflow-wrap:anywhere]">
      <h3 className="font-semibold">{title}</h3>
      <p className={status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
        {status === 'skipped' ? `无需办理 · ${statusText(status)}` : statusText(status)}
      </p>
      <p className="text-sm text-muted-foreground">{description}</p>
      {retry ? (
        <Button variant="outline" size="sm" onClick={retry}>
          重试
        </Button>
      ) : null}
    </section>
  );
}

function statusText(status: 'pending' | 'error' | 'skipped') {
  return status === 'pending' ? '状态：未开始' : status === 'error' ? '状态：读取失败' : '状态：无需';
}

export function DeliveryExecutionPanels({
  ticket,
  filter,
}: {
  ticket: TicketDetail;
  filter: DeliveryNode;
}) {
  const fields = useQuery({
    queryKey: ['delivery-fields', ticket.id, 'execution-availability'],
    queryFn: () => getDeliveryFields(ticket.id),
    enabled: ticket.ticketType === 'delivery' && filter === 'acceptance',
    retry: false,
  });

  if (filter === 'construction') {
    if (ticket.needConstruction === false) {
      return (
        <ExecutionStatusNotice
          title="施工执行情况"
          status="skipped"
          description="本工单无需施工，施工执行区不承载资料。"
        />
      );
    }
    if (ticket.needConstruction !== true) {
      return (
        <ExecutionStatusNotice
          title="施工执行情况"
          status="pending"
          description="施工要求尚未确认，工单关联项目后更新执行状态。"
        />
      );
    }
    return (
      <>
        <BriefingPanel ticketId={ticket.id} readOnly />
        <ConstructionExecutionPanel ticket={ticket} readOnly />
      </>
    );
  }

  if (filter === 'debugging') {
    if (ticket.dispatchMode === 'none') {
      return (
        <ExecutionStatusNotice
          title="调试执行情况"
          status="skipped"
          description="本工单无需调试，调试执行区不承载资料。"
        />
      );
    }
    if (ticket.dispatchMode !== 'onsite' && ticket.dispatchMode !== 'remote') {
      return (
        <ExecutionStatusNotice
          title="调试执行情况"
          status="pending"
          description="调试要求尚未确认，工单关联项目后更新执行状态。"
        />
      );
    }
    return <DebuggingExecutionPanel ticketId={ticket.id} readOnly />;
  }

  if (fields.isError) {
    return (
      <ExecutionStatusNotice
        title="验收执行情况"
        status="error"
        description="工单来源信息读取失败，无法确认验收任务。"
        retry={() => void fields.refetch()}
      />
    );
  }
  if (fields.isPending) {
    return (
      <ExecutionStatusNotice
        title="验收执行情况"
        status="pending"
        description="正在确认本工单适用的验收任务。"
      />
    );
  }

  const requirement = fields.data.source.acceptanceRequirement;
  if (requirement === 'none') {
    return (
      <ExecutionStatusNotice
        title="验收执行情况"
        status="skipped"
        description="本工单无需独立验收，验收执行区不承载资料。"
      />
    );
  }
  if (requirement === 'offline_ours') {
    return (
      <ExecutionStatusNotice
        title="验收执行情况"
        status="skipped"
        description="线下验收－我方模板由调试回单承载，无需独立验收资料提交。"
      />
    );
  }
  return <AcceptanceExecutionPanel ticketId={ticket.id} managerView readOnly />;
}
