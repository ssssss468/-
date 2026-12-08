import DebuggingExecutionPanel from './components/DebuggingExecutionPanel';
import ConstructionRolePanel from './components/ConstructionRolePanel';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import type { TicketDetail } from '@shared/delivery-source/api.interface';
import { getTicketDetail } from './api';
import { ActionDialog } from './components/ActionDialog';
import { AcceptForm } from './components/forms/AcceptForm';
import { CheckoutForm } from './components/forms/CheckoutForm';
import { RejectForm, TransferForm } from './components/forms/DispatchForms';
import { CompleteForm, FaultForm } from './components/forms/FaultCompleteForms';
import { InspectionForm } from './components/forms/InspectionForm';
import { ProcedureForm } from './components/forms/ProcedureForm';
import { CheckinForm, RespondForm } from './components/forms/RespondCheckinForms';
import { SurveyForm } from './components/forms/SurveyForm';
import { TicketInfoCard } from './components/TicketInfoCard';
import { useCurrentStaff } from './hooks';
import { readErrorMessage } from './utils';

type ActionKey =
  | 'accept'
  | 'respond'
  | 'checkin'
  | 'procedure'
  | 'inspection'
  | 'checkout'
  | 'survey'
  | 'fault'
  | 'complete'
  | 'transfer'
  | 'reject';

const ACTION_META: Record<ActionKey, { label: string; title: string; description: string }> = {
  accept: {
    label: '接单',
    title: '工单接单',
    description: '确认承接该工单，可同时预约上门时间',
  },
  respond: {
    label: '响应',
    title: '工单响应',
    description: '记录首次响应时间，可填写沟通备注',
  },
  checkin: {
    label: '签到',
    title: '现场签到',
    description: '记录到场时间与现场定位',
  },
  procedure: {
    label: '工序填报',
    title: '工序填报',
    description: '记录本次工序、动作与处理结果',
  },
  inspection: {
    label: '检查项',
    title: '检查项填报',
    description: '记录现场检查项名称与结果，不推进工单状态',
  },
  checkout: {
    label: '签退',
    title: '现场签退',
    description: '记录离场方式与发生工时',
  },
  survey: {
    label: '勘察填报',
    title: '勘察填报',
    description: '提交勘察结论、报告与报价信息',
  },
  fault: {
    label: '故障处理',
    title: '故障处理填报',
    description: '记录故障原因与处理方案',
  },
  complete: {
    label: '完工提交',
    title: '完工提交',
    description: '提交服务报告与客户签字',
  },
  transfer: {
    label: '转派',
    title: '工单转派',
    description: '转给其他执行人处理，需填写转派原因',
  },
  reject: {
    label: '拒单',
    title: '拒单',
    description: '无法承接时拒单，工单回到待派单',
  },
};

const actionsForTicket = (ticket: TicketDetail): ActionKey[] => {
  if (ticket.ticketType === 'delivery' && ['construction','debugging'].includes(ticket.currentNode??'')) {
    return [];
  }
  if (ticket.status === 'pending_accept') return ['accept', 'transfer', 'reject'];
  if (ticket.status === 'accepted' || ticket.status === 'appointed') {
    return ['respond', 'checkin', 'transfer'];
  }
  if (ticket.status !== 'in_progress' && ticket.status !== 'pending_debugging') return [];
  const core: ActionKey[] = ['procedure', 'inspection', 'checkout', 'transfer'];
  if (ticket.ticketType === 'survey') return ['survey', ...core];
  if (ticket.ticketType === 'aftersales') return ['fault', 'complete', ...core];
  return core;
};

const DetailSkeleton = () => (
  <div className="space-y-3">
    <div className="rounded-xl border bg-background p-4">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-5 w-2/3" />
      <div className="mt-3 flex gap-2">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <div className="mt-4 space-y-3 border-t pt-4">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  </div>
);

const MTicketPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const ticketId = id ?? '';
  const { staffId } = useCurrentStaff();
  const [activeAction, setActiveAction] = useState<ActionKey | null>(null);

  const query = useQuery({
    queryKey: ['m-ticket', ticketId],
    queryFn: async () => { const probe=await import('@lark-apaas/client-toolkit/utils/getAxiosForBackend'); const work=await probe.axiosForBackend.get('/api/delivery-migrated/mobile-work/'+ticketId).catch(()=>null); if(work) {navigate('/delivery/m/work/'+ticketId,{replace:true}); return null;} return getTicketDetail(ticketId); },
    enabled: Boolean(ticketId),
    retry: false,
  });

  const ticket = query.data ?? null;
  const actions = ticket ? actionsForTicket(ticket) : [];
  const closeAction = () => setActiveAction(null);
  const changeAction = (next: ActionKey | null) => (open: boolean) =>
    setActiveAction(open ? next : null);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-muted/40">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background px-4 py-3">
        <Button variant="ghost" size="icon" aria-label="返回" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-base font-semibold tracking-tight">工单执行</h1>
      </header>
      <main className="flex-1 space-y-3 px-4 pb-6 pt-3">
        {query.isLoading ? <DetailSkeleton /> : null}
        {query.isError ? (
          <div className="rounded-xl border bg-background p-6 text-center">
            <p className="text-sm text-destructive">{readErrorMessage(query.error)}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                void query.refetch();
              }}
            >
              重新加载
            </Button>
          </div>
        ) : null}
        {!query.isLoading && !query.isError && !ticket ? (
          <div className="rounded-xl border bg-background p-6 text-center text-sm text-muted-foreground">
            工单不存在或已被撤回
          </div>
        ) : null}
        {ticket?.ticketType === 'delivery' && ticket.currentNode === 'construction' && ticket.needConstruction ? (
          <ConstructionRolePanel ticket={ticket} />
        ) : null}
        {ticket?.ticketType === 'delivery' && ticket.currentNode === 'debugging' ? <DebuggingExecutionPanel ticketId={ticket.id}/> : null}
        {ticket ? (
          ticket.ticketType === 'delivery' ? (
            <TicketInfoCard ticket={ticket} />
          ) : (
            <TicketInfoCard ticket={ticket} />
          )
        ) : null}
        {ticket && actions.length === 0 && !(ticket.ticketType === 'delivery' && ['construction','debugging'].includes(ticket.currentNode??'')) ? (
          <div className="rounded-xl border bg-background p-4 text-center text-sm text-muted-foreground">
            当前状态无可执行的现场操作
          </div>
        ) : null}
      </main>
      {ticket && actions.length > 0 ? (
        <div className="sticky bottom-0 z-10 border-t bg-background px-4 py-3">
          <div className={`grid gap-2 ${actions.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {actions.map((key: ActionKey, index: number) => (
              <Button
                key={key}
                variant={index === 0 ? 'default' : 'outline'}
                onClick={() => setActiveAction(key)}
              >
                {ACTION_META[key].label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {ticket ? (
        <>
          <ActionDialog
            open={activeAction === 'accept'}
            onOpenChange={changeAction('accept')}
            title={ACTION_META.accept.title}
            description={ACTION_META.accept.description}
          >
            <AcceptForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'respond'}
            onOpenChange={changeAction('respond')}
            title={ACTION_META.respond.title}
            description={ACTION_META.respond.description}
          >
            <RespondForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'checkin'}
            onOpenChange={changeAction('checkin')}
            title={ACTION_META.checkin.title}
            description={ACTION_META.checkin.description}
          >
            <CheckinForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'procedure'}
            onOpenChange={changeAction('procedure')}
            title={ACTION_META.procedure.title}
            description={ACTION_META.procedure.description}
          >
            <ProcedureForm
              construction={
                ticket.ticketType === 'delivery' && ticket.currentNode === 'construction'
              }
              ticketId={ticket.id}
              staffId={staffId}
              onDone={closeAction}
            />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'inspection'}
            onOpenChange={changeAction('inspection')}
            title={ACTION_META.inspection.title}
            description={ACTION_META.inspection.description}
          >
            <InspectionForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'checkout'}
            onOpenChange={changeAction('checkout')}
            title={ACTION_META.checkout.title}
            description={ACTION_META.checkout.description}
          >
            <CheckoutForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'survey'}
            onOpenChange={changeAction('survey')}
            title={ACTION_META.survey.title}
            description={ACTION_META.survey.description}
          >
            <SurveyForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'fault'}
            onOpenChange={changeAction('fault')}
            title={ACTION_META.fault.title}
            description={ACTION_META.fault.description}
          >
            <FaultForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'complete'}
            onOpenChange={changeAction('complete')}
            title={ACTION_META.complete.title}
            description={ACTION_META.complete.description}
          >
            <CompleteForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'transfer'}
            onOpenChange={changeAction('transfer')}
            title={ACTION_META.transfer.title}
            description={ACTION_META.transfer.description}
          >
            <TransferForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
          <ActionDialog
            open={activeAction === 'reject'}
            onOpenChange={changeAction('reject')}
            title={ACTION_META.reject.title}
            description={ACTION_META.reject.description}
          >
            <RejectForm ticketId={ticket.id} staffId={staffId} onDone={closeAction} />
          </ActionDialog>
        </>
      ) : null}
    </div>
  );
};

export default MTicketPage;
