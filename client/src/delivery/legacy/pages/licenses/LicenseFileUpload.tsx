import { useRef, useState } from 'react';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { licenseFileSizeError, type LicenseAttachment } from '@shared/delivery-source/license-attachments';
import { TicketAttachment } from '../ticket-detail/TicketAttachment';
import { uploadLicenseAttachment } from './license-file-upload';
import { getErrorMessage } from '../../utils/api-error';

interface Props {
  value?: LicenseAttachment[];
  onChange?: (files: LicenseAttachment[]) => void;
  disabled?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
}

export default function LicenseFileUpload({ value = [], onChange, disabled = false, onUploadingChange }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const current = useRef(value);
  current.current = value;
  const update = (files: LicenseAttachment[]) => {
    current.current = files;
    onChange?.(files);
  };
  return <section className="space-y-2">
    <p className="text-xs text-muted-foreground">单个文件不超过40MB，不能上传空文件。移除仅从本次申请中移除。</p>
    <div className="ticket-attachment-grid grid grid-cols-2 gap-2">{value.map(file => <div key={file.filePath} className="min-w-0 rounded-md border bg-muted/20 p-2">
      <TicketAttachment name={file.name} url={file.url} />
      <Button type="button" variant="ghost" disabled={disabled || uploading} onClick={() => update(current.current.filter(item => item.filePath !== file.filePath))}>移除</Button>
    </div>)}</div>
    <Input type="file" multiple aria-label="上传申请文件" disabled={disabled || uploading} onChange={async event => {
      const input = event.currentTarget;
      const selected = Array.from(input.files ?? []);
      input.value = '';
      if (!selected.length) return;
      const invalid = selected.map(file => licenseFileSizeError(file.size)).find(Boolean);
      if (invalid) { setError(invalid); return; }
      setError('');
      setUploading(true);
      onUploadingChange?.(true);
      try {
        const response = await http.get<{ prefix: string }>('/api/delivery-migrated/software-licenses/upload-context');
        for (const file of selected) {
          const added = await uploadLicenseAttachment(file, response.data.prefix);
          update([...current.current, added]);
        }
      } catch (uploadError) {
        setError(getErrorMessage(uploadError, '上传失败，请重新选择失败的文件；已成功上传的文件仍保留'));
      } finally {
        setUploading(false);
        onUploadingChange?.(false);
      }
    }} />
    {uploading && <p role="status">正在上传申请文件…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
