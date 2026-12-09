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
  LOCATION_ABNORMALS,
  LOCATION_ABNORMAL_LABELS,
  type CheckinRequest,
  type LocationAbnormal,
  type RespondTicketRequest,
} from '@shared/delivery-source/api.interface';
import { checkinTicket, respondTicket } from '../../api';
import { useTicketAction } from '../../hooks';
import { optionalNumber, optionalText, parsePhotoUrls } from '../../utils';

interface ActionFormProps {
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

const respondSchema = z.object({
  note: z.string().optional(),
});

type RespondInput = z.input<typeof respondSchema>;
type RespondValues = z.output<typeof respondSchema>;

export const RespondForm = ({
  ticketId,
  staffId,
  onDone,
}: ActionFormProps) => {
  const form = useForm<RespondInput, unknown, RespondValues>({
    resolver: zodResolver(respondSchema),
    defaultValues: { note: '' },
  });
  const mutation = useTicketAction<RespondTicketRequest>(
    ticketId,
    respondTicket,
    staffId,
    '响应成功',
    onDone,
  );

  const onSubmit: SubmitHandler<RespondValues> = (data) => {
    const body: RespondTicketRequest = {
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
          name="note"
          render={({ field }) => (
            <FormItem>
              <FormLabel>响应备注</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="可填写与客户沟通结果"
                  rows={3}
                  {...field}
                />
              </FormControl>
              <FormDescription>
                提交后记录首次响应时间，备注可留空。
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? '提交中' : '确认响应'}
        </Button>
      </form>
    </Form>
  );
};

const checkinSchema = z.object({
  location: z.string().optional(),
  distanceMeters: z
    .string()
    .optional()
    .refine(
      (value) =>
        value === undefined ||
        value.trim() === '' || /^\d{1,6}$/.test(value.trim()),
      '请填写米数（整数）',
    ),
  locationAbnormal: z.enum(LOCATION_ABNORMALS),
  photos: z.string().optional(),
});

type CheckinInput = z.input<typeof checkinSchema>;
type CheckinValues = z.output<typeof checkinSchema>;

export const CheckinForm = ({
  ticketId,
  staffId,
  onDone,
}: ActionFormProps) => {
  const form = useForm<CheckinInput, unknown, CheckinValues>({
    resolver: zodResolver(checkinSchema),
    defaultValues: {
      location: '',
      distanceMeters: '',
      locationAbnormal: 'normal',
      photos: '',
    },
  });
  const mutation = useTicketAction<CheckinRequest>(
    ticketId,
    checkinTicket,
    staffId,
    '签到成功',
    onDone,
  );

  const onSubmit: SubmitHandler<CheckinValues> = (data) => {
    const photos = parsePhotoUrls(data.photos);
    const body: CheckinRequest = {
      location: optionalText(data.location),
      distanceMeters: optionalNumber(data.distanceMeters),
      locationAbnormal: data.locationAbnormal,
      photos: photos.length > 0 ? photos : undefined,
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
          name="location"
          render={({ field }) => (
            <FormItem>
              <FormLabel>现场定位</FormLabel>
              <FormControl>
                <Input placeholder="如：XX 停车场东门值班室" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="distanceMeters"
          render={({ field }) => (
            <FormItem>
              <FormLabel>距服务地址（米）</FormLabel>
              <FormControl>
                <Input inputMode="numeric" placeholder="如 120" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="locationAbnormal"
          render={({ field }) => (
            <FormItem>
              <FormLabel>定位异常</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="请选择定位状态" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {LOCATION_ABNORMALS.map((item: LocationAbnormal) => (
                    <SelectItem key={item} value={item}>
                      {LOCATION_ABNORMAL_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormDescription>缺省为正常，超出服务范围可选择超范围继续。</FormDescription>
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
        <Button
          type="submit"
          className="w-full"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? '提交中' : '确认签到'}
        </Button>
      </form>
    </Form>
  );
};
