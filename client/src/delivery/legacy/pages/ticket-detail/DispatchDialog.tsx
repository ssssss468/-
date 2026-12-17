import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import {
  DISPATCH_REASONS,
  DISPATCH_REASON_LABELS,
  PROVIDER_TYPE_LABELS,
  STAFF_TYPE_LABELS,
  type DispatchReason,
  type Provider,
  type Staff,
} from '@shared/delivery-source/api.interface';
import { listProviders, listStaffs } from '@client/src/delivery/legacy/api/archive';
import type { DispatchTicketPayload } from '@client/src/delivery/legacy/api/ticket';
import { CheckGroup } from '@client/src/delivery/legacy/components/check-group';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/delivery/legacy/components/ui/form';
import { Label } from '@client/src/delivery/legacy/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@client/src/delivery/legacy/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { useDispatchTicket } from './useTicketDetail';

const TARGET_TYPES = ['staff', 'provider'] as const;

const buildSchema = (reasonRequired: boolean) =>
  z
    .object({
      targetType: z.enum(TARGET_TYPES),
      staffId: z.string(),
      providerId: z.string(),
      assistantStaffIds: z.array(z.string()),
      reason: z.string(),
      reasonNote: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.targetType === 'staff' && values.staffId === '') {
        ctx.addIssue({ code: 'custom', path: ['staffId'], message: '请选择网格员' });
      }
      if (values.targetType === 'provider' && values.providerId === '') {
        ctx.addIssue({ code: 'custom', path: ['providerId'], message: '请选择服务商' });
      }
      if (reasonRequired && values.reason === '') {
        ctx.addIssue({ code: 'custom', path: ['reason'], message: '请选择转派原因' });
      }
    });

type DispatchFormValues = z.infer<ReturnType<typeof buildSchema>>;

interface DispatchDialogProps {
  ticketId: string;
  mode: 'dispatch' | 'transfer';
  currentHandlerName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DispatchDialog = ({
  ticketId,
  mode,
  currentHandlerName,
  open,
  onOpenChange,
}: DispatchDialogProps) => {
  const dispatch = useDispatchTicket(ticketId);
  const isTransfer = mode === 'transfer';
  const schema = buildSchema(isTransfer);

  const { data: staffData, isLoading: staffsLoading } = useQuery({
    queryKey: ['archive', 'staffs', 'options'],
    queryFn: () => listStaffs({ page: 1, pageSize: 200 }),
    retry: false,
  });
  const { data: providerData, isLoading: providersLoading } = useQuery({
    queryKey: ['archive', 'providers', 'options'],
    queryFn: () => listProviders({ page: 1, pageSize: 200 }),
    retry: false,
  });

  const form = useForm<DispatchFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      targetType: 'staff',
      staffId: '',
      providerId: '',
      assistantStaffIds: [],
      reason: '',
      reasonNote: '',
    },
  });

  const targetType = form.watch('targetType');
  const activeStaffs: Staff[] = (staffData?.items ?? []).filter(
    (staff: Staff) => staff.status === 'active',
  );
  const assistantOptions = activeStaffs.map((staff: Staff) => ({
    value: staff.id,
    label: `${staff.name}（${STAFF_TYPE_LABELS[staff.staffType]}）`,
  }));
  const activeProviders: Provider[] = (providerData?.items ?? []).filter(
    (provider: Provider) => provider.status === 'active',
  );

  const onSubmit: SubmitHandler<DispatchFormValues> = async (values) => {
    const reason = DISPATCH_REASONS.find(
      (item: DispatchReason) => item === values.reason,
    );
    const reasonNote = values.reasonNote.trim();
    const body: DispatchTicketPayload = {
      opType: isTransfer ? 'transfer' : 'manual_dispatch',
      staffId: values.targetType === 'staff' ? values.staffId : undefined,
      providerId: values.targetType === 'provider' ? values.providerId : undefined,
      assistantStaffIds:
        !isTransfer && values.assistantStaffIds.length > 0
          ? values.assistantStaffIds
          : undefined,
      reason: isTransfer ? reason : undefined,
      reasonNote: isTransfer && reasonNote !== '' ? reasonNote : undefined,
    };
    const submitted = await dispatch
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (submitted) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isTransfer ? '转派工单' : '派单'}</DialogTitle>
          <DialogDescription>
            {isTransfer
              ? `当前执行人：${currentHandlerName ?? '—'}，转派后由新执行人继续处理。`
              : '选择执行人后，工单将进入待接单状态。'}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="targetType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>执行人类型</FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className="flex gap-6"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="staff" id="dispatch-target-staff" />
                        <Label htmlFor="dispatch-target-staff" className="font-normal">
                          网格员
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="provider" id="dispatch-target-provider" />
                        <Label htmlFor="dispatch-target-provider" className="font-normal">
                          服务商工程师
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {targetType === 'staff' ? (
              <FormField
                control={form.control}
                name="staffId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>选择网格员</FormLabel>
                    <Select
                      value={field.value === '' ? undefined : field.value}
                      onValueChange={field.onChange}
                      disabled={staffsLoading}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={staffsLoading ? '人员加载中…' : '请选择网格员'}
                          />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {activeStaffs.map((staff: Staff) => (
                          <SelectItem
                            key={staff.id}
                            value={staff.id}
                            disabled={isTransfer && !staff.platformUserId}
                          >
                            <span className="block min-w-0">
                              <span className="block whitespace-normal break-words">
                                {staff.name}（{STAFF_TYPE_LABELS[staff.staffType]}）
                              </span>
                              {isTransfer && !staff.platformUserId && (
                                <span className="block text-xs text-muted-foreground">
                                  该人员尚未绑定飞书账号，转派后无法接收通知
                                </span>
                              )}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : (
              <FormField
                control={form.control}
                name="providerId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>选择服务商</FormLabel>
                    <Select
                      value={field.value === '' ? undefined : field.value}
                      onValueChange={field.onChange}
                      disabled={providersLoading}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={
                              providersLoading ? '服务商加载中…' : '请选择服务商'
                            }
                          />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {activeProviders.map((provider: Provider) => (
                          <SelectItem key={provider.id} value={provider.id}>
                            {provider.name}（{PROVIDER_TYPE_LABELS[provider.providerType]}）
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {!isTransfer && (
              <FormField
                control={form.control}
                name="assistantStaffIds"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>协办人员</FormLabel>
                    <FormControl>
                      <CheckGroup
                        idPrefix="dispatch-assistant"
                        value={field.value}
                        options={assistantOptions}
                        onChange={field.onChange}
                        scrollable
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {isTransfer && (
              <>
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
                          {DISPATCH_REASONS.map((reason: DispatchReason) => (
                            <SelectItem key={reason} value={reason}>
                              {DISPATCH_REASON_LABELS[reason]}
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
                        <Textarea rows={2} placeholder="补充转派说明，可为空" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" disabled={dispatch.isPending}>
                {dispatch.isPending ? '提交中…' : isTransfer ? '确认转派' : '确认派单'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default DispatchDialog;
