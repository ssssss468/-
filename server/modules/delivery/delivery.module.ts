import {Module} from '@nestjs/common';
import {TicketModule} from './legacy/modules/ticket/ticket.module';
import {SubsystemModule} from './legacy/modules/subsystem/subsystem.module';
import {SettingsModule} from './legacy/modules/settings/settings.module';
import {DeliveryDirectoryModule} from './directory.module';
import {DeliveryAccessController} from './access.controller';
import {ServiceCenterModule} from '../service-center/service-center.module';
import {DeliveryArchiveController} from './delivery-archive.controller';
import {DeliveryArchiveService} from './delivery-archive.service';
@Module({imports:[ServiceCenterModule,DeliveryDirectoryModule,SettingsModule,TicketModule,SubsystemModule],controllers:[DeliveryAccessController,DeliveryArchiveController],providers:[DeliveryArchiveService],exports:[TicketModule]})
export class DeliveryModule{}
