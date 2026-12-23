import { uploadEmployeeAwareFile } from '@client/src/employee-auth/employee-upload';
import { watermarkImageFile } from '@client/src/delivery/legacy/utils/watermark-image';
import { deliveryStorageUrl } from '@shared/delivery-source/storage-url';
import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { AcceptanceDocument } from '@shared/delivery-source/acceptance-execution';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/delivery/legacy/components/ui/dialog';
import { toast } from 'sonner';
import { isImageAttachment, TicketAttachment } from '../../ticket-detail/TicketAttachment';
import { useExecutionGuard, type ExecutionGuard } from '../../ticket-detail/useExecutionGuard';
import { getErrorMessage } from '../../../utils/api-error';
import { FileText, Loader2, Upload } from 'lucide-react';
import './acceptance-execution.css';

interface AcceptancePanelProps {
  ticketId: string;
  managerView?: boolean;
  readOnly?: boolean;
  onGuardChange?: (value: ExecutionGuard) => void;
}

export default function AcceptanceExecutionPanel(props: AcceptancePanelProps) {
  return <AcceptanceEditor key={props.ticketId + '-' + !!props.managerView} {...props}/>;
}

function AcceptanceEditor({ ticketId, managerView = false, readOnly = false, onGuardChange }: AcceptancePanelProps) {
  const cache = useQueryClient();
  const key = ['delivery-acceptance', ticketId, managerView];
  const api = '/api/delivery-migrated/acceptance/';
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await http.get<AcceptanceDocument>(api + (managerView ? 'manager/' : '') + 'tickets/' + ticketId)).data,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    refetchInterval: current => current.state.data?.started === false ? 10000 : false,
  });
  const [files, setFiles] = useState<AcceptanceDocument['files']>([]);
  const [note, setNote] = useState('');
  const [baseline, setBaseline] = useState<AcceptanceDocument>();
  const [uploading, setUploading] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);
  const doc = query.data;
  const dirty = !!baseline && (JSON.stringify(files) !== JSON.stringify(baseline.files) || note !== baseline.note);

  function loadDocument(data: AcceptanceDocument) {
    setFiles(data.files);
    setNote(data.note);
    setBaseline(data);
  }

  useEffect(() => {
    if (doc && !dirty && !uploading) {
      setFiles(doc.files);
      setNote(doc.note);
      setBaseline(doc);
    }
  }, [doc, dirty, uploading]);

  const mutation = useMutation({
    mutationFn: async (action: 'save' | 'submit') => (await http.post<AcceptanceDocument>(api + 'tickets/' + ticketId, {
      action, revision: baseline!.revision, files, note,
    })).data,
    onSuccess: async (data, action) => {
      loadDocument(data);
      cache.setQueryData(key, data);
      await Promise.all(['ticket', 'delivery-fields', 'my-work', 'm-ticket', 'tickets', 'delivery-acceptance'].map(name => cache.invalidateQueries({ queryKey: [name] })));
      toast.success(action === 'save' ? '暂存成功' : '提交成功');
    },
    onError: error => {
      toast.error(getErrorMessage(error, '验收资料提交失败'));
      void query.refetch();
    },
  });
  useExecutionGuard(dirty, uploading || mutation.isPending, onGuardChange);
  if (query.isLoading) return <p role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden="true"/>正在读取验收任务…</p>;
  if (!doc) return <div role="alert">
    <p className="text-sm text-muted-foreground">{getErrorMessage(query.error, '验收任务尚未启动')}</p>
    <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? '正在读取…' : '重新读取验收任务'}</Button>
  </div>;
  const stale = !!baseline && baseline.revision !== doc.revision;
  const editable = doc.canEdit && !readOnly && !query.isError;
  const disabled = !editable || uploading || mutation.isPending || !baseline;
  return <section className="acceptance-editor space-y-5 rounded-xl border bg-background p-4">
    {query.isError && <div role="alert" className="space-y-2 rounded border p-3 text-sm">
      <p>{getErrorMessage(query.error, '验收任务读取失败')}，当前资料尚未重新核验。本次填写已保留，请重新读取后继续办理。</p>
      <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? '正在读取…' : '重新读取验收任务'}</Button>
    </div>}
    {stale && <div role="alert" className="space-y-2 rounded border p-3 text-sm">
      <p>工单已更新，本次填写已保留。请核对服务器资料后选择继续填写或重新载入。</p>
      <div className="space-y-1">
        <p>服务器备注</p><p className="whitespace-pre-wrap">{doc.note || '—'}</p>
        <p>服务器验收附件</p>
        {doc.files.length ? doc.files.map(file => <TicketAttachment key={file.filePath} url={file.url} name={file.name}/>) : <p>—</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={disabled} onClick={() => setBaseline(doc)}>保留本次填写，按新版本继续</Button>
        <Button variant="outline" disabled={uploading || mutation.isPending} onClick={() => setConfirmReload(true)}>重新载入服务器资料</Button>
      </div>
    </div>}
    {doc.started === false && <p className="rounded border p-3 text-sm text-muted-foreground">
      {editable ? '可随时上传、暂存验收附件并提交。' : '验收任务尚未启动，调试期间指定验收人可提前上传、暂存附件。'}
    </p>}
    <div className="acceptance-files space-y-3"><h4 className="acceptance-label">验收附件</h4>
      <div className="acceptance-file-grid">{files.map((file, index) => <div className="acceptance-file" key={file.filePath}>
        <span className="acceptance-file-icon"><FileText size={20} aria-hidden/></span>
        <div className="acceptance-file-content"><TicketAttachment url={file.url} name={file.name} removeDisabled={disabled} onRemove={editable && isImageAttachment(file.name, file.filePath) ? () => setFiles(old => old.filter((_, position) => position !== index)) : undefined}/></div>
        {editable && !isImageAttachment(file.name, file.filePath) && <Button type="button" variant="ghost" className="acceptance-remove" aria-label={'移除附件 ' + file.name} disabled={disabled} onClick={() => setFiles(old => old.filter((_, position) => position !== index))}>移除</Button>}
      </div>)}</div>
      {editable && <label className="acceptance-upload">
      <Upload size={20} aria-hidden/><span>{uploading ? '正在上传…' : '上传验收附件'}</span><span className="acceptance-upload-hint">支持多选，最多30份</span>
      <Input aria-label="上传验收附件" type="file" multiple disabled={disabled} onChange={async event => {
        const input = event.currentTarget;
        const selected = Array.from(input.files ?? []);
        if (!selected.length) return;
        if (files.length + selected.length > 30) {
          toast.error('最多上传30份附件');
          input.value = '';
          return;
        }
        setUploading(true);
        try {
          for (const file of selected) {
            const prepared = await watermarkImageFile(file);
            const path = 'delivery-acceptance/' + ticketId + '/' + crypto.randomUUID() + '-' + prepared.name.replace(/[^\p{L}\p{N}._-]/gu, '_');
            const result = await uploadEmployeeAwareFile(prepared, path);
            if (result.error !== null) throw result.error;
            if (!result.data?.download_url || !result.data.file_path) throw Error('附件上传未返回有效地址');
            const added = { name: prepared.name, url: deliveryStorageUrl(result.data.download_url, window.location.origin), filePath: result.data.file_path };
            setFiles(old => [...old, added]);
          }
        } catch (error) {
          toast.error(getErrorMessage(error, '附件上传失败') + '，已上传成功的附件已保留，请重试失败附件。');
        } finally {
          setUploading(false);
          input.value = '';
        }
      }}/></label>}
    </div>
    <label className="acceptance-note block space-y-3"><span className="acceptance-label">备注</span>
      {editable ? <Textarea aria-label="验收备注" placeholder="填写需要补充的验收说明（选填）" maxLength={4000} value={note} onChange={event => setNote(event.target.value)} disabled={disabled}/> : <p className="whitespace-pre-wrap">{note || '—'}</p>}
    </label>
    {!readOnly && <div className="acceptance-actions">
      <Button type="button" variant="outline" disabled={disabled || stale} onClick={() => mutation.mutate('save')}>{mutation.isPending && mutation.variables === 'save' ? '保存中…' : '暂存'}</Button>
      <Button type="button" disabled={disabled || stale || doc.canSubmit === false} onClick={() => mutation.mutate('submit')}>{mutation.isPending && mutation.variables === 'submit' ? '提交中…' : '提交'}</Button>
    </div>}
    {!!doc.submissionHistory?.length && <details className="rounded border p-3 text-sm">
      <summary className="min-h-11 cursor-pointer">历史提交（{doc.submissionHistory.length}次）</summary>
      <div className="space-y-4">{doc.submissionHistory.map((entry, index) => <div key={index} className="space-y-2 border-t pt-3">
        <p>{new Date(entry.submittedAt).toLocaleString('zh-CN')}</p>
        {entry.files.map(file => <div key={file.filePath} className="acceptance-file"><TicketAttachment url={file.url} name={file.name}/></div>)}
        {entry.note && <p className="whitespace-pre-wrap">{entry.note}</p>}
      </div>)}</div>
    </details>}
    <Dialog open={confirmReload} onOpenChange={setConfirmReload}>
      <DialogContent className="delivery-dialog">
        <DialogHeader><DialogTitle>重新载入服务器资料？</DialogTitle></DialogHeader>
        <p className="text-sm">本次未暂存的填写将被服务器资料替换。</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmReload(false)}>继续填写</Button>
          <Button onClick={() => { loadDocument(doc); setConfirmReload(false); }}>确认重新载入</Button>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
