import { Badge } from '@client/src/delivery/legacy/components/ui/badge';
import { PROJECT_STATUS_LABELS, type ProjectStatus } from '@shared/delivery-source/api.interface';

import { PROJECT_STATUS_BADGE_CLASS } from './project-status';

interface ProjectStatusBadgeProps {
  status: ProjectStatus;
}

const ProjectStatusBadge = ({ status }: ProjectStatusBadgeProps) => (
  <Badge variant="outline" className={PROJECT_STATUS_BADGE_CLASS[status]}>
    {PROJECT_STATUS_LABELS[status]}
  </Badge>
);

export default ProjectStatusBadge;
