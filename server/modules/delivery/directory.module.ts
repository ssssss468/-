import {DeliveryBotService} from './delivery-bot.service';
import {Global, Module} from '@nestjs/common';
import {ServiceCenterModule} from '../service-center/service-center.module';
import {DeliveryDirectoryService} from './directory.service';
import {DeliveryBaseReader} from './base-reader.service';

@Global()
@Module({imports: [ServiceCenterModule], providers: [DeliveryBotService, DeliveryBaseReader, DeliveryDirectoryService], exports: [DeliveryBotService, DeliveryDirectoryService, DeliveryBaseReader]})
export class DeliveryDirectoryModule {}
