import {DeliveryBotService} from './delivery-bot.service';
import {DebugTaskNotificationService} from './debug-task-notification.service';
import {ConstructionTaskNotificationService} from './construction-task-notification.service';
import {Global, Module} from '@nestjs/common';
import {ServiceCenterModule} from '../service-center/service-center.module';
import {DeliveryDirectoryService} from './directory.service';
import {DeliveryBaseReader} from './base-reader.service';

@Global()
@Module({imports: [ServiceCenterModule], providers: [DebugTaskNotificationService, ConstructionTaskNotificationService, DeliveryBotService, DeliveryBaseReader, DeliveryDirectoryService], exports: [DebugTaskNotificationService, ConstructionTaskNotificationService, DeliveryBotService, DeliveryDirectoryService, DeliveryBaseReader]})
export class DeliveryDirectoryModule {}
