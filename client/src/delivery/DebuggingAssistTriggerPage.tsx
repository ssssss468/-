import {useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {useMutation, useQuery} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {Button} from '@client/src/components/ui/button';
import {Input} from '@client/src/components/ui/input';
import {getTicket, listTickets} from './legacy/api/ticket';
import {getErrorMessage} from './legacy/utils/api-error';
import {DELIVERY_NODE_LABELS, TICKET_STATUS_LABELS, type TicketItem} from '@shared/delivery-source/api.interface';
import {deliveryRequirementVisibility} from '@shared/delivery-source/requirement-visibility';

interface AssistInfo {
  revision:number;
  canAssist:boolean;
  debugStaffId:string;
  debugStaffName:string|null;
  assistDebugStaffId:string;
  assistDebugStaffName:string|null;
  options:{id:string;name:string}[];
}

function Assignment({ticket}:{ticket:TicketItem}) {
  const [requestId,setRequestId]=useState(()=>crypto.randomUUID()),[result,setResult]=useState('');
  const base='/api/delivery-migrated/debugging/tickets/'+ticket.id;
  const url=base+'/assist-debug';
  const info=useQuery({queryKey:['assist-trigger',ticket.id],queryFn:async()=>{
    const [response,detail]=await Promise.all([http.get<AssistInfo>(url),getTicket(ticket.id)]);
    if(!detail)throw new Error('工单不存在');
    return {...response.data,debugMode:detail.dispatchMode,canAssist:response.data.canAssist&&!!detail.projectId&&detail.dispatchMode!=='none'&&['construction','debugging'].includes(detail.currentNode||'')&&!['pending_dispatch','pending_project','completed','closed','cancelled'].includes(detail.status)};
  },retry:false});
  const submit=useMutation({
    mutationFn:async()=>(await http.post<{state:string}>(base+'/assist-dispatch',{revision:info.data!.revision,requestId})).data,
    onSuccess:async data=>{
      setResult(data.state==='sent'?'协助调试派单已发送到施工组飞书群，请从群卡填写协助调试服务商。':data.state==='failed'?'群派单发送失败，系统将重试，请稍后核对群内收卡。':'群派单已受理，请稍后核对施工组群内收卡。');
      await info.refetch();
    },
    onError:async()=>{await info.refetch();},
  });
  const doc=info.data;
  return <section className="space-y-4 rounded-xl border bg-background p-4">
    <h2 className="font-semibold">{ticket.ticketNo} · {ticket.title}</h2>
    <p className="text-sm text-muted-foreground">{DELIVERY_NODE_LABELS[ticket.currentNode!]} · {TICKET_STATUS_LABELS[ticket.status]}</p>
    <Link className="text-sm text-primary underline" to={'/delivery/tickets/'+ticket.id}>查看工单详情</Link>
    {info.isLoading&&<p role="status">正在读取协助调试信息…</p>}
    {info.error&&<p role="alert">{getErrorMessage(info.error,'无法读取协助调试信息')}</p>}
    {doc&&!info.error&&!deliveryRequirementVisibility({debugMode:doc.debugMode}).debugging&&<p role="status">本工单无需调试，无需办理协助调试派单。</p>}
    {doc&&!info.error&&deliveryRequirementVisibility({debugMode:doc.debugMode}).debugging&&<>
      <p>调试服务商　{doc.debugStaffName||'未指定'}</p>
      <p>当前协助人　{doc.assistDebugStaffName||'未指定'}</p>
      {!doc.canAssist&&<p role="status">当前工单无需调试或已离开可指派阶段。</p>}
      <form className="space-y-4" onSubmit={event=>{
        event.preventDefault();
        if(doc.canAssist&&!submit.isPending&&!submit.isSuccess&&!info.isFetching) {
          setResult('');
          submit.mutate();
        }
      }}>
        <p className="text-sm text-muted-foreground">此处模拟施工管理系统触发，只向施工组飞书群发送派单。群内填写协助调试服务商并回填工单后，再向所选人员发送个人执行工单通知。</p>
        <Button type="submit" disabled={!doc.canAssist||submit.isPending||info.isFetching||submit.isSuccess}>
          {submit.isPending?'正在提交…':'模拟施工管理系统触发'}
        </Button>
        {submit.isSuccess&&<Button type="button" variant="outline" onClick={()=>{setRequestId(crypto.randomUUID());setResult('');submit.reset();}}>再次发起派单</Button>}
      </form>
    </>}
    {submit.error&&<p role="alert">{getErrorMessage(submit.error,'提交失败，请重试')}</p>}
    {result&&<p role="status">{result}</p>}
  </section>;
}

export default function DebuggingAssistTriggerPage() {
  const [params]=useSearchParams();
  const [draft,setDraft]=useState(params.get('ticketNo')||'');
  const [search,setSearch]=useState({ticketNo:params.get('ticketNo')||'',page:1});
  const [selected,setSelected]=useState<TicketItem|null>(null);
  const tickets=useQuery({
    queryKey:['assist-trigger-tickets',search],
    queryFn:()=>listTickets({ticketType:'delivery',ticketNo:search.ticketNo||undefined,page:search.page,pageSize:10}),
    retry:false,
  });
  return <main className="mx-auto max-w-3xl space-y-5 p-4">
    <header className="space-y-2">
      <h1 className="text-xl font-semibold">协助调试派单触发</h1>
      <p className="text-sm text-muted-foreground">施工管理系统接入前，可在此模拟施工组点击触发按钮。先发群派单，填写后再通知协助人员。</p>
    </header>
    <form className="flex items-end gap-3" onSubmit={event=>{event.preventDefault();setSelected(null);if(search.ticketNo===draft.trim()&&search.page===1)void tickets.refetch();else setSearch({ticketNo:draft.trim(),page:1});}}>
      <label className="block flex-1 space-y-2 text-sm"><span>工单号</span><Input className="h-9" value={draft} placeholder="输入工单号查询" onChange={event=>setDraft(event.target.value)}/></label>
      <Button className="h-9" type="submit" disabled={tickets.isFetching}>查询</Button>
      <Button className="h-9" variant="outline" type="button" onClick={()=>{setDraft('');setSelected(null);setSearch({ticketNo:'',page:1});}}>重置</Button>
    </form>
    {tickets.isFetching&&<p role="status">正在查询工单…</p>}
    {tickets.error&&<p role="alert">{getErrorMessage(tickets.error,'工单查询失败')}</p>}
    {!tickets.error&&tickets.data&&<>
      {!tickets.data.items.length&&<p>未找到工单，请核对工单号。</p>}
      <ul className="divide-y rounded-xl border">
        {tickets.data.items.map(ticket=>{
          const eligible=!!ticket.projectId&&['construction','debugging'].includes(ticket.currentNode||'')&&!['pending_dispatch','pending_project','completed','closed','cancelled'].includes(ticket.status);
          return <li key={ticket.id} className="flex items-center justify-between gap-3 p-3">
            <div className="min-w-0 text-sm"><p className="break-words">{ticket.ticketNo} · {ticket.title}</p><p className="text-muted-foreground">{eligible?'选择后查看协助调试信息':'当前工单不可指派协助调试'}</p></div>
            <Button variant="outline" disabled={!eligible} onClick={()=>setSelected(ticket)}>选择</Button>
          </li>;
        })}
      </ul>
      <div className="flex items-center justify-between text-sm">
        <Button variant="outline" disabled={search.page===1||tickets.isFetching} onClick={()=>setSearch({...search,page:search.page-1})}>上一页</Button>
        <span>第 {search.page} 页 · 共 {tickets.data.total} 条</span>
        <Button variant="outline" disabled={search.page*10>=tickets.data.total||tickets.isFetching} onClick={()=>setSearch({...search,page:search.page+1})}>下一页</Button>
      </div>
    </>}
    {selected&&<Assignment key={selected.id} ticket={selected}/>}
  </main>;
}
