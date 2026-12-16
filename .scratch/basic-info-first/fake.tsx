import React from 'react';
import {deliveryFieldValuesSchema, contractDeliverySourceSchema} from '@shared/delivery-source/delivery-fields';
const initial={ticketId:'fixture',revision:1,contractId:'contract',contractNo:'CONTRACT-001',projectId:'project',projectName:'字段同步隔离项目',projectAddress:null,projectManagerName:'负责人',erpOrderNo:null,needConstruction:true,debugMode:'onsite',surveyTicketNo:null,materialRows:[{serviceMaterialCode:'EQ-001',materialList:'设备清单2台'}],surveyAttachments:[],source:contractDeliverySourceSchema.parse({serviceLevel:'SLA-C',salesName:'销售甲',acceptanceRequirement:'none'}),values:deliveryFieldValuesSchema.parse({serviceLevel:'SLA-B',province:'广东省',city:'佛山市',district:'禅城区',serviceAddress:'隔离完整服务地址',longitude:113.1,latitude:23.05,operatorInfo:'运营单位',parkingContact:'联系人甲',parkingContactPhone:'13800000000',plannedConstructionStart:'2026-12-16T09:00',plannedConstructionEnd:'2026-12-16T18:00',constructionChecklistUrl:'https://example.com/checklist',constructionProjectList:'施工交底.pdf',constructionProjectListUrl:'https://example.com/construction.pdf',debugProjectList:'调试交底.pdf',debugProjectListUrl:'https://example.com/debug.pdf'}),providerStaffNames:{constructionStaffName:'施工甲',debugStaffName:'调试乙',assistDebugStaffName:'协助丙'},constructionTransferState:{canTransfer:true,reason:''},subsystems:[],missingFields:[]};
const load=()=>JSON.parse(localStorage.detailsFixture||JSON.stringify(initial));
(window as any).fixture={load,save:(d:any)=>{localStorage.detailsFixture=JSON.stringify(d)},fail:false,reads:[],writes:0};
export const resolveAppUrl=(s:string)=>s;
export const UniversalLink=({to,children,...rest}:any)=><a href={to} {...rest}>{children}</a>;
export const UserDisplay=()=> <span>销售甲</span>;
export const getUserInfo=async()=>({});
export const getDefaultBucketId=()=> 'fixture';
const get=async(url:string)=>{
 const f=(window as any).fixture,d=load();f.reads.push(url);
 if(url.endsWith('/details')){
  if(f.fail){f.fail=false;throw {response:{data:{message:'隔离读取失败，请重试'}}};}
  return {data:{document:d,ticketNo:'SC-FIELD-FIXTURE',title:'字段同步隔离工单',createdAt:'2026-12-16T08:00:00',contractName:'合同名称',salesName:'销售甲',people:[]}};
 }
 if(url.endsWith('/providers'))return {data:{items:[]}};
 if(url.endsWith('/transfer'))return {data:{canTransfer:false}};
 if(url.endsWith('/assist-debug'))return {data:{canAssist:false,options:[]}};
 if(url.endsWith('/fields'))return {data:d};
 if(url.includes('/provider-assignment/'))return {data:{selectedStaff:[],ticketNo:'SC-FIELD-FIXTURE',projectName:d.projectName,revision:1,needsDebug:true,constructionStaffId:'',debugStaffId:'',constructionChecklistUrl:'',constructionProjectList:'',debugProjectList:'',canComplete:false,job:{state:'pending',card:'sent',name:'确认群'}}};
 return {data:[]};
};
export const axiosForBackend:any=Object.assign(async(options:any)=>get(options.url),{get,post:async()=>{(window as any).fixture.writes++;throw Error('No writes allowed')},put:async()=>{(window as any).fixture.writes++;throw Error('No writes allowed')}});

export const logger={info(){},warn(){},error(){},debug(){}};
