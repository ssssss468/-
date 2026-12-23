import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { Dialog } from '@/components/ui/dialog';
import {
  DateTimePickerDialog,
  toDateTimeLocalValue,
} from '@client/src/delivery/legacy/components/DateTimePickerDialog';

type Props = {
  label: string;
  recordedAt?: string | null;
  address?: string;
  longitude?: number | null;
  latitude?: number | null;
  disabled?: boolean;
  loading?: boolean;
  onPunch: () => void;
  onCorrect: (value: { actualAt: string; longitude: number; latitude: number; address: string }) => Promise<void>;
};

const localValue = (value?: string | null) => toDateTimeLocalValue(value);

export function DebuggingPunchField({ label, recordedAt, address, longitude, latitude, disabled, loading, onPunch, onCorrect }: Props) {
  const [open, setOpen] = useState(false);
  const [editedAddress, setEditedAddress] = useState(address ?? '');
  const [editedLongitude, setEditedLongitude] = useState(longitude == null ? '' : String(longitude));
  const [editedLatitude, setEditedLatitude] = useState(latitude == null ? '' : String(latitude));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const edit = () => {
    setEditedAddress(address ?? '');
    setEditedLongitude(longitude == null ? '' : String(longitude));
    setEditedLatitude(latitude == null ? '' : String(latitude));
    setError('');
    setOpen(true);
  };

  const save = async (selectedValue: string) => {
    const parsedLongitude = Number(editedLongitude);
    const parsedLatitude = Number(editedLatitude);
    if (!selectedValue || !Number.isFinite(Date.parse(selectedValue)) || !editedAddress.trim()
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
        actualAt: recordedAt && selectedValue === localValue(recordedAt) ? recordedAt : new Date(selectedValue).toISOString(),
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
    </> : <Button type="button" className="inline-flex w-full items-center justify-center gap-2" disabled={disabled || loading} onClick={onPunch}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {loading ? `正在${label}…` : label}
    </Button>}
    {open && <Dialog open onOpenChange={value => { if (!saving) setOpen(value); }}>
      <DateTimePickerDialog
        title={`修改${label}`}
        description="修改后会保留本次打卡记录，并更新当前显示的时间、地址和经纬度。"
        initialValue={recordedAt}
        busy={saving}
        error={error}
        confirmLabel="保存修改"
        onCancel={() => { if (!saving) setOpen(false); }}
        onConfirm={value => void save(value)}
      >
        <label className="space-y-1 text-sm">地址<Textarea value={editedAddress} disabled={saving} onChange={event => setEditedAddress(event.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm">经度<Input type="number" value={editedLongitude} disabled={saving} onChange={event => setEditedLongitude(event.target.value)} /></label>
          <label className="space-y-1 text-sm">纬度<Input type="number" value={editedLatitude} disabled={saving} onChange={event => setEditedLatitude(event.target.value)} /></label>
        </div>
      </DateTimePickerDialog>
    </Dialog>}
  </section>;
}
