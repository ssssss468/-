import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/delivery/legacy/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import {
  DISPATCH_REASONS,
  DISPATCH_REASON_LABELS,
  type DispatchReason,
  type DispatchTicketRequest,
  type Staff,
} from '@shared/delivery-source/api.interface';
import { dispatchTicket, listStaffs } from '../../api';
import { useTicketAction } from '../../hooks';
import { readErrorMessage } from '../../utils';

interface ActionFormProps {
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

const reasonSchema = z.object({
  reason: z.string().min(1, '请选择原因'),
  reasonNote: z.string().optional(),
});
type ReasonInput = z.input<typeof reasonSchema>;
type ReasonValues = z.output<typeof reasonSchema>;

export const TransferForm = ({ ticketId, staffId, onDone }: ActionFormProps) => {
  const { data: staffData, isLoading, isError, error } = useQuery({
    queryKey: ['m-staffs'],
    queryFn: listStaffs,
    retry: false,
    staleTime: 60_000,
  });

  const staffs: Staff[] = (staffData ?? []).filter(
    (item: Staff) => item.status === 'active' && item.id !== staffId,
  );
  const staffUnavailableReason = (item: Staff) =>
    item.platformUserId ? null : '该人员尚未绑定飞书账号，转派后无法接收通知';

  const transferSchema = z
    .object({
      targetStaffId: z.string(),
      reason: z.string().min(1, '请选择原因'),
      reasonNote: z.string().optional(),
    })
    .superRefine((values, ctx) => {
      if (values.targetStaffId === '') {
        ctx.addIssue({
          code: 'custom',
          path: ['targetStaffId'],
          message: '请选择新执行人',
        });
      }
    });
  type TransferInput = z.input<typeof transferSchema>;
  type TransferValues = z.output<typeof transferSchema>;

  const form = useForm<TransferInput, unknown, TransferValues>({
    resolver: zodResolver(transferSchema),
    defaultValues: { targetStaffId: '', reason: '', reasonNote: '' },
  });
  const mutation = useTicketAction<DispatchTicketRequest>(
    ticketId,
    dispatchTicket,
    staffId,
    '转派成功',
    onDone,
  );

  const onSubmit: SubmitHandler<TransferValues> = (data) => {
    const reason = DISPATCH_REASONS.find(
      (item: DispatchReason) => item === data.reason,
    );
    if (!reason) return;
    const reasonNote = data.reasonNote?.trim();
    const body: DispatchTicketRequest = {
      opType: 'transfer',
      staffId: data.targetStaffId,
      reason,
      reasonNote: reasonNote !== '' ? reasonNote : undefined,
    };
    mutation.mutate(body);
  };

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="targetStaffId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                新执行人
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              {isLoading ? (
                <Skeleton className="h-9 w-full" />
              ) : isError ? (
                <p className="text-sm text-destructive">
                  {readErrorMessage(error)}
                </p>
              ) : staffs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  暂无可转派的其他执行人
                </p>
              ) : (
                <Select
                  value={field.value === '' ? undefined : field.value}
                  onValueChange={field.onChange}
                >
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="请选择新执行人" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {staffs.map((item: Staff) => (
                      <SelectItem
                        key={item.id}
                        value={item.id}
                        disabled={!!staffUnavailableReason(item)}
                      >
                        <span className="block min-w-0">
                          <span className="block whitespace-normal break-words">{item.name}</span>
                          {staffUnavailableReason(item) && (
                            <span className="block text-xs text-muted-foreground">
                              {staffUnavailableReason(item)}
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <FormDescription>
                转派后工单回到待接单，由新执行人继续处理。
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="reason"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                转派原因
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择转派原因" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {DISPATCH_REASONS.map((item: DispatchReason) => (
                    <SelectItem key={item} value={item}>
                      {DISPATCH_REASON_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="reasonNote"
          render={({ field }) => (
            <FormItem>
              <FormLabel>原因说明</FormLabel>
              <FormControl>
                <Textarea rows={2} placeholder="补充说明，可留空" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? '提交中' : '确认转派'}
        </Button>
      </form>
    </Form>
  );
};

export const RejectForm = ({ ticketId, staffId, onDone }: ActionFormProps) => {
  const form = useForm<ReasonInput, unknown, ReasonValues>({
    resolver: zodResolver(reasonSchema),
    defaultValues: { reason: '', reasonNote: '' },
  });
  const mutation = useTicketAction<DispatchTicketRequest>(
    ticketId,
    dispatchTicket,
    staffId,
    '已拒单',
    onDone,
  );

  const onSubmit: SubmitHandler<ReasonValues> = (data) => {
    const reason = DISPATCH_REASONS.find(
      (item: DispatchReason) => item === data.reason,
    );
    if (!reason) return;
    const reasonNote = data.reasonNote?.trim();
    const body: DispatchTicketRequest = {
      opType: 'reject',
      reason,
      reasonNote: reasonNote !== '' ? reasonNote : undefined,
    };
    mutation.mutate(body);
  };

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="reason"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                拒单原因
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择拒单原因" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {DISPATCH_REASONS.map((item: DispatchReason) => (
                    <SelectItem key={item} value={item}>
                      {DISPATCH_REASON_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormDescription>
                拒单后工单回到待派单，由管理员重新派单。
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="reasonNote"
          render={({ field }) => (
            <FormItem>
              <FormLabel>原因说明</FormLabel>
              <FormControl>
                <Textarea rows={2} placeholder="补充说明，可留空" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? '提交中' : '确认拒单'}
        </Button>
      </form>
    </Form>
  );
};
