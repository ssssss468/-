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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/delivery/legacy/components/ui/select';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import {
  FAULT_REASONS,
  FAULT_REASON_LABELS,
  type CompleteRequest,
  type FaultHandleRequest,
  type FaultReason,
} from '@shared/delivery-source/api.interface';
import { completeTicket, handleFault } from '../../api';
import { useTicketAction } from '../../hooks';
import { optionalNumber, optionalText } from '../../utils';

interface ActionFormProps {
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

const faultSchema = z.object({
  faultReason: z.string().min(1, '请选择故障原因'),
  solution: z.string().min(1, '请填写处理方案'),
  chargeAmount: z
    .string()
    .refine(
      (value) =>
        value.trim() === '' ||
        (Number.isFinite(Number(value)) && Number(value) >= 0),
      '请输入有效收费金额',
    )
    .optional(),
});

type FaultInput = z.input<typeof faultSchema>;
type FaultValues = z.output<typeof faultSchema>;

export const FaultForm = ({ ticketId, staffId, onDone }: ActionFormProps) => {
  const form = useForm<FaultInput, unknown, FaultValues>({
    resolver: zodResolver(faultSchema),
    defaultValues: { faultReason: '', solution: '', chargeAmount: '' },
  });
  const mutation = useTicketAction<FaultHandleRequest>(
    ticketId,
    handleFault,
    staffId,
    '故障处理已提交',
    onDone,
  );

  const onSubmit: SubmitHandler<FaultValues> = (data) => {
    const faultReason = FAULT_REASONS.find(
      (item: FaultReason) => item === data.faultReason,
    );
    if (!faultReason) return;
    const body: FaultHandleRequest = {
      faultReason,
      solution: data.solution.trim(),
      chargeAmount: optionalNumber(data.chargeAmount),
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
          name="faultReason"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                故障原因
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择故障原因" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {FAULT_REASONS.map((item: FaultReason) => (
                    <SelectItem key={item} value={item}>
                      {FAULT_REASON_LABELS[item]}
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
          name="solution"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                处理方案
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <Textarea
                  placeholder="描述更换配件、调试过程与结果"
                  rows={4}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="chargeAmount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>收费金额（元）</FormLabel>
              <FormControl>
                <Input
                  inputMode="decimal"
                  placeholder="保内维修可留空"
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
          {mutation.isPending ? '提交中' : '提交故障处理'}
        </Button>
      </form>
    </Form>
  );
};

const completeSchema = z.object({
  reportUrl: z.string().optional(),
  customerSignUrl: z.string().optional(),
  note: z.string().optional(),
});

type CompleteInput = z.input<typeof completeSchema>;
type CompleteValues = z.output<typeof completeSchema>;

export const CompleteForm = ({
  ticketId,
  staffId,
  onDone,
}: ActionFormProps) => {
  const form = useForm<CompleteInput, unknown, CompleteValues>({
    resolver: zodResolver(completeSchema),
    defaultValues: { reportUrl: '', customerSignUrl: '', note: '' },
  });
  const mutation = useTicketAction<CompleteRequest>(
    ticketId,
    completeTicket,
    staffId,
    '完工提交成功',
    onDone,
  );

  const onSubmit: SubmitHandler<CompleteValues> = (data) => {
    const body: CompleteRequest = {
      reportUrl: optionalText(data.reportUrl),
      customerSignUrl: optionalText(data.customerSignUrl),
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
          name="reportUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>服务报告地址</FormLabel>
              <FormControl>
                <Input placeholder="可填写报告文件地址" {...field} />
              </FormControl>
              <FormDescription>
                拍照与文件上传二期支持，当前可先填写已有地址。
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="customerSignUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>客户签字地址</FormLabel>
              <FormControl>
                <Input placeholder="可填写签字图片地址" {...field} />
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
                <Textarea
                  placeholder="可填写现场补充说明"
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
          {mutation.isPending ? '提交中' : '提交完工'}
        </Button>
      </form>
    </Form>
  );
};
