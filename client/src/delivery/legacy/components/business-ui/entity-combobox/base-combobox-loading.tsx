'use client';

import { cn } from '@client/src/delivery/legacy/lib/utils';
import { Spinner } from '@client/src/delivery/legacy/components/ui/spinner';

export const BaseComboboxLoading = ({
  className,
}: {
  text?: string;
  className?: string;
}) => {
  return (
    <div
      className={cn('flex items-center justify-center gap-2 py-6', className)}
    >
      <Spinner className="size-4.5 text-primary" />
    </div>
  );
};
