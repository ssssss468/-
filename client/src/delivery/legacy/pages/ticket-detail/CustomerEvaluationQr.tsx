import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { Image } from '@client/src/components/ui/image';

export function CustomerEvaluationQr({ src, label }: { src: string; label: string }) {
  const [copying, setCopying] = useState(false);
  const [message, setMessage] = useState('');

  const copy = async () => {
    setMessage('');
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
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <UniversalLink
        to={src}
        download={`${label}.png`}
        aria-label={`点击保存${label}`}
        className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <Image
          src={src}
          alt={`${label}，点击保存到手机`}
          width={240}
          height={240}
          className="h-auto max-w-full cursor-pointer rounded-lg border bg-white transition-opacity hover:opacity-90"
        />
      </UniversalLink>
      <p className="text-xs text-muted-foreground">点击二维码可保存到手机，也可长按图片保存。</p>
      <Button type="button" variant="outline" className="min-h-11"
        disabled={copying} onClick={() => void copy()}>
        <Copy className="size-4" aria-hidden="true" />
        {copying ? '正在复制…' : '复制二维码'}
      </Button>
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      <UniversalLink to={src} download={`${label}.png`}
        className="inline-flex min-h-11 items-center text-sm text-primary underline">下载二维码图片</UniversalLink>
    </div>
  );
}
