import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getDeliveryFields, saveDeliveryFields } from '@client/src/delivery/legacy/api/delivery-fields';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Checkbox } from '@client/src/delivery/legacy/components/ui/checkbox';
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
  ACTION_RESULTS,
  ACTION_RESULT_LABELS,
  type ActionResult,
  type ProcedureSubmitRequest,
} from '@shared/delivery-source/api.interface';
import { submitProcedure } from '../../api';
import { useTicketAction } from '../../hooks';
import { optionalNumber, optionalText, parsePhotoUrls } from '../../utils';

const procedureSchema = z.object({
  procedureName: z.string().optional(),
  actionName: z.string().min(1, '请填写动作名称'),
  actionResult: z.string().min(1, '请选择处理结果'),
  workMinutes: z
    .string()
    .optional()
    .refine(
      (value) =>
        value === undefined ||
        value.trim() === '' ||
        (/^\d{1,4}$/.test(value.trim()) && Number(value) > 0),
      '请填写工时（正整数分钟）',
    ),
  photos: z.string().optional(),
  note: z.string().optional(),
  advanceNode: z.boolean(),
});

type ProcedureInput = z.input<typeof procedureSchema>;
type ProcedureValues = z.output<typeof procedureSchema>;

interface ProcedureFormProps {
  construction?: boolean;
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

export const ProcedureForm = ({
  ticketId,
  staffId,
  onDone,
  construction = false,
}: ProcedureFormProps) => {
  const form = useForm<ProcedureInput, unknown, ProcedureValues>({
    resolver: zodResolver(procedureSchema),
    defaultValues: {
      procedureName: '',
      actionName: '',
      actionResult: 'done',
      workMinutes: '',
      photos: '',
      note: '',
      advanceNode: false,
    },
  });
  const mutation = useTicketAction<ProcedureSubmitRequest>(
    ticketId,
    submitProcedure,
    staffId,
    '工序已提交',
    onDone,
  );

  const cache = useQueryClient();
  const draft = useQuery({ queryKey: ['delivery-fields', ticketId], queryFn: () => getDeliveryFields(ticketId), enabled: construction, retry: false });
  useEffect(() => {
    if (construction && !form.formState.isDirty && draft.data?.values.constructionDraft) {
      form.reset({ ...draft.data.values.constructionDraft, advanceNode: false });
    }
  }, [construction, draft.data, form]);
  const save = useMutation({
    mutationFn: async () => {
      if (!draft.data) throw new Error('施工资料尚未加载，请重试');
      const { advanceNode: _advance, ...values } = form.getValues();
      return saveDeliveryFields(ticketId, { revision: draft.data.revision,
        values: { ...draft.data.values, constructionDraft: values } });
    }, retry: false,
    onSuccess: (value) => {
      cache.setQueryData(['delivery-fields', ticketId], value);
      toast.success('施工资料已保存，未提交审核或推进节点');
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '施工资料保存失败')),
  });

  const onSubmit: SubmitHandler<ProcedureValues> = (data) => {
    const actionResult = ACTION_RESULTS.find(
      (item: ActionResult) => item === data.actionResult,
    );
    if (!actionResult) return;
    const photos = parsePhotoUrls(data.photos);
    const body: ProcedureSubmitRequest = {
      procedureName: optionalText(data.procedureName),
      actionName: data.actionName.trim(),
      actionResult,
      workMinutes: optionalNumber(data.workMinutes),
      photos: photos.length > 0 ? photos : undefined,
      note: optionalText(data.note),
      advanceNode: data.advanceNode,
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
        {construction && draft.isError ? <p className="text-sm text-destructive">施工草稿加载失败，请关闭后重试。</p> : null}
        <FormField
          control={form.control}
          name="procedureName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>工序名称</FormLabel>
              <FormControl>
                <Input placeholder="如 道闸主体安装" {...field} />
              </FormControl>
              <FormDescription>
                按流程图的工序名称填写，可留空后在动作名称中说明。
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="actionName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                动作名称
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <Input placeholder="如：安装道闸主机" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="actionResult"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                处理结果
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
                  {ACTION_RESULTS.map((item: ActionResult) => (
                    <div
                      key={item}
                      className="flex items-center gap-2"
                    >
                      <RadioGroupItem
                        value={item}
                        id={`procedure-result-${item}`}
                      />
                      <Label htmlFor={`procedure-result-${item}`}>
                        {ACTION_RESULT_LABELS[item]}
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
              <FormLabel>发生工时（分钟）</FormLabel>
              <FormControl>
                <Input
                  inputMode="numeric"
                  placeholder="如 45"
                  {...field}
                />
              </FormControl>
              <FormDescription>本次工序耗时，用于工时统计，可留空。</FormDescription>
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
              <FormLabel>备注</FormLabel>
              <FormControl>
                <Textarea placeholder="可填写现场情况" rows={3} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="advanceNode"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2 space-y-0">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                />
              </FormControl>
              <FormLabel className="font-normal">
                完成本节点并推进流程
              </FormLabel>
            </FormItem>
          )}
        />
        <FormDescription>
          交付工单按施工、调试、验收顺序推进。
        </FormDescription>
        {construction ? <Button type="button" variant="outline" className="w-full"
          disabled={save.isPending || mutation.isPending || draft.isLoading || draft.isError}
          onClick={() => save.mutate()}>{save.isPending ? '保存中…' : '保存'}</Button> : null}
        <Button
          type="submit"
          className="w-full"
          disabled={mutation.isPending || save.isPending}
        >
          {mutation.isPending ? '提交中' : '提交工序'}
        </Button>
      </form>
    </Form>
  );
};
