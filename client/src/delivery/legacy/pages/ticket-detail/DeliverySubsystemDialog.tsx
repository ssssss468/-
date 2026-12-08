import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { createDeliverySubsystemSchema, type CreateDeliverySubsystemRequest, type DeliveryFieldDocument, type DeliverySubsystem } from '@shared/delivery-source/api.interface';
import { createDeliverySubsystem } from '@client/src/delivery/legacy/api/delivery-fields';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@client/src/delivery/legacy/components/ui/dialog';
import { Form, FormField, FormControl, FormItem, FormLabel, FormMessage } from '@client/src/delivery/legacy/components/ui/form';
import { Input } from '@client/src/delivery/legacy/components/ui/input';

interface Props { document: DeliveryFieldDocument; onClose: () => void; onCreated: (subsystem: DeliverySubsystem) => void }
type FormInput = z.input<typeof createDeliverySubsystemSchema>;

export default function DeliverySubsystemDialog({ document, onClose, onCreated }: Props) {
  const cache = useQueryClient();
  const form = useForm<FormInput, unknown, CreateDeliverySubsystemRequest>({
    resolver: zodResolver(createDeliverySubsystemSchema),
    defaultValues: { name: '', productType: '', systemSoftware: '', parkcode: '', authorizationTime: '' },
  });
  const save = useMutation({
    mutationFn: (value: CreateDeliverySubsystemRequest) => createDeliverySubsystem(document.ticketId, value),
    retry: false,
    onSuccess: async (value: DeliverySubsystem) => {
      await cache.invalidateQueries({ queryKey: ['delivery-subsystems', document.ticketId] });
      onCreated(value); toast.success('子系统已创建，保存工单后完成关联'); onClose();
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '子系统创建失败')),
  });
  const fields = [
    ['name', '子系统名称'], ['productType', '产品类型'], ['systemSoftware', '系统软件'],
    ['authorizationTime', '授权时间'], ['parkcode', 'parkcode'],
  ] as const;
  return <Dialog open onOpenChange={(open: boolean) => { if (!open) onClose(); }}>
    <DialogContent><DialogHeader><DialogTitle>创建子系统</DialogTitle>
      <DialogDescription>项目、销售合同从交付工单带入；子系统名称与业务系统名称保持一致。</DialogDescription>
    </DialogHeader>
      <div className="space-y-1 text-sm"><p>项目：{document.projectName ?? '未关联'}</p>
        <p>销售合同：{document.contractNo ?? '未关联'}</p><p>地址：{document.projectAddress || '项目地址未补齐'}</p></div>
      <Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit((value) => save.mutate(value))}>
        {fields.map(([name, label]) => <FormField key={name} control={form.control} name={name} render={({ field }) => <FormItem>
          <FormLabel>{label}{['name', 'productType', 'systemSoftware'].includes(name) ? ' *' : ''}</FormLabel>
          <FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage />
        </FormItem>} />)}
        <p className="text-xs text-muted-foreground">授权时间来源及各软件的parkcode必填范围，沿用原图待确认事项。</p>
        <Button type="submit" disabled={save.isPending || !document.projectId || !document.contractId}>创建并选择</Button>
      </form></Form>
    </DialogContent>
  </Dialog>;
}
