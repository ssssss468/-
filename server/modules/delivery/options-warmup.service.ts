import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ProjectAssociationService } from './project-association.service';
import { SubsystemCatalogService } from '../service-center/subsystem-catalog.service';
import { SubsystemCreateService } from '../service-center/subsystem-create.service';

@Injectable()
export class OptionsWarmupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OptionsWarmupService.name);

  constructor(
    private readonly associations: ProjectAssociationService,
    private readonly catalog: SubsystemCatalogService,
    private readonly subsystemCreate: SubsystemCreateService,
  ) {}

  onApplicationBootstrap(): void {
    const timer = setTimeout(() => void this.warm(), 1000);
    timer.unref();
  }

  private async warm(): Promise<void> {
    const tasks: Array<[string, () => Promise<unknown>]> = [
      ['project-options', () => this.associations.warmProjectOptions()],
      ['subsystem-create-options', () => this.subsystemCreate.warmOptions()],
      ['subsystem-catalog', () => this.catalog.warm()],
    ];
    const results = await Promise.allSettled(tasks.map(([, load]) => load()));
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.warn(`选项缓存预热失败：${tasks[index][0]}：${String(result.reason)}`);
      }
    });
  }
}
