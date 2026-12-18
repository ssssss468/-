import { BadRequestException, Body, Controller, Logger, NotFoundException, Post, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { clearTimeout, setTimeout } from 'node:timers';
import { photoLimits, sendWorkPhoto } from './work-orders.controller';
import { configuredPilotProject, onlineWorkPilot, productionWork, type CustomerIdentity, type UploadedPhoto } from './work-order.model';
import { CustomerAccess } from './customer-access';
import { WorkOrdersService } from './work-orders.service';
import { CustomerProjectContacts } from './customer-project-contacts';

// The platform OpenAPI gateway grants the customer runtime this single endpoint.
@Controller('openapi/customer-pilot')
export class CustomerPilotBridge {
  private readonly logger = new Logger(CustomerPilotBridge.name);

  constructor(private readonly orders: WorkOrdersService, private readonly access: CustomerAccess,
    private readonly projectContacts: CustomerProjectContacts) {}

  private async initialTickets(customer: CustomerIdentity, requested: unknown) {
    if (requested !== true) return {};
    let cancelTimeout: (() => void) | undefined;
    try {
      const tickets = await Promise.race([
        this.orders.customerList(customer),
        new Promise<undefined>(resolve => {
          const timeout = setTimeout(() => resolve(undefined), 500);
          cancelTimeout = () => clearTimeout(timeout);
        }),
      ]);
      return tickets ? { initialTickets: tickets } : {};
    } catch {
      this.logger.warn('Initial customer ticket read failed; falling back to the list endpoint.');
      return {};
    } finally {
      cancelTimeout?.();
    }
  }

  @Post()
  @UseInterceptors(FilesInterceptor('files', 3, photoLimits))
  async handle(@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response,
    @UploadedFiles() files: UploadedPhoto[] = []) {
    if (!onlineWorkPilot() && !productionWork()) throw new NotFoundException();
    res.setHeader('Cache-Control', 'private, no-store');
    const smsEnabled = process.env.AISERVICE_CUSTOMER_SMS_PILOT === 'true';
    if (smsEnabled && body.operation === 'sms') return this.access.send(body.phone, 'bridge');
    if (smsEnabled && body.operation === 'login') {
      if (body.includeTickets !== true) return this.access.verify(body.phone, body.code, 'bridge');
      const { customer, session, profile } = await this.access.verifyCustomer(body.phone, body.code, 'bridge');
      return { session, profile: { ...profile, ...await this.initialTickets(customer, true) } };
    }
    const pilotPhone = process.env.AISERVICE_PILOT_H5_CONTACT_PHONE;
    const pilotProject = configuredPilotProject();
    const reportProject = body.operation === 'create' && typeof body.projectId === 'string' ? body.projectId.trim() : undefined;
    const customer = smsEnabled ? await this.access.fromSession(body.session, 'bridge', reportProject) :
      pilotPhone && pilotProject ? await this.orders.directory.customer(pilotPhone) : undefined;
    if (!customer) throw new NotFoundException('试点联系人不可用。');
    const identity = smsEnabled ? customer : { ...customer, projectScope: pilotProject };
    const id = typeof body.id === 'string' ? body.id : '';
    switch (body.operation) {
      case 'profile':
        return { ...this.access.profile(identity), ...await this.initialTickets(identity, body.includeTickets) };
      case 'projects':
        return this.orders.directory.projects(identity);
      case 'managedProjects':
        return this.projectContacts.projects(identity);
      case 'projectContacts':
        return this.projectContacts.contacts(identity, body.projectId);
      case 'addProjectContact':
        return this.projectContacts.add(identity, body.projectId, body.name, body.phone);
      case 'updateProjectContact':
        return this.projectContacts.update(identity, body.projectId, body.relationId, body.name, body.enabled);
      case 'list':
        return this.orders.customerList(identity);
      case 'detail':
        return this.orders.customerDetail(id, identity);
      case 'create':
        return this.orders.create(identity, body, files);
      case 'confirmVisit':
        return this.orders.confirmVisit(id, identity, body);
      case 'rate':
        return this.orders.rate(id, identity, body);
      case 'photo': {
        const photoId = typeof body.photoId === 'string' ? body.photoId : '';
        const photo = await this.orders.photo(id, photoId, identity);
        await sendWorkPhoto(this.orders.store, photo, res);
        return;
      }
      default:
        throw new BadRequestException('无效的客户试点操作。');
    }
  }
}
