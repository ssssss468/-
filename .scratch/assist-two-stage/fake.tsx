import React from 'react';
import {debuggingState} from '@shared/delivery-source/debugging-execution';
export const resolveAppUrl=(value:string)=>value;
export const UniversalLink=({children}:any)=><span>{children}</span>;
export default function Placeholder(){return <p>隔离关联组件</p>;}
export const getDefaultBucketId=()=> 'isolated';
export const getDataloom=async()=>({});
export const locateForCheckin=async()=>{throw Error('隔离测试不调用真实定位');};
const ticket={id:'test',ticketNo:'SC-TEST',title:'协助调试隔离验收',currentNode:'debugging',status:'pending_debugging',projectId:'project',dispatchMode:'onsite',createdAt:'2026-12-16T01:00:00Z'};
const initial={revision:1,canAssist:true,debugStaffId:'primary',debugStaffName:'主调试人员',assistDebugStaffId:'',assistDebugStaffName:null,options:[{id:'primary',name:'主调试人员'},{id:'helper',name:'协助调试人员'}],state:'pending',assigneeName:null};
const load=()=>JSON.parse(localStorage.getItem('assist-two-stage')||JSON.stringify(initial));
const save=(value:any)=>localStorage.setItem('assist-two-stage',JSON.stringify(value));
(window as any).calls=[];
const work=()=>({id:'test',ticketNo:ticket.ticketNo,createdAt:ticket.createdAt,projectName:'隔离验收项目',serviceAddress:'测试地址',context:ticket,info:{debugStaffName:'主调试人员',parkingContact:'项目联系人',debugRequirement:'需调试',records:[]},tasks:[{id:'debugging',label:'调试任务',progress:'进行中'}]});
const invoke=async(method:string,url:string,body?:any)=>{
  const doc=load();
  if(method==='GET'){
    if(url.endsWith('/assist-debug'))return {data:doc,status:200};
    if(url.includes('/assist-dispatch/'))return {data:{...doc,state:location.search.includes('expired')?'expired':doc.state,work:work()},status:200};
    if(url.includes('/mobile-work/'))return {data:work(),status:200};
    if(url.includes('/debugging/tickets/'))return {data:{ticketId:'test',revision:doc.revision,currentNode:'debugging',canEdit:false,status:'pending_debugging',inspectionContext:{constructionInternal:false,checklistStatus:'not_applicable',files:[]},fields:{debugMode:'onsite',values:{subsystemIds:[]},subsystems:[],source:{acceptanceRequirement:'none'},surveyAttachments:[]},state:debuggingState.parse({})},status:200};
    if(url.endsWith('/tickets'))return {data:{items:[ticket],total:1},status:200};
    return {data:ticket,status:200};
  }
  (window as any).calls.push({url,body});
  if((window as any).fail){(window as any).fail=false;throw {response:{data:{error:{message:'工单已更新，请刷新后重试'}}}};}
  doc.revision++;
  if(url.endsWith('/assist-dispatch')){doc.state='pending';save(doc);return {data:{state:'sent'},status:200};}
  doc.state='completed';doc.assistDebugStaffName=doc.options.find((p:any)=>p.id===body.staffId)?.name;doc.assigneeName=doc.assistDebugStaffName;save(doc);return {data:doc,status:200};
};
export const axiosForBackend:any=Object.assign(({method,url,data}:any)=>invoke(method,url,data),{get:(url:string)=>invoke('GET',url),post:(url:string,data:any)=>invoke('POST',url,data)});
