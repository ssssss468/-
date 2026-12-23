import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { locateForCheckin, type CheckinLocation } from './amap-checkin';

type Point = CheckinLocation & { expiresAt: number };
const expired = '定位已过期，请重新定位';
const freshnessMs = 120_000;

type Props = { busy: boolean } & (
  | { photo: true; submit: (getPoint: () => CheckinLocation, file: File) => Promise<unknown> }
  | { photo: false; repair?: boolean; submit: (getPoint: () => CheckinLocation) => Promise<unknown> }
);

export function CheckinAction(props: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const generation = useRef(0);
  const [point, setPoint] = useState<Point>();
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = ++generation.current;
    let timer: ReturnType<typeof setTimeout>;
    void locateForCheckin().then(location => {
      if (generation.current !== request) return;
      setPoint({ ...location, expiresAt: Date.now() + freshnessMs });
      timer = setTimeout(() => {
        if (generation.current !== request) return;
        setPoint(undefined);
        setError(expired);
      }, freshnessMs);
    }).catch(cause => {
      if (generation.current === request) setError(getErrorMessage(cause, '定位失败，请检查定位权限后重试'));
    });
    return () => { generation.current++; clearTimeout(timer); };
  }, [attempt]);

  const send = async (file?: File) => {
    if (locked.current || props.busy || (props.photo && !file)) return;
    const request = generation.current;
    const getPoint = () => {
      if (!point || request !== generation.current || Date.now() >= point.expiresAt) throw Error(expired);
      return point;
    };
    locked.current = true;
    setSending(true);
    try {
      getPoint();
      if (props.photo && file) await props.submit(getPoint, file);
      else if (props.photo === false) await props.submit(getPoint);
    } catch (cause) {
      generation.current++;
      setPoint(undefined);
      setError(getErrorMessage(cause, '未能签到，请重新定位后重试'));
    } finally {
      locked.current = false;
      setSending(false);
    }
  };
  const locating = !point && !error;
  const label = props.photo === true ? '拍照签到' : props.repair ? '补充签到位置' : '点击签到';
  return <section className="space-y-2" aria-label="现场签到">
    <Button className="w-full" type="button" disabled={props.busy || sending || !point}
      onClick={() => props.photo ? fileInput.current?.click() : void send()}>
      {(sending || locating) && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {sending ? '正在签到…' : locating ? '正在定位…' : label}
    </Button>
    {props.photo && <input ref={fileInput} type="file" accept="image/*" className="hidden" aria-label="到场打卡照片"
      onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void send(file); }} />}
    {point && <p role="status" className="break-words text-sm">{point.address}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {props.photo && <p className="text-sm text-muted-foreground">选择到场照片后自动签到</p>}
    <Button type="button" variant="outline" disabled={locating || sending || props.busy}
      onClick={() => { generation.current++; setPoint(undefined); setError(''); setAttempt(v => v + 1); }}>
      {locating && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}{locating ? '正在定位…' : '重新定位'}
    </Button>
  </section>;
}
