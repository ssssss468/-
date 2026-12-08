import { zodResolver } from '@hookform/resolvers/zod';
import dayjs from 'dayjs';
import { CalendarIcon } from 'lucide-react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import type { CreateSurveyTicketRequest } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Calendar } from '@client/src/delivery/legacy/components/ui/calendar';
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
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@client/src/delivery/legacy/components/ui/popover';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { useCreateSurveyTicket } from './useTickets';

const surveySchema = z.object({
  contactName: z.string().trim().min(1, '请填写联系人姓名'),
  contactPhone: z
    .string()
    .trim()
    .min(1, '请填写联系电话')
    .regex(/^[0-9+\-() ]{6,20}$/, '请填写有效的联系电话'),
  expectAt: z.string(),
  description: z.string(),
});

type SurveyFormValues = z.infer<typeof surveySchema>;

interface SurveyCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SurveyCreateDialog = ({ open, onOpenChange }: SurveyCreateDialogProps) => {
  const createSurvey = useCreateSurveyTicket();
  const form = useForm<SurveyFormValues>({
    resolver: zodResolver(surveySchema),
    defaultValues: {
      contactName: '',
      contactPhone: '',
      expectAt: '',
      description: '',
    },
  });

  const onSubmit: SubmitHandler<SurveyFormValues> = async (values) => {
    const description = values.description.trim();
    const body: CreateSurveyTicketRequest = {
      contactName: values.contactName,
      contactPhone: values.contactPhone,
      expectAt: values.expectAt ? dayjs(values.expectAt).toISOString() : undefined,
      description: description === '' ? undefined : description,
    };
    const created = await createSurvey
      .mutateAsync(body)
      .then(() => true)
      .catch(() => false);
    if (created) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新建勘察工单</DialogTitle>
          <DialogDescription>
            登记客户现场勘察需求，派单后由网格员上门勘察。
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="flex flex-wrap gap-4">
              <FormField
                control={form.control}
                name="contactName"
                render={({ field }) => (
                  <FormItem className="min-w-[160px] flex-1">
                    <FormLabel>
                      联系人姓名
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="请输入联系人姓名" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="contactPhone"
                render={({ field }) => (
                  <FormItem className="min-w-[160px] flex-1">
                    <FormLabel>
                      联系电话
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="请输入联系电话" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="expectAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>期望上门时间</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-start font-normal"
                        >
                          <CalendarIcon className="h-4 w-4" />
                          {field.value
                            ? dayjs(field.value).format('YYYY-MM-DD')
                            : '请选择期望上门日期'}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value ? dayjs(field.value).toDate() : undefined}
                        onSelect={(date) =>
                          field.onChange(date ? dayjs(date).format('YYYY-MM-DD') : '')
                        }
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>需求描述</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="现场情况、勘察重点等" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={createSurvey.isPending}>
                {createSurvey.isPending ? '创建中…' : '创建工单'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default SurveyCreateDialog;
