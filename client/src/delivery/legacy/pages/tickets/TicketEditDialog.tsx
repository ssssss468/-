import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@client/src/delivery/legacy/components/ui/dialog';
import {Button} from '@client/src/delivery/legacy/components/ui/button';
import {useTicketDetail} from '../ticket-detail/useTicketDetail';
import DeliveryFieldsPanel from '../ticket-detail/DeliveryFieldsPanel';
import TicketInfoEditor from '../ticket-detail/TicketInfoEditor';
import {getErrorMessage} from '@client/src/delivery/legacy/utils/api-error';
export default function TicketEditDialog({ticketId,onClose}:{ticketId:string;onClose:()=>void}){
 const query=useTicketDetail(ticketId);
 if(query.data&&query.data.ticketType!=='delivery')return <TicketInfoEditor ticket={query.data} initiallyOpen hideTrigger onClose={onClose}/>;
 return <Dialog open onOpenChange={open=>{if(!open)onClose()}}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl"><DialogHeader><DialogTitle>工单信息</DialogTitle></DialogHeader>{query.isLoading?<p>正在读取工单信息…</p>:query.isError?<><p className="text-destructive">{getErrorMessage(query.error,'工单读取失败')}</p><Button variant="outline" onClick={()=>void query.refetch()}>重试</Button></>:query.data?<DeliveryFieldsPanel ticket={query.data} initiallyEditing onSaved={onClose} onCancel={onClose}/>:<p>工单不存在</p>}</DialogContent></Dialog>;
}
