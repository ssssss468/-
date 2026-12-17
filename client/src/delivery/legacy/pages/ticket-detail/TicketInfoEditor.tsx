import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { TicketDetail, UpdateTicketInfoRequest } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Label } from '@client/src/delivery/legacy/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@client/src/delivery/legacy/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { toast } from 'sonner';
import DeliveryLocationPicker, { type PickedLocation } from './DeliveryLocationPicker';
const labels = {
  title: '标题',
  contactName: '联系人',
  contactPhone: '联系电话',
  province: '省',
  city: '市',
  district: '区',
  serviceAddress: '服务地址',
} as const;
const initial = (ticket: TicketDetail): UpdateTicketInfoRequest => ({
  title: ticket.title,
  contactName: ticket.contactName || '',
  contactPhone: ticket.contactPhone || '',
  province: ticket.province || '',
  city: ticket.city || '',
  district: ticket.district || '',
  serviceAddress: ticket.serviceAddress || '',
});
export default function TicketInfoEditor({ ticket, initiallyOpen=false, hideTrigger=false, onClose }: { ticket: TicketDetail;initiallyOpen?:boolean;hideTrigger?:boolean;onClose?:()=>void }) {
  const [params, setParams] = useSearchParams(),
    [open, setOpen] = useState(initiallyOpen),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [values, setValues] = useState(() => initial(ticket));
  const [pickerOpen, setPickerOpen] = useState(false);
  // 通用工单只保存地址和省市区；坐标仅在本次编辑中用于再次打开地图。
  const [previewLocation, setPreviewLocation] = useState<PickedLocation | null>(null);
  const cache = useQueryClient();
  useEffect(() => {
    if (!open) {
      setPickerOpen(false);
      setPreviewLocation(null);
      onClose?.();
    }
  }, [open, onClose]);
  useEffect(() => {
    if (params.get('edit') === '1') {
      setValues(initial(ticket));
      setPickerOpen(false);
      setPreviewLocation(null);
      setError('');
      setOpen(true);
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.delete('edit');
          return next;
        },
        { replace: true },
      );
    }
  }, [params, setParams, ticket]);
  return (
    <>
      {!hideTrigger&&<div className="flex justify-end">
        <Button
          variant="outline"
          onClick={() => {
            setValues(initial(ticket));
            setPickerOpen(false);
            setPreviewLocation(null);
            setError('');
            setOpen(true);
          }}
        >
          编辑信息
        </Button>
      </div>}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
      >
        <DialogContent className="delivery-dialog">
          <DialogHeader>
            <DialogTitle>编辑工单信息</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!values.title.trim()) {
                setError('请填写标题');
                return;
              }
              setBusy(true);
              setError('');
              try {
                await axiosForBackend({
                  url: `/api/delivery-migrated/tickets/${ticket.id}/info`,
                  method: 'POST',
                  data: values,
                });
                await Promise.all([
                  cache.invalidateQueries({ queryKey: ['tickets'] }),
                  cache.invalidateQueries({ queryKey: ['ticket', ticket.id] }),
                ]);
                toast.success('工单信息已保存');
                setOpen(false);
              } catch (reason) {
                setError(getErrorMessage(reason, '保存失败，请重试'));
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {(Object.keys(labels) as Array<keyof typeof labels>).map((key) => (
                <div
                  key={key}
                  className={
                    key === 'title' || key === 'serviceAddress'
                      ? 'space-y-2 sm:col-span-2'
                      : 'space-y-2'
                  }
                >
                  <Label htmlFor={'edit-' + key}>
                    {labels[key]}
                    {key === 'title' ? ' *' : ''}
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id={'edit-' + key}
                      className="min-w-0 flex-1"
                      value={values[key]}
                      disabled={busy}
                      required={key === 'title'}
                      maxLength={
                        key === 'title'
                          ? 200
                          : key === 'serviceAddress'
                            ? 255
                            : ['province', 'city', 'district'].includes(key)
                              ? 32
                              : 100
                      }
                      onChange={(event) => {
                        const value = event.target.value;
                        setValues((previous) => ({ ...previous, [key]: value }));
                        if (['serviceAddress', 'province', 'city', 'district'].includes(key)) {
                          setPreviewLocation(null);
                        }
                      }}
                    />
                    {key === 'serviceAddress' && (
                      <Button
                        type="button"
                        variant="outline"
                        className="shrink-0"
                        disabled={busy}
                        onClick={() => setPickerOpen(true)}
                      >
                        地图选址
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? '保存中…' : '保存工单信息'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {open && pickerOpen && (
        <DeliveryLocationPicker
          longitude={previewLocation?.longitude ?? null}
          latitude={previewLocation?.latitude ?? null}
          address={values.serviceAddress}
          onClose={() => setPickerOpen(false)}
          onSelect={(location) => {
            setValues((previous) => ({
              ...previous,
              serviceAddress: location.serviceAddress,
              province: location.province,
              city: location.city,
              district: location.district,
            }));
            setPreviewLocation(location);
            setPickerOpen(false);
          }}
        />
      )}
    </>
  );
}
