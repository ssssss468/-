import { Loader2, Save } from 'lucide-react';
import { Button } from '@client/src/delivery/legacy/components/ui/button';

interface ExecutionSaveBarProps {
  ariaLabel: string;
  message: string;
  tone?: 'muted' | 'success' | 'error';
  hint?: string;
  disabled?: boolean;
  saving?: boolean;
  onSave: () => void;
}

export default function ExecutionSaveBar({
  ariaLabel,
  message,
  tone = 'muted',
  hint,
  disabled = false,
  saving = false,
  onSave,
}: ExecutionSaveBarProps) {
  const toneClass = tone === 'error'
    ? 'text-destructive'
    : tone === 'success' ? 'text-emerald-700' : 'text-muted-foreground';
  return (
    <footer
      aria-label={ariaLabel}
      className="sticky bottom-0 z-20 -mx-4 mt-4 space-y-2 border-t bg-background/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p role={tone === 'error' ? 'alert' : 'status'} className={`text-sm ${toneClass}`}>{message}</p>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full shrink-0 gap-2 bg-background sm:w-40"
          disabled={disabled || saving}
          onClick={onSave}
        >
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
          {saving ? '正在保存…' : '暂存'}
        </Button>
      </div>
    </footer>
  );
}
