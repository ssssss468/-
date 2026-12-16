import { useQuery } from '@tanstack/react-query';
import { CONSTRUCTION_BASE_REQUIREMENTS, type ConstructionDocument, type TicketDetail } from '@shared/delivery-source/api.interface';
import { deliveryRequirementVisibility } from '@shared/delivery-source/requirement-visibility';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { getDeliveryFields } from '@client/src/delivery/legacy/api/delivery-fields';
import { Card, CardContent, CardHeader, CardTitle } from '@client/src/delivery/legacy/components/ui/card';
import { TicketAttachment } from './TicketAttachment';
export function TicketMediaGallery({ticket}:{ticket:TicketDetail}){
 const construction=useQuery({queryKey:['construction-execution',ticket.id],queryFn:async()=>(await axiosForBackend<ConstructionDocument>({url:`/api/delivery-migrated/construction/tickets/${ticket.id}`,method:'GET'})).data,enabled:ticket.ticketType==='delivery'&&Boolean(ticket.needConstruction),retry:false});
 const fields=useQuery({queryKey:['delivery-fields',ticket.id],queryFn:()=>getDeliveryFields(ticket.id),enabled:ticket.ticketType==='delivery',retry:false});
 const visible=deliveryRequirementVisibility({needConstruction:fields.data?fields.data.needConstruction:ticket.needConstruction,debugMode:fields.data?fields.data.debugMode:ticket.dispatchMode,acceptanceRequirement:fields.data?.source.acceptanceRequirement});
 const groups=ticket.execRecords.filter(record=>record.photos?.length).map(record=>({id:record.id,title:(record.procedureName||record.actionName||record.recordNo||'执行记录'),files:(record.photos||[]).map((url,index)=>({url,name:'现场资料 '+String(index+1)}))}));
 if(ticket.faultPhotos?.length)groups.push({id:'fault',title:'故障影像',files:ticket.faultPhotos.map((url,index)=>({url,name:'故障影像 '+String(index+1)}))});
 if(visible.acceptance&&fields.data?.values.acceptanceFiles.length)groups.push({id:'acceptance',title:'验收附件',files:fields.data.values.acceptanceFiles});
 if(fields.data?.surveyAttachments.length)groups.push({id:'survey',title:'勘察清单',files:fields.data.surveyAttachments});
 if(visible.construction)for(const [category,files] of Object.entries(construction.data?.state.draft.files??{}))if(files.length)groups.push({id:'construction-'+category,title:construction.data?.requirements.find(rule=>rule.key===category)?.label??CONSTRUCTION_BASE_REQUIREMENTS.find(rule=>rule.key===category)?.label??construction.data?.state.submittedBudget?.find(item=>item.key===category)?.name??'施工附件',files});
 return <Card><CardHeader><CardTitle className="text-base">现场影像与附件</CardTitle></CardHeader><CardContent className="space-y-5">{fields.isError?<p className="text-sm text-destructive">工单附件读取失败，请刷新重试。</p>:null}{!groups.length?<p className="text-sm text-muted-foreground">暂无已保存的影像或附件</p>:groups.map(group=><section key={group.id}><h3 className="mb-3 text-sm font-medium">{group.title}</h3><div className="flex flex-wrap gap-4">{group.files.map((file,index)=><TicketAttachment key={index} url={file.url} name={file.name}/>)}</div></section>)}</CardContent></Card>;
}
