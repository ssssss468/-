import { useState } from 'react';
import {
  ArrowRightLeft,
  Ban,
  BadgeCheck,
  ClipboardCheck,
  FolderPlus,
  MessageSquare,
  Send,
  Star,
} from 'lucide-react';
import type { TicketDetail, TicketStatus } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import DispatchDialog from './DispatchDialog';
import ProjectConfirmDialog from './ProjectConfirmDialog';
import {
  AcceptanceDialog,
  CancelTicketDialog,
  FollowUpDialog,
  RespondTicketDialog,
  SurveyReviewDialog,
} from './TicketActionDialogs';

type DialogKey =
  | 'dispatch'
  | 'transfer'
  | 'cancel'
  | 'respond'
  | 'surveyReview'
  | 'acceptance'
  | 'followUp'
  | 'project';

const TRANSFERABLE_STATUSES: TicketStatus[] = [
  'pending_accept',
  'appointed',
  'accepted',
  'in_progress',
];

export const TicketActionBar = ({ ticket }: { ticket: TicketDetail }) => {
  const [dialog, setDialog] = useState<DialogKey | null>(null);

  const externalConstruction = ticket.ticketType === 'delivery' && ticket.currentNode === 'construction';
  const canDispatch = !externalConstruction && ticket.status === 'pending_dispatch';
  const canTransfer =
    !externalConstruction && Boolean(ticket.handlerStaffId) && TRANSFERABLE_STATUSES.includes(ticket.status);
  const canRespond = ticket.status === 'accepted';
  const canSurveyReview =
    ticket.ticketType === 'survey' && ticket.status === 'pending_acceptance';
  const canAcceptance =
    ticket.status === 'pending_acceptance' &&
    ticket.ticketType === 'aftersales';
  const canFollowUp = ticket.status === 'pending_follow_up';
  const canCreateProject =
    ticket.ticketType === 'delivery' &&
    Boolean(ticket.acceptAt) &&
    ticket.projectId === null;

  const hasActions =
    canDispatch ||
    canTransfer ||
    canRespond ||
    canSurveyReview ||
    canAcceptance ||
    canFollowUp ||
    canCreateProject;

  if (!hasActions) return null;

  const closeDialog = (): void => setDialog(null);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {canDispatch && (
          <Button size="sm" onClick={() => setDialog('dispatch')}>
            <Send className="h-4 w-4" />
            派单
          </Button>
        )}
        {canTransfer && (
          <Button size="sm" variant="outline" onClick={() => setDialog('transfer')}>
            <ArrowRightLeft className="h-4 w-4" />
            转派
          </Button>
        )}
        {canRespond && (
          <Button size="sm" variant="outline" onClick={() => setDialog('respond')}>
            <MessageSquare className="h-4 w-4" />
            响应记录
          </Button>
        )}
        {canSurveyReview && (
          <Button size="sm" onClick={() => setDialog('surveyReview')}>
            <ClipboardCheck className="h-4 w-4" />
            勘察审核
          </Button>
        )}
        {canAcceptance && (
          <Button size="sm" onClick={() => setDialog('acceptance')}>
            <BadgeCheck className="h-4 w-4" />
            验收确认
          </Button>
        )}
        {canFollowUp && (
          <Button size="sm" onClick={() => setDialog('followUp')}>
            <Star className="h-4 w-4" />
            回访闭环
          </Button>
        )}
        {canCreateProject && (
          <Button size="sm" variant="outline" onClick={() => setDialog('project')}>
            <FolderPlus className="h-4 w-4" />
            确认生成项目档案
          </Button>
        )}
        {canDispatch && (
          <Button
            size="sm"
            variant="outline"
            className="text-destructive"
            onClick={() => setDialog('cancel')}
          >
            <Ban className="h-4 w-4" />
            作废
          </Button>
        )}
      </div>

      {dialog === 'dispatch' && (
        <DispatchDialog
          ticketId={ticket.id}
          mode="dispatch"
          currentHandlerName={ticket.handlerStaffName}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
      {dialog === 'transfer' && (
        <DispatchDialog
          ticketId={ticket.id}
          mode="transfer"
          currentHandlerName={ticket.handlerStaffName}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
      {dialog === 'cancel' && (
        <CancelTicketDialog
          ticketId={ticket.id}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
      {dialog === 'respond' && (
        <RespondTicketDialog
          ticketId={ticket.id}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
      {dialog === 'surveyReview' && (
        <SurveyReviewDialog
          ticketId={ticket.id}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
      {dialog === 'acceptance' && (
        <AcceptanceDialog
          ticketId={ticket.id}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
      {dialog === 'followUp' && (
        <FollowUpDialog
          ticketId={ticket.id}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
      {dialog === 'project' && (
        <ProjectConfirmDialog
          ticketId={ticket.id}
          open
          onOpenChange={(next) => {
            if (!next) closeDialog();
          }}
        />
      )}
    </>
  );
};

export default TicketActionBar;
