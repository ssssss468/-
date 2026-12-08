import type { ProjectStatus } from '@shared/delivery-source/api.interface';

export const PROJECT_STATUS_FLOW: Record<ProjectStatus, ProjectStatus[]> = {
  lead: ['active', 'disabled'],
  active: ['building', 'disabled'],
  building: ['operating', 'disabled'],
  operating: ['disabled'],
  disabled: ['lead', 'active', 'building', 'operating'],
};

export const PROJECT_STATUS_ACTION_LABELS: Partial<Record<ProjectStatus, string>> =
  {
    lead: '恢复为线索',
    active: '恢复为激活',
    building: '恢复为在建',
    operating: '恢复为运营',
    disabled: '停用项目',
  };

export const PROJECT_STATUS_BADGE_CLASS: Record<ProjectStatus, string> = {
  lead: 'border-transparent bg-muted text-muted-foreground',
  active: 'border-info/20 bg-info/10 text-info',
  building: 'border-warning/20 bg-warning/10 text-warning',
  operating: 'border-success/20 bg-success/10 text-success',
  disabled: 'border-border bg-background text-muted-foreground',
};

export const nextStatusesOf = (status: ProjectStatus): ProjectStatus[] =>
  PROJECT_STATUS_FLOW[status];
