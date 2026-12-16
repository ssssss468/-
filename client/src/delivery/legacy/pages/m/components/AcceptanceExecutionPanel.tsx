import { deliveryStorageUrl } from '@shared/delivery-source/storage-url';
import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getDataloom } from '@lark-apaas/client-toolkit/dataloom';
import { getDefaultBucketId } from '@lark-apaas/client-toolkit/tools/storage';
import type { AcceptanceDocument } from '@shared/delivery-source/acceptance-execution';
import { ACCEPTANCE_REQUIREMENT_LABELS } from '@shared/delivery-source/delivery-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import { getErrorMessage } from '../../../utils/api-error';
import { NodeCompletionStatus } from '../../ticket-detail/NodeCompletionStatus';

export default function AcceptanceExecutionPanel({ticketId,managerView=false,readOnly=false}:{ticketId:string;managerView?:boolean;readOnly?:boolean}){
  const cache=useQueryClient(),key=['delivery-acceptance',ticketId,managerView];
  const api='/api/delivery-migrated/acceptance/';
  const query=useQuery({queryKey:key,queryFn:async()=>(await http.get<AcceptanceDocument>(api+(managerView?'manager/':'')+'tickets/'+ticketId)).data,retry:false,refetchOnWindowFocus:'always',refetchOnMount:'always',refetchInterval:query=>query.state.data?.started===false?10000:false});
  const [files,setFiles]=useState<AcceptanceDocument['files']>([]),[note,setNote]=useState(''),[uploading,setUploading]=useState(false);
  const doc=query.data;
  useEffect(()=>{if(doc){setFiles(doc.files);setNote(doc.note);}},[doc?.revision]);
  const mutation=useMutation({mutationFn:async(action:'save'|'submit')=>(await http.post<AcceptanceDocument>(api+'tickets/'+ticketId,{action,revision:doc!.revision,files,note})).data,
    onSuccess:async(data)=>{cache.setQueryData(key,data);await Promise.all(['ticket','delivery-fields','my-work','m-ticket','tickets','delivery-acceptance'].map(k=>cache.invalidateQueries({queryKey:[k]})));toast.success(data.state==='complete'?'提交成功':'暂存成功');},
    onError:error=>toast.error(getErrorMessage(error,'验收资料提交失败'))});
  if(query.isLoading)return <p>正在读取验收任务…</p>;
  if(!doc)return <p className="text-sm text-muted-foreground">{getErrorMessage(query.error,'验收任务尚未启动')}</p>;
  const editable=doc.canEdit&&!readOnly,disabled=!editable||uploading||mutation.isPending;
  return <section className="space-y-4 rounded-xl border bg-background p-4">
    <div aria-label="验收任务节点" className="rounded-lg border p-3"><p className="text-sm font-medium">验收资料提交</p><NodeCompletionStatus complete={doc.state==='complete'} /><p className="mt-1 text-xs text-muted-foreground">提交成功后标记完成，上传附件或暂存不会完成节点。</p></div>
    {doc.started===false&&<p className="rounded border p-3 text-sm text-muted-foreground">{editable?'调试期间可提前上传、暂存验收附件；进入验收阶段后才能正式提交。':'验收任务尚未启动，调试期间指定验收人可提前上传、暂存附件。'}</p>}
    <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt>工单号</dt><dd>{doc.ticketNo}</dd></div><div><dt>项目名称</dt><dd>{doc.projectName||'—'}</dd></div><div><dt>验收要求</dt><dd>{ACCEPTANCE_REQUIREMENT_LABELS[doc.requirement]}</dd></div><div><dt>验收办理人</dt><dd>{doc.assigneeName}</dd></div><div><dt>节点状态</dt><dd>{doc.state==='complete'?'已完成':'待验收'}</dd></div>{doc.submittedAt&&<div><dt>提交时间</dt><dd>{new Date(doc.submittedAt).toLocaleString()}</dd></div>}</dl>
    <div className="space-y-2"><h4 className="text-sm font-medium">验收附件 *</h4>
      {files.map((f,i)=><div className="flex items-center justify-between gap-3" key={f.filePath}><TicketAttachment url={f.url} name={f.name}/>{editable&&<Button type="button" variant="ghost" disabled={disabled} onClick={()=>setFiles(old=>old.filter((_,n)=>n!==i))}>移除</Button>}</div>)}
      {!files.length&&<p className="text-sm text-muted-foreground">尚未上传验收附件</p>}
      {editable&&<Input aria-label="上传验收附件" type="file" multiple disabled={disabled} onChange={async event=>{
        const input=event.currentTarget,selected=Array.from(input.files??[]);if(!selected.length)return;
        if(files.length+selected.length>30){toast.error('最多上传30份附件');input.value='';return;}
        setUploading(true);try{const store=await getDataloom(),added:AcceptanceDocument['files']=[];
          for(const file of selected){const path='delivery-acceptance/'+ticketId+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^\p{L}\p{N}._-]/gu,'_');
            const result=await store.storage.from(getDefaultBucketId()).uploadFile(file,{filePath:path});
            if(result.error!==null)throw result.error;if(!result.data?.download_url||!result.data.file_path)throw Error('附件上传未返回有效地址');
            added.push({name:file.name,url:deliveryStorageUrl(result.data.download_url,window.location.origin),filePath:result.data.file_path});}
          setFiles(old=>[...old,...added]);
        }catch(error){toast.error(getErrorMessage(error,'附件上传失败'));}finally{setUploading(false);input.value='';}
      }}/>}</div>
    <label className="block space-y-2 text-sm"><span>备注</span>{editable?<Textarea aria-label="验收备注" maxLength={4000} value={note} onChange={event=>setNote(event.target.value)} disabled={disabled}/>:<p className="whitespace-pre-wrap">{note||'—'}</p>}</label>
    {!readOnly&&<div className="flex gap-3"><Button type="button" variant="outline" disabled={disabled} onClick={()=>mutation.mutate('save')}>暂存</Button><Button type="button" disabled={disabled||doc.canSubmit===false||!files.length} onClick={()=>mutation.mutate('submit')}>提交</Button></div>}
  </section>;
}
