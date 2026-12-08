import { zodResolver } from '@hookform/resolvers/zod';
import { Calendar as CalendarIcon } from 'lucide-react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Calendar } from '@client/src/delivery/legacy/components/ui/calendar';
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@client/src/delivery/legacy/components/ui/popover';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import type { AcceptTicketRequest } from '@shared/delivery-source/api.interface';
import { acceptTicket } from '../../api';
import { useTicketAction } from '../../hooks';
import { formatDateTime, optionalText } from '../../utils';

const acceptSchema = z.object({
  appointmentAt: z.date().optional(),
  note: z.string().optional(),
});

type AcceptInput = z.input<typeof acceptSchema>;
type AcceptValues = z.output<typeof acceptSchema>;

interface AcceptFormProps {
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

export const AcceptForm = ({
  ticketId,
  staffId,
  onDone,
}: AcceptFormProps) => {
  const form = useForm<AcceptInput, unknown, AcceptValues>({
    resolver: zodResolver(acceptSchema),
    defaultValues: { appointmentAt: undefined, note: '' },
  });
  const mutation = useTicketAction<AcceptTicketRequest>(
    ticketId,
    acceptTicket,
    staffId,
    '接单成功',
    onDone,
  );

  const onSubmit: SubmitHandler<AcceptValues> = (data) => {
    const body: AcceptTicketRequest = {
      appointmentAt: data.appointmentAt
        ? data.appointmentAt.toISOString()
        : undefined,
      note: optionalText(data.note),
    };
    mutation.mutate(body);
  };

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
      >
        <FormField
          control={form.control}
          name="appointmentAt"
          render={({ field }) => (
            <FormItem>
              <FormLabel>预约上门时间</FormLabel>
              <Popover>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start font-normal"
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {field.value
                        ? formatDateTime(field.value.toISOString())
                        : '暂不预约'}
                    </Button>
                  </FormControl>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={field.value}
                    onSelect={field.onChange}
                  />
                </PopoverContent>
              </Popover>
              <FormDescription>
                留空则仅接单，填写后工单转为已预约。
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="note"
          render={({ field }) => (
            <FormItem>
              <FormLabel>备注</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="可填写与客户确认的安排"
                  rows={3}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? '提交中' : '确认接单'}
        </Button>
      </form>
    </Form>
  );
};
