import {ConstructionReviewNotificationsService} from './construction-review-notifications.service';
import {DebuggingReviewNotificationsService} from './debugging-review-notifications.service';
import { AcceptanceExecutionController } from './acceptance-execution.controller';
import { AcceptanceExecutionService } from './acceptance-execution.service';
import { DeliverySurveyApprovalService } from '../../../survey-approval.service';
import { ErpContractService } from '../../../erp-contract.service';
import { DeliveryMapController } from './delivery-map.controller';
import {ProviderAssignmentService} from '../../../provider-assignment.service';
import {ProviderContactDirectoryService} from '../../../provider-contact-directory.service';
import {ProviderAssignmentController} from '../../../provider-assignment.controller';
import {ProjectAssociationService} from '../../../project-association.service';
import {OptionsWarmupService} from '../../../options-warmup.service';
import {ProjectAssociationController} from '../../../project-association.controller';
import { GridAssociationCreateController } from '../../../grid-association-create.controller';
import { GridAssociationCreateService } from '../../../grid-association-create.service';
import {ReviewScenesController} from './review-scenes.controller';
import {ReviewChatConfigController} from './review-chat-config.controller';
import {ReviewChatConfigService} from './review-chat-config.service';
import {ReviewScenesService} from './review-scenes.service';
import {ArchiveModule} from '../archive/archive.module';
import {ProjectModule} from '../project/project.module';
import { MobileWorkController } from './mobile-work.controller';
import { DebuggingExecutionController, DebuggingCustomerController } from './debugging-execution.controller';
import { DebuggingExecutionService } from './debugging-execution.service';
import { DebuggingTransferController } from './debugging-transfer.controller';
import { DebuggingTransferService } from './debugging-transfer.service';
import { BriefingController } from './briefing.controller';
import { BriefingService } from './briefing.service';
import { DeliveryDispatchOpenapiController } from './delivery-dispatch.openapi.controller';
import { ConstructionExecutionController, ConstructionCustomerController } from './construction-execution.controller';
import { ConstructionExecutionService } from './construction-execution.service';
import { ConstructionBudgetService } from '../../../construction-budget.service';
import { Module } from '@nestjs/common';

import { TicketController } from './ticket.controller';
import { TicketFlowController } from './ticket-flow.controller';
import { TicketFlowService } from './ticket-flow.service';
import { TicketService } from './ticket.service';
import { TicketSupportService } from './ticket-support.service';
import { DeliveryFieldsController } from './delivery-fields.controller';
import { DeliveryFieldsService } from './delivery-fields.service';
import { ServiceCenterModule } from '../../../../service-center/service-center.module';
import { DeliverySubsystemReader } from './delivery-subsystem-reader.service';
import { SubsystemAssociationService } from './subsystem-association.service';
import { DebugReadinessModule } from '../../../debug-readiness.module';
import { EmployeeFileAccess, EmployeeFilesController, EmployeeFileResponseInterceptor } from '../../../../employee-auth/employee-files';
import { SettingsModule } from '../settings/settings.module';
import { WorkOrdersModule } from '../../../../work-orders/work-orders.module';
import { CustomerEvaluationAuthService } from './customer-evaluation-auth.service';
import { CustomerEvaluationAuthController } from './customer-evaluation-auth.controller';
import { SubsystemModule } from '../subsystem/subsystem.module';

@Module({
  imports:[ArchiveModule,ProjectModule,ServiceCenterModule,DebugReadinessModule,SettingsModule,WorkOrdersModule,SubsystemModule],
  controllers: [CustomerEvaluationAuthController,EmployeeFilesController,GridAssociationCreateController,AcceptanceExecutionController,DeliveryMapController,ProviderAssignmentController,ProjectAssociationController,ReviewScenesController,ReviewChatConfigController,MobileWorkController,DebuggingExecutionController,DebuggingCustomerController,DebuggingTransferController,BriefingController,ConstructionExecutionController, ConstructionCustomerController, DeliveryDispatchOpenapiController, TicketController, TicketFlowController, DeliveryFieldsController],
  providers: [CustomerEvaluationAuthService,EmployeeFileAccess,EmployeeFileResponseInterceptor,GridAssociationCreateService,DeliverySubsystemReader,SubsystemAssociationService,ReviewChatConfigService,ConstructionReviewNotificationsService,DebuggingReviewNotificationsService,DeliverySurveyApprovalService,ErpContractService,AcceptanceExecutionService,ProviderAssignmentService,ProviderContactDirectoryService,ProjectAssociationService,OptionsWarmupService,ReviewScenesService,DebuggingExecutionService,DebuggingTransferService,BriefingService,ConstructionBudgetService,ConstructionExecutionService, TicketService, TicketFlowService, TicketSupportService, DeliveryFieldsService],
  exports: [TicketService,EmployeeFileResponseInterceptor],
})
export class TicketModule {}
