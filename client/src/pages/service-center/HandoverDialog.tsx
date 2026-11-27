import { useState } from 'react';
import { ArrowRightLeft, LoaderCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type { BusinessRecord } from '../../../../shared/api.interface';
import { useService } from './service-context';
import { display, LinkPicker } from './RecordEditor';
export default function HandoverDialog({
  projectId,
  old,
  contacts,
  onClose,
  onSaved,
}: {
  projectId: string;
  old: BusinessRecord;
  contacts: BusinessRecord[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { changed, metadata } = useService();
  const [next, setNext] = useState<string[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [date, setDate] = useState('');
  const [scope, setScope] = useState(String(old.values['负责范围'] ?? ''));
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const oldParty: string[] = Array.isArray(old.values['运营／使用方'])
    ? old.values['运营／使用方']
    : [];
  const associated = contacts.filter(
    (r) =>
      Array.isArray(r.values['对接运营／使用方']) &&
      r.values['对接运营／使用方'].some((id: string) => oldParty.includes(id)),
  );
  const submit = async (): Promise<void> => {
    if (!next[0] || !date) {
      setError('请选择新运营／使用方并填写交接日期');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await serviceCenter.handover(projectId, {
        oldRelationId: old.id,
        newPartyId: next[0],
        effectiveDate: date,
        scope,
        note,
        contactRelationIds: selected,
        requestId,
      });
      changed();
      onSaved();
      onClose();
    } catch (e: unknown) {
      setError(getApiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="business-dialog">
        <DialogHeader>
          <DialogTitle>运营／使用方交接</DialogTitle>
          <DialogDescription>
            保留原单位档案，按交接日期调整项目关系。
          </DialogDescription>
        </DialogHeader>
        <div className="editor-body">
          <div className="handover-from">
            <small>原运营／使用方</small>
            <strong>{display(old, '运营／使用方')}</strong>
          </div>
          <div className="editor-fields">
            <div className="editor-field">
              <label>新运营／使用方 *</label>
              <LinkPicker
                target="parties"
                value={next}
                labels={names}
                onChange={(ids, labels) => {
                  setNext(ids);
                  setNames(labels);
                }}
              />
            </div>
            <div className="editor-field">
              <label htmlFor="handover-date">交接日期 *</label>
              <Input
                id="handover-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <div className="editor-field full-span">
              <label htmlFor="handover-scope">负责范围</label>
              <Input
                id="handover-scope"
                value={scope}
                onChange={(event) => setScope(event.target.value)}
              />
            </div>
            <div className="editor-field full-span">
              <label htmlFor="handover-note">交接说明</label>
              <Textarea
                id="handover-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          </div>
          {associated.length > 0 && (
            <div className="handover-contacts">
              <h4>同步结束哪些旧联系人关系？</h4>
              <p>未勾选的联系人关系将继续保留，请逐项核对。</p>
              {associated.map((r) => (
                <label key={r.id}>
                  <Checkbox
                    checked={selected.includes(r.id)}
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked
                          ? [...selected, r.id]
                          : selected.filter((id: string) => id !== r.id),
                      )
                    }
                  />
                  {display(r, '联系人')}
                </label>
              ))}
            </div>
          )}
          {date && names[0] && (
            <div className="handover-preview">
              <ArrowRightLeft size={17} />
              <p>
                <strong>{names[0]}</strong>从 {date}{' '}
                开始负责此范围；原运营关系及勾选的联系人关系结束于交接日前一天。
              </p>
            </div>
          )}
        </div>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button disabled={busy || !metadata.writesEnabled} onClick={submit}>
            {busy && <LoaderCircle className="spin" size={15} />}确认交接
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
