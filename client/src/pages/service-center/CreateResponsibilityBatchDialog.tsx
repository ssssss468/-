import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { serviceCenter } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api-error';
import { needsOutboundNo } from '../../../../shared/contract-responsibility';
import type { ContractResponsibilityGroup } from '@shared/api.interface';
import { clauseValue } from './ContractResponsibilityCards';

export default function CreateResponsibilityBatchDialog({ group, projectId, onClose, onSaved }: {
  group: ContractResponsibilityGroup; projectId?: string; onClose: () => void; onSaved: () => void;
}) {
  const client = useQueryClient();
  const [startRule, setStartRule] = useState<string>(clauseValue(group.clause, '起算规则'));
  const [outbound, setOutbound] = useState('');
  const outboundNo = needsOutboundNo(startRule) ? outbound.trim() : undefined;
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const lock = useRef<boolean>(false);
  const requestId = useRef<string>(crypto.randomUUID());
  const submitted = useRef<string>('');
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (lock.current || !group.clause) return;
    if (!startRule.trim() || !startDate || !endDate) { setError('请填写起算规则和开始、结束时间'); return; }
    if (outboundNo === '') { setError('请填写出库单号'); return; }
    if (endDate < startDate) { setError('结束时间不能早于开始时间'); return; }
    const signature: string = JSON.stringify([startRule.trim(), outboundNo, startDate, endDate]);
    // An unchanged retry keeps its idempotency key; an edited submission is a new operation.
    if (submitted.current && submitted.current !== signature) requestId.current = crypto.randomUUID();
    submitted.current = signature;
    lock.current = true; setSaving(true); setError('');
    try {
      await serviceCenter.createResponsibilityBatch({ contractNo: group.contractNo, clauseId: group.clause.id,
        projectId, outboundNo, startRule: startRule.trim(), startDate, endDate, requestId: requestId.current });
      await Promise.all([
        client.invalidateQueries({ queryKey: ['responsibility-contracts'] }),
        client.invalidateQueries({ queryKey: ['responsibility-contract-batches'] }),
      ]);
      onSaved();
    } catch (reason: unknown) { setError(getApiErrorMessage(reason)); }
    finally { lock.current = false; setSaving(false); }
  };
  return <Dialog open onOpenChange={(open: boolean) => { if (!open && !saving) onClose(); }}>
    <DialogContent className="business-dialog" onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }}
      onPointerDownOutside={(event) => { if (saving) event.preventDefault(); }}>
      <DialogHeader><DialogTitle>新增批次服务责任</DialogTitle>
        <DialogDescription className="sr-only">合同号自动带入，起算规则默认取合同条款</DialogDescription>
      </DialogHeader>
      <form onSubmit={(event: FormEvent<HTMLFormElement>) => void submit(event)} className="grid gap-5">
        <div className="grid gap-2"><Label htmlFor="batch-contract-no">合同号</Label>
          <Input id="batch-contract-no" value={group.contractNo} readOnly /></div>
        <div className="grid gap-2"><Label htmlFor="batch-start-rule">起算规则</Label>
          <Input id="batch-start-rule" value={startRule} maxLength={1000} required disabled={saving}
            onChange={(event) => setStartRule(event.target.value)} /></div>
        {outboundNo !== undefined && <div className="grid gap-2">
          <Label htmlFor="batch-outbound-no">出库单号</Label>
          <Input id="batch-outbound-no" value={outbound} maxLength={100} required disabled={saving}
            onChange={(event) => setOutbound(event.target.value)} />
        </div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2"><Label htmlFor="batch-start-date">开始时间</Label>
            <Input id="batch-start-date" type="date" min="1900-01-01" max="9999-12-31" value={startDate} required disabled={saving}
              onChange={(event) => setStartDate(event.target.value)} /></div>
          <div className="grid gap-2"><Label htmlFor="batch-end-date">结束时间</Label>
            <Input id="batch-end-date" type="date" min={startDate || '1900-01-01'} max="9999-12-31" value={endDate} required disabled={saving}
              onChange={(event) => setEndDate(event.target.value)} /></div>
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={onClose}>取消</Button>
          <Button type="submit" disabled={saving}>{saving ? '保存中…' : '保存'}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
