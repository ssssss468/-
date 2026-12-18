import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { Image } from '@client/src/components/ui/image';

export function CustomerEvaluationQr({ src, label }: { src: string; label: string }) {
  const [copying, setCopying] = useState(false);
  const [message, setMessage] = useState('');
  const [saveAvailable, setSaveAvailable] = useState(false);

  const copy = async () => {
    setMessage('');
    setSaveAvailable(false);
    setCopying(true);
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('clipboard unavailable');
      }
      const bytes = Uint8Array.from(atob(src.split(',')[1]), character => character.charCodeAt(0));
      const image = new Blob([bytes], { type: 'image/png' });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
      setMessage('二维码已复制，可粘贴发送给客户');
    } catch {
      setMessage('当前浏览器未能复制图片，可保存二维码后发送给客户');
      setSaveAvailable(true);
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <Image src={src} alt={label} width={240} height={240}
        className="h-auto max-w-full rounded-lg border bg-white" />
      <Button type="button" variant="outline" className="min-h-11"
        disabled={copying} onClick={() => void copy()}>
        <Copy className="size-4" aria-hidden="true" />
        {copying ? '正在复制…' : '复制二维码'}
      </Button>
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      {saveAvailable && <UniversalLink to={src} download={`${label}.png`}
        className="inline-flex min-h-11 items-center text-sm text-primary underline">保存二维码图片</UniversalLink>}
    </div>
  );
}
