import { Body, Controller, Param, Post, Req } from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';

import type { TicketDetail } from '@shared/delivery-source/api.interface';
import {
  UpdateTicketInfoDto,
  AcceptTicketDto,
  AcceptanceTicketDto,
  CancelTicketDto,
  CheckinTicketDto,
  CheckoutTicketDto,
  CompleteTicketDto,
  CreateAftersalesTicketDto,
  CreateDeliveryTicketDto,
  CreateSurveyTicketDto,
  DispatchTicketDto,
  FaultHandleDto,
  InspectionSubmitDto,
  ProcedureSubmitDto,
  ProjectConfirmDto,
  RespondTicketDto,
  ReviewTicketDto,
  SurveyConfirmDto,
  SurveySubmitDto,
} from './ticket.dto';
import { TicketFlowService } from './ticket-flow.service';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
import { assertCanCreateDeliveryTicket, type TicketCreateActor } from './ticket-create-access';

interface TicketOperatorRequest extends TicketCreateActor {
  userContext: {
    userId: string;
    userName: string;
    roles?: string[];
  };
}

/** 工单写接口：创建、派单、执行、验收、闭环全流程 */
@Controller(['api/delivery-migrated/tickets', 'openapi/employee/delivery-migrated/tickets'])
@NeedLogin()
export class TicketFlowController {
  constructor(
    private readonly ticketFlowService: TicketFlowService,
    private readonly permission: DeliveryPermissionService,
  ) {}

  @Post(':id/info')
  @CanRole(['aiservice_admin','delivery_manager'])
  updateInfo(
    @Param('id') id: string,
    @Body() dto: UpdateTicketInfoDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.updateInfo(id, dto, req.userContext.userId);
  }

  @Post('survey')
  @CanRole(['aiservice_admin','delivery_manager'])
  createSurvey(
    @Body() dto: CreateSurveyTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.createSurvey(dto, req.userContext.userId);
  }

  @Post('delivery')
  @CanRole(['aiservice_admin','delivery_manager'])
  async createDelivery(
    @Body() dto: CreateDeliveryTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    await assertCanCreateDeliveryTicket(req, this.permission);
    return this.ticketFlowService.createDelivery(dto, req.userContext.userId);
  }

  @Post('delivery/intake')
  async submitDeliveryIntake(@Body() dto: CreateDeliveryTicketDto, @Req() req: TicketOperatorRequest) {
    await assertCanCreateDeliveryTicket(req, this.permission);
    const { id, ticketNo } = await this.ticketFlowService.createDelivery(dto, req.userContext.userId);
    return { id, ticketNo };
  }

  @Post('aftersales')
  @CanRole(['aiservice_admin','delivery_manager'])
  createAftersales(
    @Body() dto: CreateAftersalesTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.createAftersales(dto, req.userContext.userId);
  }

  @Post(':id/dispatch')
  @CanRole(['aiservice_admin','delivery_manager'])
  dispatch(
    @Param('id') id: string,
    @Body() dto: DispatchTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.dispatch(id, dto, {
      userId: req.userContext.userId,
      userName: req.userContext.userName ?? null,
    });
  }

  @Post(':id/accept')
  @CanRole(['aiservice_admin','delivery_manager'])
  accept(
    @Param('id') id: string,
    @Body() dto: AcceptTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.accept(id, dto, req.userContext.userId);
  }

  @Post(':id/respond')
  @CanRole(['aiservice_admin','delivery_manager'])
  respond(
    @Param('id') id: string,
    @Body() dto: RespondTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.respond(id, dto, req.userContext.userId);
  }

  @Post(':id/checkin')
  @CanRole(['aiservice_admin','delivery_manager'])
  checkin(
    @Param('id') id: string,
    @Body() dto: CheckinTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.checkin(id, dto, req.userContext.userId);
  }

  @Post(':id/checkout')
  @CanRole(['aiservice_admin','delivery_manager'])
  checkout(
    @Param('id') id: string,
    @Body() dto: CheckoutTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.checkout(id, dto, req.userContext.userId);
  }

  @Post(':id/survey/submit')
  @CanRole(['aiservice_admin','delivery_manager'])
  submitSurvey(
    @Param('id') id: string,
    @Body() dto: SurveySubmitDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.submitSurvey(id, dto, req.userContext.userId);
  }

  @Post(':id/survey/confirm')
  @CanRole(['aiservice_admin','delivery_manager'])
  confirmSurvey(
    @Param('id') id: string,
    @Body() dto: SurveyConfirmDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.confirmSurvey(id, dto, req.userContext.userId);
  }

  @Post(':id/procedure')
  @CanRole(['aiservice_admin','delivery_manager'])
  submitProcedure(
    @Param('id') id: string,
    @Body() dto: ProcedureSubmitDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.submitProcedure(id, dto, req.userContext.userId);
  }

  @Post(':id/inspection')
  @CanRole(['aiservice_admin','delivery_manager'])
  submitInspection(
    @Param('id') id: string,
    @Body() dto: InspectionSubmitDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.submitInspection(id, dto, req.userContext.userId);
  }

  @Post(':id/project')
  @CanRole(['aiservice_admin','delivery_manager'])
  confirmProject(
    @Param('id') id: string,
    @Body() dto: ProjectConfirmDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.confirmProject(id, dto, req.userContext.userId);
  }

  @Post(':id/acceptance')
  @CanRole(['aiservice_admin','delivery_manager'])
  acceptance(
    @Param('id') id: string,
    @Body() dto: AcceptanceTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.acceptance(id, dto, req.userContext.userId);
  }

  @Post(':id/fault')
  @CanRole(['aiservice_admin','delivery_manager'])
  handleFault(
    @Param('id') id: string,
    @Body() dto: FaultHandleDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.handleFault(id, dto, req.userContext.userId);
  }

  @Post(':id/complete')
  @CanRole(['aiservice_admin','delivery_manager'])
  complete(
    @Param('id') id: string,
    @Body() dto: CompleteTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.complete(id, dto, req.userContext.userId);
  }

  @Post(':id/review')
  @CanRole(['aiservice_admin','delivery_manager'])
  review(
    @Param('id') id: string,
    @Body() dto: ReviewTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.review(id, dto, req.userContext.userId);
  }

  @Post(':id/cancel')
  @CanRole(['aiservice_admin','delivery_manager'])
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelTicketDto,
    @Req() req: TicketOperatorRequest,
  ): Promise<TicketDetail> {
    return this.ticketFlowService.cancel(id, dto, req.userContext.userId);
  }
}
