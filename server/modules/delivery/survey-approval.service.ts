import { Injectable, Inject, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq } from 'drizzle-orm';
import { DeliveryBaseReader } from './base-reader.service';
import { contract } from './legacy/database/schema';
import { text, ids, type BaseRow } from '../service-center/base-value';
import type { BaseFilter } from '../service-center/base.repository';
import type { SurveyApprovalResult, SurveyApprovalReference } from '@shared/delivery-source/survey-approvals';

/** The approval-synced Base text field contains Markdown, not an instance ID to invent a URL from. */
export function approvalLink(value: unknown): {label:string;url:string|null} {
  if(Array.isArray(value)) {
    for(const item of value){const parsed=approvalLink(item);if(parsed.url)return parsed;}
    return {label:text(value),url:null};
  }
  if(value&&typeof value==='object'){
    const obj=value as Record<string,unknown>;
    const parsed=approvalLink(obj.link??obj.url??obj.text??obj.value??'');
    return {label:text(obj.text??obj.name)||parsed.label,url:parsed.url};
  }
  const raw=text(value).trim(),markdown=raw.match(/^\[([^\]]*)\]\((https:\/\/.+)\)$/);
  const candidate=markdown?.[2]??raw;
  try{
    const url=new URL(candidate);
    if(url.protocol!=='https:'||url.username||url.password||url.port||
      !(url.hostname==='feishu.cn'||url.hostname.endsWith('.feishu.cn')))return {label:markdown?.[1]??raw,url:null};
    return {label:markdown?.[1]||'查看完整审批流',url:url.href};
  }catch{return {label:markdown?.[1]??raw,url:null};}
}

@Injectable()
export class DeliverySurveyApprovalService {
  private cache=new Map<string,{expires:number;value:SurveyApprovalResult}>();
  constructor(@Inject(DRIZZLE_DATABASE)private readonly db:PostgresJsDatabase,private readonly base:DeliveryBaseReader){}
  async forContract(id:string):Promise<SurveyApprovalResult>{
    const [row]=await this.db.select({docNo:contract.docNo}).from(contract).where(eq(contract.id,id)).limit(1);
    if(!row)throw new NotFoundException('销售合同不存在');
    return this.lookup(row.docNo);
  }
  async safeForContract(id:string):Promise<SurveyApprovalResult>{
    try{return await this.forContract(id);}catch{
      return {contractNo:'',state:'unavailable',message:'源数据暂不可读取',approvals:[]};
    }
  }
  private async all(key:'crmOrders'|'crmOpportunities'|'surveyApprovals',fields:string[],filter:BaseFilter):Promise<BaseRow[]>{
    const rows:BaseRow[]=[],seen=new Set<string>();let cursor:string|undefined;
    for(let page=0;page<25;page++){
      const data=await this.base.search(key,fields,filter,cursor,200);
      rows.push(...(data.items??[]));if(!data.has_more)return rows;
      if(!data.page_token||seen.has(data.page_token))throw new ServiceUnavailableException('源数据分页异常，未返回不完整的审批匹配结果');
      seen.add(data.page_token);cursor=data.page_token;
    }
    throw new ServiceUnavailableException('源数据匹配范围过大，请核对合同和商机信息');
  }
  async lookup(contractNo:string):Promise<SurveyApprovalResult>{
    const no=contractNo.trim(),cached=this.cache.get(no);
    if(cached&&cached.expires>Date.now())return cached.value;
    let stage='CRM销售订单';
    const result=(state:SurveyApprovalResult['state'],message:string,approvals:SurveyApprovalReference[]=[]):SurveyApprovalResult=>({contractNo:no,state,message,approvals});
    try{
      const orders=await this.all('crmOrders',['ERP单据号','订单编号','商机'],{conjunction:'and',conditions:[{field_name:'ERP单据号',operator:'is',value:[no]}]});
      const exact=orders.filter(r=>text(r.fields['ERP单据号']).trim()===no);
      if(!exact.length)return this.remember(no,result('order_not_found','CRM中未找到ERP单据号与销售合同一致的订单'));
      const opportunityIds=[...new Set(exact.flatMap(r=>ids(r.fields['商机'])))].filter(id=>/^rec[a-zA-Z0-9]+$/.test(id));
      if(!opportunityIds.length)return this.remember(no,result('opportunity_missing','CRM订单尚未关联商机'));
      stage='CRM商机';const opportunities:BaseRow[]=[];
      for(let i=0;i<opportunityIds.length;i+=100)opportunities.push(...await this.base.batchGet('crmOpportunities',opportunityIds.slice(i,i+100)));
      const named=opportunities.filter(r=>text(r.fields['商机名称']).trim());
      if(named.length!==opportunityIds.length)return this.remember(no,result('opportunity_missing','CRM关联商机缺失或商机名称为空，请核对来源'));
      stage='勘察工单审批表';const found=new Map<string,SurveyApprovalReference>();
      const opportunitiesByCode=new Map<string,BaseRow>();
      for(const opportunity of named){
        const code=text(opportunity.fields['商机编号']).trim();
        // The approval table stores CRM record IDs in recent records and business numbers in older records.
        for(const key of [code,opportunity.record_id].filter((value):value is string=>!!value)){
          const existing=opportunitiesByCode.get(key);
          if(existing&&existing.record_id!==opportunity.record_id)
            return this.remember(no,result('ambiguous','关联商机编号重复，请核对来源'));
          opportunitiesByCode.set(key,opportunity);
        }
      }
      for(const [code,opportunity] of opportunitiesByCode){
        const approvals=await this.all('surveyApprovals',['申请编号','申请状态','审批流程','商机名称','商机编号'],{conjunction:'and',conditions:[{field_name:'商机编号',operator:'is',value:[code]}]});
        for(const row of approvals){
          if(!row.record_id)continue;
          if(text(row.fields['商机编号']).trim()!==code)continue;
          const link=approvalLink(row.fields['申请编号']);
          found.set(row.record_id,{recordId:row.record_id,applicationNo:link.label,url:link.url,flowName:text(row.fields['审批流程']),status:text(row.fields['申请状态']),opportunityId:opportunity.record_id!,opportunityName:text(opportunity.fields['商机名称']),opportunityNo:code});
        }
      }
      const approvals=[...found.values()].sort((a,b)=>a.applicationNo.localeCompare(b.applicationNo,'zh-CN'));
      return this.remember(no,approvals.length?result('matched','',approvals):result('not_found','该合同对应商机暂无勘察工单审批流'));
    }catch(error){
      const message=error instanceof Error?error.message:'源数据读取失败';
      return this.remember(no,result('unavailable',stage+'暂不可读取'+(message.includes('1254302')?'：资料读取应用缺少CRM高级权限，请管理员开放所需表的只读访问':'：'+message)),300000);
    }
  }
  private remember(no:string,value:SurveyApprovalResult,ttl=30000){
    if(this.cache.size>=200)this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(no,{expires:Date.now()+ttl,value});return value;
  }
}
