import {Module} from '@nestjs/common';
import {TicketModule} from './legacy/modules/ticket/ticket.module';
import {SubsystemModule} from './legacy/modules/subsystem/subsystem.module';
import {SettingsModule} from './legacy/modules/settings/settings.module';
import {DeliveryDirectoryModule} from './directory.module';
import {DeliveryAccessController} from './access.controller';
@Module({imports:[DeliveryDirectoryModule,SettingsModule,TicketModule,SubsystemModule],controllers:[DeliveryAccessController],exports:[TicketModule]})
export class DeliveryModule{}
