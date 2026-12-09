import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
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
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import type { InspectionSubmitRequest } from '@shared/delivery-source/api.interface';
import { submitInspection } from '../../api';
import { useTicketAction } from '../../hooks';
import { optionalText } from '../../utils';

const inspectionSchema = z.object({
  checkItemName: z.string().trim().min(1, '请填写检查项名称'),
  checkItemResult: z.string().trim().min(1, '请填写检查结果'),
  note: z.string().optional(),
});

type InspectionInput = z.input<typeof inspectionSchema>;
type InspectionValues = z.output<typeof inspectionSchema>;

interface InspectionFormProps {
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

export const InspectionForm = ({
  ticketId,
  staffId,
  onDone,
}: InspectionFormProps) => {
  const form = useForm<InspectionInput, unknown, InspectionValues>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      checkItemName: '',
      checkItemResult: '',
      note: '',
    },
  });
  const mutation = useTicketAction<InspectionSubmitRequest>(
    ticketId,
    submitInspection,
    staffId,
    '检查项已提交',
    onDone,
  );

  const onSubmit: SubmitHandler<InspectionValues> = (data) => {
    const body: InspectionSubmitRequest = {
      checkItemName: data.checkItemName.trim(),
      checkItemResult: data.checkItemResult.trim(),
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
          name="checkItemName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                检查项名称
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <Input placeholder="如 激光对射安装检查" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="checkItemResult"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                检查结果
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <Textarea placeholder="记录本次检查结论" rows={3} {...field} />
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
              <FormLabel>备注</FormLabel>
              <FormControl>
                <Textarea placeholder="可填写补充说明" rows={2} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormDescription>
          检查项只记录现场结果，不推进工单状态。
        </FormDescription>
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? '提交中' : '提交检查项'}
        </Button>
      </form>
    </Form>
  );
};
