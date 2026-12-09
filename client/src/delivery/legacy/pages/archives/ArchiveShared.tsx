import type { ReactNode } from 'react';
import { Plus, RotateCcw } from 'lucide-react';

import { Badge } from '@client/src/delivery/legacy/components/ui/badge';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@client/src/delivery/legacy/components/ui/card';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { ACTIVE_STATUS_LABELS, type ActiveStatus } from '@shared/delivery-source/api.interface';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-700',
  danger: 'border-red-200 bg-red-50 text-red-700',
  info: 'border-blue-200 bg-blue-50 text-blue-700',
  neutral: 'border-border bg-muted text-muted-foreground',
};

interface StatusTagProps {
  label: string;
  tone: StatusTone;
}

export const StatusTag = ({ label, tone }: StatusTagProps) => (
  <Badge variant="outline" className={TONE_CLASSES[tone]}>
    {label}
  </Badge>
);

export const ActiveStatusTag = ({ status }: { status: ActiveStatus }) => (
  <StatusTag
    label={ACTIVE_STATUS_LABELS[status]}
    tone={status === 'active' ? 'success' : 'neutral'}
  />
);

interface ArchiveSectionCardProps {
  title: string;
  description: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  actionLabel: string;
  onAction: () => void;
  children: ReactNode;
}

export const ArchiveSectionCard = ({
  title,
  description,
  searchLabel,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  actionLabel,
  onAction,
  children,
}: ArchiveSectionCardProps) => (
  <Card className="gap-0 py-0">
    <CardHeader className="flex flex-col gap-3 p-5 pb-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          aria-label={searchLabel}
          placeholder={searchPlaceholder}
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          className="sm:w-56"
        />
        <Button onClick={onAction}>
          <Plus className="size-4" />
          {actionLabel}
        </Button>
      </div>
    </CardHeader>
    <CardContent className="p-5 pt-0">{children}</CardContent>
  </Card>
);

interface ArchiveTableSkeletonProps {
  columns: number;
  rows?: number;
}

export const ArchiveTableSkeleton = ({
  columns,
  rows = 5,
}: ArchiveTableSkeletonProps) => (
  <div className="space-y-2">
    <div className="flex gap-3 rounded-md bg-muted/40 px-3 py-2.5">
      {Array.from({ length: columns }).map((_, index) => (
        <Skeleton key={`head-${index}`} className="h-4 flex-1" />
      ))}
    </div>
    {Array.from({ length: rows }).map((_, rowIndex) => (
      <div key={`row-${rowIndex}`} className="flex gap-3 px-3 py-2.5">
        {Array.from({ length: columns }).map((_, cellIndex) => (
          <Skeleton key={`cell-${rowIndex}-${cellIndex}`} className="h-4 flex-1" />
        ))}
      </div>
    ))}
  </div>
);

interface ArchiveErrorStateProps {
  message: string;
  onRetry: () => void;
}

export const ArchiveErrorState = ({ message, onRetry }: ArchiveErrorStateProps) => (
  <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-10 text-center">
    <p className="text-sm text-muted-foreground">{message}</p>
    <Button variant="outline" size="sm" onClick={onRetry}>
      <RotateCcw className="size-3.5" />
      重新加载
    </Button>
  </div>
);
