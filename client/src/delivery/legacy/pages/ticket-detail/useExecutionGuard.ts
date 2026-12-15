import { useEffect } from 'react';

export type ExecutionGuard = 'busy' | 'unsaved' | undefined;

export function useExecutionGuard(
  dirty: boolean,
  pending: boolean,
  onChange?: (value: ExecutionGuard) => void,
) {
  const reason = pending ? 'busy' : dirty ? 'unsaved' : undefined;
  useEffect(() => {
    onChange?.(reason);
    if (!reason) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onChange?.(undefined);
    };
  }, [reason, onChange]);
}
