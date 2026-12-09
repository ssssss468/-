import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import type { Staff } from '@shared/delivery-source/api.interface';

interface StaffSelectorProps {
  staffs: Staff[];
  staffId: string;
  isLoading: boolean;
  isError?: boolean;
  onSelect: (id: string) => void;
}

export const StaffSelector = ({
  staffs,
  staffId,
  isLoading,
  isError = false,
  onSelect,
}: StaffSelectorProps) => (
  <div className="flex items-center gap-2">
    <span className="shrink-0 text-xs text-muted-foreground">当前执行人</span>
    {isLoading ? (
      <Skeleton className="h-9 w-full" />
    ) : isError ? (
      <span className="text-xs text-destructive">
        执行人加载失败，请下拉重试
      </span>
    ) : staffs.length === 0 ? (
      <span className="text-xs text-destructive">
        暂无执行人档案，请联系管理员维护
      </span>
    ) : (
      <Select value={staffId} onValueChange={onSelect}>
        <SelectTrigger className="h-9 w-full" aria-label="当前执行人">
          <SelectValue placeholder="选择执行人" />
        </SelectTrigger>
        <SelectContent>
          {staffs.map((staff: Staff) => (
            <SelectItem key={staff.id} value={staff.id}>
              {staff.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )}
  </div>
);
