import { useCallback, useEffect, useRef, useState } from 'react';

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface AutoSaveOptions<T> {
  enabled: boolean;
  dirty: boolean;
  value: T;
  busy?: boolean;
  delayMs?: number;
  save: (value: T) => Promise<unknown>;
  onSaved: (result: unknown, sent: T, latest: T) => void;
}

export function useDebouncedAutoSave<T>({
  enabled,
  dirty,
  value,
  busy = false,
  delayMs = 1000,
  save,
  onSaved,
}: AutoSaveOptions<T>) {
  const valueRef = useRef(value);
  const dirtyRef = useRef(dirty);
  const enabledRef = useRef(enabled);
  const busyRef = useRef(busy);
  const saveRef = useRef(save);
  const onSavedRef = useRef(onSaved);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<number | null>(null);
  const lastSaved = useRef('');
  const [status, setStatus] = useState<AutoSaveStatus>('idle');
  const [savedAt, setSavedAt] = useState('');
  const [error, setError] = useState<unknown>(undefined);

  valueRef.current = value;
  dirtyRef.current = dirty;
  enabledRef.current = enabled;
  busyRef.current = busy;
  saveRef.current = save;
  onSavedRef.current = onSaved;

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const run = useCallback(async () => {
    clearTimer();
    if (inFlight.current) await inFlight.current.catch(() => undefined);
    if (!enabledRef.current || busyRef.current) return;
    const sent = valueRef.current;
    const sentJson = JSON.stringify(sent);
    if (!dirtyRef.current || sentJson === lastSaved.current) return;
    const task = (async () => {
      setError(undefined);
      setStatus('saving');
      try {
        const result = await saveRef.current(sent);
        lastSaved.current = sentJson;
        onSavedRef.current(result, sent, valueRef.current);
        setStatus('saved');
        setSavedAt(
          new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        );
        if (JSON.stringify(valueRef.current) !== sentJson) {
          window.setTimeout(() => {
            void run();
          }, 250);
        }
      } catch (err) {
        setStatus('error');
        setError(err);
      }
    })();
    inFlight.current = task.finally(() => {
      inFlight.current = null;
    });
    await inFlight.current.catch(() => undefined);
  }, [clearTimer]);

  useEffect(() => {
    if (!enabled || !dirty || busy) return;
    clearTimer();
    timer.current = window.setTimeout(() => {
      void run();
    }, delayMs);
    return clearTimer;
  }, [enabled, dirty, value, busy, delayMs, run, clearTimer]);

  useEffect(() => {
    if (!enabled) return;
    const flush = () => {
      if (dirtyRef.current) void run();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [enabled, run]);

  return { status, savedAt, error, flush: run };
}
