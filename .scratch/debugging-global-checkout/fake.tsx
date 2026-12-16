import React from 'react'
import {debuggingState} from '@shared/delivery-source/debugging-execution'
export const resolveAppUrl=(value:string)=>value
export const UniversalLink=({children}:any)=><span>{children}</span>
export const getDefaultBucketId=()=> 'demo'
export const locateForCheckin=async()=>({longitude:113.1,latitude:23.1,address:'演示地址 030 号'})
const file={filePath:'debugging/demo/fixture',name:'演示照片',url:'https://example.com/photo.jpg'}
const subsystem={id:'base:one',name:'车场系统',systemSoftware:'演示软件',parkcode:'P001',sourceParkcode:null,productType:'停车收费',missingFields:[]}
const initial={ticketId:'demo',revision:1,status:'pending_construction',currentNode:'construction',canEdit:false,fields:{debugMode:'onsite',values:{subsystemIds:[]},subsystems:[],source:{acceptanceRequirement:'none'},surveyAttachments:[]},inspectionContext:{constructionInternal:false,checklistStatus:'not_applicable',files:[]},state:debuggingState.parse({})}
const load=()=>JSON.parse(localStorage.debugJourney||JSON.stringify(initial))
const save=(doc:any)=>{localStorage.debugJourney=JSON.stringify(doc);window.dispatchEvent(new Event('debug-journey-change'))}
;(window as any).demo={load,save,activate(){const d=load();d.currentNode='debugging';d.status='pending_subsystem';d.canEdit=true;save(d)},feedback(){const d=load();d.state.customerAt=new Date().toISOString();d.state.done.push('acceptance');save(d)},reset(){localStorage.removeItem('debugJourney');location.reload()}}
export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file:File)=>({error:null,data:{download_url:'https://example.com/'+file.name,file_path:'debugging/demo/'+file.name}})})}})
const answer=(data:any)=>({data})
const invoke=async(url:string,method:string,body:any)=>{
 const d=load()
 if(method==='POST'&&(window as any).failAction===body.action){(window as any).failAction=null;throw Error('测试：本次操作失败，请重试')}
 if(url.includes('subsystem-association')){
  if(method==='PUT'){
   if(body.revision!==d.revision)throw Error('工单资料已更新，请刷新')
   d.fields.values.subsystemIds=body.subsystemIds
   d.fields.subsystems=[subsystem]
   d.status='pending_debugging'
   d.revision++
   save(d)
  }
  return answer({ticketId:'demo',revision:d.revision,canEdit:d.currentNode==='debugging',lockedReason:d.currentNode==='debugging'?'':'待施工完成后办理',selected:d.fields.subsystems,items:[subsystem],hasMore:false})
 }
 if(method!=='POST')return answer(d)
 if(d.currentNode!=='debugging'||!d.canEdit)throw Error('当前节点不可办理调试')
 if(body.revision!==d.revision)throw Error('工单资料已更新，请刷新')
 const s=d.state,at=new Date().toISOString(),active=s.visits.at(-1)
 if(body.action==='appointment')s.appointmentAt=body.appointmentAt
 else if(body.action==='depart'){if(s.departedAt||active&&!active.outAt)throw Error('已出发或签到');s.departedAt=at}
 else if(body.action==='sign'){
  if(!s.appointmentAt||!s.departedAt||!d.fields.values.subsystemIds.length)throw Error('请先预约、关联子系统并出发')
  s.visits.push({at,departedAt:s.departedAt,address:'演示地址 030 号',longitude:body.longitude,latitude:body.latitude,staffId:'worker',userId:'worker',signFile:body.file,outAt:null,outFile:null,arrivalHistory:[]})
 }else if(body.action==='correctArrival'){
  s.visits[body.visitIndex].arrivalHistory.push({recordedAt:body.recordedAt,previous:s.visits[body.visitIndex].arrivalHistory.at(-1)?.arrivalAt||body.recordedAt,arrivalAt:body.arrivalAt,operatorId:'worker',visitIndex:body.visitIndex,changedAt:at})
 }else if(body.action==='return'){
  if(!s.receiptAt)throw Error('请先提交回单')
  s.returnPunch={at,longitude:body.longitude,latitude:body.latitude,staffId:'worker',userId:'worker'}
 }else if(body.action==='receipt'){
  if(s.done.filter((v:string)=>v!=='acceptance').length!==3||!active||active.outAt)throw Error('请完成前三项任务并签到')
  s.receiptAt=at;s.customerToken='isolated-demo';d.status='pending_customer_acceptance'
 }else if(['save','task','temporary'].includes(body.action)){
  if(!active||active.outAt)throw Error('请先调试签到')
  s.draft=body.draft
  if(body.action==='task')s.done=[...new Set([...s.done,body.task])]
  if(body.action==='temporary'){active.outAt=at;active.outFile=body.file;s.departedAt=null}
 }
 d.revision++;save(d);(window as any).commands=[...((window as any).commands||[]),body.action]
 return answer(d)
}
export const axiosForBackend:any={get:(url:string)=>invoke(url,'GET',null),post:(url:string,body:any)=>invoke(url,'POST',body),put:(url:string,body:any)=>invoke(url,'PUT',body)}

