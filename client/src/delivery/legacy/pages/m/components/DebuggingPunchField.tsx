import { useState } from 'react';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

type Props = {
  label: string;
  recordedAt?: string | null;
  address?: string;
  longitude?: number | null;
  latitude?: number | null;
  disabled?: boolean;
  onPunch: () => void;
  onCorrect: (value: { actualAt: string; longitude: number; latitude: number; address: string }) => Promise<void>;
};

const localValue = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function DebuggingPunchField({ label, recordedAt, address, longitude, latitude, disabled, onPunch, onCorrect }: Props) {
  const [open, setOpen] = useState(false);
  const [actualAt, setActualAt] = useState(localValue(recordedAt));
  const [editedAddress, setEditedAddress] = useState(address ?? '');
  const [editedLongitude, setEditedLongitude] = useState(longitude == null ? '' : String(longitude));
  const [editedLatitude, setEditedLatitude] = useState(latitude == null ? '' : String(latitude));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const edit = () => {
    setActualAt(localValue(recordedAt));
    setEditedAddress(address ?? '');
    setEditedLongitude(longitude == null ? '' : String(longitude));
    setEditedLatitude(latitude == null ? '' : String(latitude));
    setError('');
    setOpen(true);
  };

  const save = async () => {
    const parsedLongitude = Number(editedLongitude);
    const parsedLatitude = Number(editedLatitude);
    if (!actualAt || !Number.isFinite(Date.parse(actualAt)) || !editedAddress.trim()
      || !editedLongitude.trim() || !editedLatitude.trim()
      || !Number.isFinite(parsedLongitude) || Math.abs(parsedLongitude) > 180
      || !Number.isFinite(parsedLatitude) || Math.abs(parsedLatitude) > 90) {
      setError('请填写有效的时间、地址和经纬度');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onCorrect({
        actualAt: recordedAt && actualAt === localValue(recordedAt) ? recordedAt : new Date(actualAt).toISOString(),
        longitude: parsedLongitude,
        latitude: parsedLatitude,
        address: editedAddress.trim(),
      });
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '修改失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return <section className="space-y-2">
    {recordedAt ? <>
      <Button type="button" variant="outline" className="w-full justify-between" disabled={disabled} onClick={edit}>
        <span>{label} · {new Date(recordedAt).toLocaleString()}</span>
        <span>修改</span>
      </Button>
      <p className="break-words text-sm text-muted-foreground">{address || '未记录地址'} · {longitude ?? '—'}，{latitude ?? '—'}</p>
    </> : <Button type="button" className="w-full" disabled={disabled} onClick={onPunch}>{label}</Button>}
    <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
      <DialogContent>
        <DialogTitle>修改{label}</DialogTitle>
        <DialogDescription>修改后会保留本次打卡记录，并更新当前显示的时间、地址和经纬度。</DialogDescription>
        <div className="space-y-3">
          <label className="space-y-1 text-sm">打卡时间<Input type="datetime-local" value={actualAt} disabled={saving} onChange={event => setActualAt(event.target.value)} /></label>
          <label className="space-y-1 text-sm">地址<Textarea value={editedAddress} disabled={saving} onChange={event => setEditedAddress(event.target.value)} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm">经度<Input type="number" value={editedLongitude} disabled={saving} onChange={event => setEditedLongitude(event.target.value)} /></label>
            <label className="space-y-1 text-sm">纬度<Input type="number" value={editedLatitude} disabled={saving} onChange={event => setEditedLatitude(event.target.value)} /></label>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>取消</Button>
            <Button type="button" disabled={saving} onClick={() => void save()}>{saving ? '保存中…' : '保存修改'}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
