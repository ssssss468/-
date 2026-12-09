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
import { Label } from '@client/src/delivery/legacy/components/ui/label';
import {
  RadioGroup,
  RadioGroupItem,
} from '@client/src/delivery/legacy/components/ui/radio-group';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import {
  CHECKOUT_TYPES,
  CHECKOUT_TYPE_LABELS,
  type CheckoutRequest,
  type CheckoutType,
} from '@shared/delivery-source/api.interface';
import { checkoutTicket } from '../../api';
import { useTicketAction } from '../../hooks';
import { optionalText, parsePhotoUrls } from '../../utils';

const checkoutSchema = z.object({
  checkoutType: z.string().min(1, '请选择签退类型'),
  workMinutes: z
    .string()
    .refine(
      (value) =>
        value.trim() !== '' &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0,
      '请输入发生工时（分钟）',
    ),
  photos: z.string().optional(),
  note: z.string().optional(),
});

type CheckoutInput = z.input<typeof checkoutSchema>;
type CheckoutValues = z.output<typeof checkoutSchema>;

interface CheckoutFormProps {
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

export const CheckoutForm = ({
  ticketId,
  staffId,
  onDone,
}: CheckoutFormProps) => {
  const form = useForm<CheckoutInput, unknown, CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      checkoutType: 'finish',
      workMinutes: '',
      photos: '',
      note: '',
    },
  });
  const mutation = useTicketAction<CheckoutRequest>(
    ticketId,
    checkoutTicket,
    staffId,
    '签退成功',
    onDone,
  );

  const onSubmit: SubmitHandler<CheckoutValues> = (data) => {
    const checkoutType = CHECKOUT_TYPES.find(
      (item: CheckoutType) => item === data.checkoutType,
    );
    if (!checkoutType) return;
    const photos = parsePhotoUrls(data.photos);
    const body: CheckoutRequest = {
      checkoutType,
      workMinutes: Number(data.workMinutes),
      photos: photos.length > 0 ? photos : undefined,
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
          name="checkoutType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                签退类型
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  className="flex flex-row gap-4"
                >
                  {CHECKOUT_TYPES.map((item: CheckoutType) => (
                    <div key={item} className="flex items-center gap-2">
                      <RadioGroupItem
                        value={item}
                        id={`checkout-type-${item}`}
                      />
                      <Label htmlFor={`checkout-type-${item}`}>
                        {CHECKOUT_TYPE_LABELS[item]}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="workMinutes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                发生工时（分钟）
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <Input
                  inputMode="numeric"
                  placeholder="如：120"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="photos"
          render={({ field }) => (
            <FormItem>
              <FormLabel>现场照片</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="可填写照片地址，多个地址换行分隔"
                  rows={3}
                  {...field}
                />
              </FormControl>
              <FormDescription>
                现场拍照上传二期支持，当前可先填写已有照片地址。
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
              <FormLabel>签退备注</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="可填写离场原因或遗留问题"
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
          {mutation.isPending ? '提交中' : '确认签退'}
        </Button>
      </form>
    </Form>
  );
};
