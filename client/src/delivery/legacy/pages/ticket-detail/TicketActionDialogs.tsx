import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import {
  ACCEPT_MODES,
  ACCEPT_MODE_LABELS,
  type AcceptanceRequest,
  type CancelTicketRequest,
  type RespondTicketRequest,
  type ReviewRequest,
  type SurveyConfirmRequest,
} from '@shared/delivery-source/api.interface';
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
import {
  useCancelTicket,
  useConfirmAcceptance,
  useConfirmSurvey,
  useFollowUpReview,
  useRespondTicket,
} from './useTicketDetail';

const RATING_OPTIONS = ['1', '2', '3', '4', '5'] as const;

interface ActionDialogProps {
  ticketId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const cancelSchema = z.object({
  reason: z.string().trim().min(1, '请填写作废原因'),
});

type CancelFormValues = z.infer<typeof cancelSchema>;

export const CancelTicketDialog = ({
  ticketId,
  open,
  onOpenChange,
}: ActionDialogProps) => {
  const cancel = useCancelTicket(ticketId);
  const form = useForm<CancelFormValues>({
    resolver: zodResolver(cancelSchema),
    defaultValues: { reason: '' },
  });

  const onSubmit: SubmitHandler<CancelFormValues> = async (values) => {
    const body: CancelTicketRequest = { reason: values.reason };
    const submitted = await cancel
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (submitted) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>作废工单</DialogTitle>
          <DialogDescription>
            作废后工单不再流转，操作会写入工单日志。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    作废原因
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="请填写作废原因" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" variant="destructive" disabled={cancel.isPending}>
                {cancel.isPending ? '提交中…' : '确认作废'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

const respondSchema = z.object({
  note: z.string(),
});

type RespondFormValues = z.infer<typeof respondSchema>;

export const RespondTicketDialog = ({
  ticketId,
  open,
  onOpenChange,
}: ActionDialogProps) => {
  const respond = useRespondTicket(ticketId);
  const form = useForm<RespondFormValues>({
    resolver: zodResolver(respondSchema),
    defaultValues: { note: '' },
  });

  const onSubmit: SubmitHandler<RespondFormValues> = async (values) => {
    const note = values.note.trim();
    const body: RespondTicketRequest = { note: note === '' ? undefined : note };
    const submitted = await respond
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (submitted) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>响应记录</DialogTitle>
          <DialogDescription>
            记录与客户沟通的结果，便于后续处理与追溯。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>响应备注</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="客户沟通情况、上门时间约定等" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" disabled={respond.isPending}>
                {respond.isPending ? '提交中…' : '保存记录'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

const surveyReviewSchema = z.object({
  approve: z.enum(['approve', 'reject']),
  note: z.string(),
});

type SurveyReviewFormValues = z.infer<typeof surveyReviewSchema>;

export const SurveyReviewDialog = ({
  ticketId,
  open,
  onOpenChange,
}: ActionDialogProps) => {
  const confirm = useConfirmSurvey(ticketId);
  const form = useForm<SurveyReviewFormValues>({
    resolver: zodResolver(surveyReviewSchema),
    defaultValues: { approve: 'approve', note: '' },
  });

  const onSubmit: SubmitHandler<SurveyReviewFormValues> = async (values) => {
    const note = values.note.trim();
    const body: SurveyConfirmRequest = {
      approve: values.approve === 'approve',
      note: note === '' ? undefined : note,
    };
    const submitted = await confirm
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (submitted) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>勘察审核</DialogTitle>
          <DialogDescription>
            审核勘察报告与报价，通过后工单进入交付环节。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="approve"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>审核结果</FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className="flex gap-6"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="approve" id="survey-review-approve" />
                        <Label htmlFor="survey-review-approve" className="font-normal">
                          通过
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="reject" id="survey-review-reject" />
                        <Label htmlFor="survey-review-reject" className="font-normal">
                          不通过
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>审核意见</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="审核意见，可为空" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" disabled={confirm.isPending}>
                {confirm.isPending ? '提交中…' : '提交审核'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

const acceptanceSchema = z.object({
  acceptMode: z.enum(ACCEPT_MODES),
  note: z.string(),
});

type AcceptanceFormValues = z.infer<typeof acceptanceSchema>;

export const AcceptanceDialog = ({
  ticketId,
  open,
  onOpenChange,
}: ActionDialogProps) => {
  const confirm = useConfirmAcceptance(ticketId);
  const form = useForm<AcceptanceFormValues>({
    resolver: zodResolver(acceptanceSchema),
    defaultValues: { acceptMode: 'onsite_confirm', note: '' },
  });

  const onSubmit: SubmitHandler<AcceptanceFormValues> = async (values) => {
    const note = values.note.trim();
    const body: AcceptanceRequest = {
      acceptMode: values.acceptMode,
      note: note === '' ? undefined : note,
    };
    const submitted = await confirm
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (submitted) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>验收确认</DialogTitle>
          <DialogDescription>
            确认本次服务的验收方式，提交后工单进入后续环节。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="acceptMode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    验收方式
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="请选择验收方式" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ACCEPT_MODES.map((mode) => (
                        <SelectItem key={mode} value={mode}>
                          {ACCEPT_MODE_LABELS[mode]}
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
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>验收备注</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="验收情况说明，可为空" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" disabled={confirm.isPending}>
                {confirm.isPending ? '提交中…' : '确认验收'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

const followUpSchema = z.object({
  rating: z.enum(RATING_OPTIONS),
  approve: z.enum(['approve', 'reactivate']),
  note: z.string(),
});

type FollowUpFormValues = z.infer<typeof followUpSchema>;

export const FollowUpDialog = ({
  ticketId,
  open,
  onOpenChange,
}: ActionDialogProps) => {
  const review = useFollowUpReview(ticketId);
  const form = useForm<FollowUpFormValues>({
    resolver: zodResolver(followUpSchema),
    defaultValues: { rating: '5', approve: 'approve', note: '' },
  });

  const onSubmit: SubmitHandler<FollowUpFormValues> = async (values) => {
    const note = values.note.trim();
    const body: ReviewRequest = {
      rating: Number(values.rating),
      approve: values.approve === 'approve',
      note: note === '' ? undefined : note,
    };
    const submitted = await review
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (submitted) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>回访闭环</DialogTitle>
          <DialogDescription>
            记录客户满意度评分，通过则闭环工单，重新激活则工单回到处理环节。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="rating"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    满意度评分
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="请选择评分" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {RATING_OPTIONS.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option} 分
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
              name="approve"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>回访结论</FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value}
                      onValueChange={field.onChange}
                      className="flex gap-6"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="approve" id="follow-up-approve" />
                        <Label htmlFor="follow-up-approve" className="font-normal">
                          通过
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="reactivate" id="follow-up-reactivate" />
                        <Label htmlFor="follow-up-reactivate" className="font-normal">
                          重新激活
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>回访备注</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="客户反馈说明，可为空" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button type="submit" disabled={review.isPending}>
                {review.isPending ? '提交中…' : '提交回访'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
