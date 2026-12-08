import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { updateSysParam } from '@client/src/delivery/legacy/api/settings';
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
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import type { SysParamItem, UpdateSysParamRequest } from '@shared/delivery-source/api.interface';

import { getSettingsErrorMessage } from './helpers';

const paramSchema = z.object({
  paramValue: z.string().trim().min(1, '参数值不能为空'),
});

type ParamFormValues = z.infer<typeof paramSchema>;

interface ParamEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  param: SysParamItem | null;
}

const ParamEditDialog = ({ open, onOpenChange, param }: ParamEditDialogProps) => {
  const queryClient = useQueryClient();
  const form = useForm<ParamFormValues>({
    resolver: zodResolver(paramSchema),
    defaultValues: { paramValue: '' },
  });

  useEffect(() => {
    if (open) {
      form.reset({ paramValue: param?.paramValue ?? '' });
    }
  }, [open, param, form]);

  const mutation = useMutation({
    mutationFn: (payload: { paramKey: string; body: UpdateSysParamRequest }) =>
      updateSysParam(payload.paramKey, payload.body),
    retry: false,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sys-params'] });
      toast.success('业务参数已保存');
      onOpenChange(false);
    },
    onError: (error: unknown) => {
      toast.error(getSettingsErrorMessage(error, '保存业务参数失败'));
    },
  });

  const onSubmit: SubmitHandler<ParamFormValues> = (values) => {
    if (!param) return;
    const body: UpdateSysParamRequest = { paramValue: values.paramValue };
    mutation.mutate({ paramKey: param.paramKey, body });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑业务参数</DialogTitle>
          <DialogDescription>
            {param ? `参数键：${param.paramKey}` : '未选择参数'}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="paramValue"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    参数值{' '}
                    <span aria-hidden="true" className="text-destructive">
                      *
                    </span>
                  </FormLabel>
                  <FormControl>
                    <Input placeholder="请输入参数值" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {param?.remark ? (
              <p className="text-xs text-muted-foreground">{param.remark}</p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={mutation.isPending || !param}>
                {mutation.isPending ? '保存中…' : '保存'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default ParamEditDialog;
