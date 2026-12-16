import {useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {useMutation, useQuery} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {Button} from '@client/src/components/ui/button';
import {Input} from '@client/src/components/ui/input';
import {getTicket, listTickets} from './legacy/api/ticket';
import {getErrorMessage} from './legacy/utils/api-error';
import {DELIVERY_NODE_LABELS, TICKET_STATUS_LABELS, type TicketItem} from '@shared/delivery-source/api.interface';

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
  const [staffId,setStaffId]=useState(''),[result,setResult]=useState('');
  const url='/api/delivery-migrated/debugging/tickets/'+ticket.id+'/assist-debug';
  const info=useQuery({queryKey:['assist-trigger',ticket.id],queryFn:async()=>{
    const [response,detail]=await Promise.all([http.get<AssistInfo>(url),getTicket(ticket.id)]);
    if(!detail)throw new Error('工单不存在');
    return {...response.data,canAssist:response.data.canAssist&&!!detail.projectId&&detail.dispatchMode!=='none'&&['construction','debugging'].includes(detail.currentNode||'')&&!['pending_dispatch','pending_project','completed','closed','cancelled'].includes(detail.status)};
  },retry:false});
  const submit=useMutation({
    mutationFn:async()=>(await http.post<AssistInfo>(url,{revision:info.data!.revision,staffId})).data,
    onSuccess:async data=>{
      const name=data.assistDebugStaffName||'所选协助人';
      setResult('已指定'+name+'，协助通知已提交处理。请在飞书确认实际收卡。');
      setStaffId('');
      await info.refetch();
    },
    onError:async()=>{await info.refetch();},
  });
  const doc=info.data;
  const unchanged=!!doc&&staffId===doc.assistDebugStaffId;
  const primary=!!doc&&staffId===doc.debugStaffId;
  return <section className="space-y-4 rounded-xl border bg-background p-4">
    <h2 className="font-semibold">{ticket.ticketNo} · {ticket.title}</h2>
    <p className="text-sm text-muted-foreground">{DELIVERY_NODE_LABELS[ticket.currentNode!]} · {TICKET_STATUS_LABELS[ticket.status]}</p>
    <Link className="text-sm text-primary underline" to={'/delivery/tickets/'+ticket.id}>查看工单详情</Link>
    {info.isLoading&&<p role="status">正在读取协助调试信息…</p>}
    {info.error&&<p role="alert">{getErrorMessage(info.error,'无法读取协助调试信息')}</p>}
    {doc&&!info.error&&<>
      <p>调试服务商　{doc.debugStaffName||'未指定'}</p>
      <p>当前协助人　{doc.assistDebugStaffName||'未指定'}</p>
      {!doc.canAssist&&<p role="status">当前工单无需调试或已离开可指派阶段。</p>}
      <form className="space-y-4" onSubmit={event=>{
        event.preventDefault();
        if(staffId&&!unchanged&&!primary&&doc.canAssist&&!submit.isPending&&!info.isFetching) {
          setResult('');
          submit.mutate();
        }
      }}>
        <label className="block space-y-2 text-sm">
          <span>协助调试服务商</span>
          <select aria-label="协助调试服务商" className="h-9 w-full rounded-md border bg-background px-3"
            value={staffId} disabled={submit.isPending||!doc.canAssist}
            onChange={event=>{setStaffId(event.target.value);setResult('');submit.reset();}}>
            <option value="">请选择</option>
            {doc.options.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        {unchanged&&<p role="status">该人员已是当前协助人，重复选择不会发送新通知。</p>}
        {primary&&!unchanged&&<p role="status">该人员是原调试服务商，请选择其他协助人。</p>}
        <p className="text-sm text-muted-foreground">点击后将回填协助人并向其飞书个人发送执行工单卡片。原调试服务商保持不变。</p>
        <Button type="submit" disabled={!staffId||unchanged||primary||!doc.canAssist||submit.isPending||info.isFetching}>
          {submit.isPending?'正在提交…':'发送协助调试通知'}
        </Button>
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
      <h1 className="text-xl font-semibold">协助调试通知</h1>
      <p className="text-sm text-muted-foreground">施工管理系统接入前，可在此手动发起协助调试。请选择施工或调试阶段的工单。</p>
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
