import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  ACCEPTANCE_REQUIREMENTS, ACCEPTANCE_REQUIREMENT_LABELS, contractDeliverySourceSchema,
  type ContractDeliverySource,
} from '@shared/delivery-source/api.interface';
import { saveContractDeliverySource } from '@client/src/delivery/legacy/api/delivery-fields';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { UserSelect } from '@client/src/delivery/legacy/components/business-ui/user-select';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@client/src/delivery/legacy/components/ui/dialog';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@client/src/delivery/legacy/components/ui/form';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Select, SelectTrigger, SelectContent, SelectValue, SelectItem } from '@client/src/delivery/legacy/components/ui/select';

type SourceInput = z.input<typeof contractDeliverySourceSchema>;
interface Props {
  ticketId: string;
  contractId: string;
  contractNo: string | null;
  source: ContractDeliverySource;
  onClose: () => void;
}

export default function DeliverySourceDialog({ ticketId, contractId, contractNo, source, onClose }: Props) {
  const cache = useQueryClient();
  const form = useForm<SourceInput, unknown, ContractDeliverySource>({
    resolver: zodResolver(contractDeliverySourceSchema), defaultValues: source,
  });
  const save = useMutation({
    mutationFn: (value: ContractDeliverySource) => saveContractDeliverySource(contractId, value),
    retry: false,
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['delivery-fields', ticketId] });
      toast.success('销售合同来源信息已保存'); onClose();
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '合同来源信息保存失败')),
  });
  return <Dialog open onOpenChange={(open: boolean) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>维护销售合同来源信息</DialogTitle>
        <DialogDescription>保存到销售合同 {contractNo ?? ''}，关联工单从合同读取这些值。当前未接入ERP自动同步。</DialogDescription>
      </DialogHeader>
      <Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit((value) => save.mutate(value))}>
        <FormField control={form.control} name="salesUserId" render={({ field }) => <FormItem>
          <FormLabel>销售员（平台账号）</FormLabel><FormControl><UserSelect value={field.value || null}
            onChange={(value: string | null) => field.onChange(value ?? '')} placeholder="选择合同销售员" /></FormControl><FormMessage />
        </FormItem>} />
        <FormField control={form.control} name="salesName" render={({ field }) => <FormItem>
          <FormLabel>销售员姓名（ERP 带出，无平台账号时填写）</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage />
        </FormItem>} />
        <FormField control={form.control} name="surveyTicketNo" render={({ field }) => <FormItem>
          <FormLabel>勘察单号</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage />
        </FormItem>} />
        <FormField control={form.control} name="acceptanceRequirement" render={({ field }) => <FormItem>
          <FormLabel>验收要求</FormLabel><Select value={field.value ?? undefined} onValueChange={field.onChange}>
            <FormControl><SelectTrigger><SelectValue placeholder="选择销售合同中的验收要求" /></SelectTrigger></FormControl>
            <SelectContent>{ACCEPTANCE_REQUIREMENTS.map((value) => <SelectItem key={value} value={value}>{ACCEPTANCE_REQUIREMENT_LABELS[value]}</SelectItem>)}</SelectContent>
          </Select><FormMessage />
        </FormItem>} />
        <FormField control={form.control} name="serviceLevel" render={({ field }) => <FormItem>
          <FormLabel>服务等级</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage />
        </FormItem>} />
        <div className="flex flex-wrap justify-end gap-2"><Button type="submit" disabled={save.isPending}>保存合同来源信息</Button></div>
      </form></Form>
    </DialogContent>
  </Dialog>;
}
