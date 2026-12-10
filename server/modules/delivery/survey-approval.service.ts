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
      stage='勘察工单审批表';const found=new Map<string,SurveyApprovalReference>();let ambiguous=false;
      for(const name of [...new Set(named.map(r=>text(r.fields['商机名称']).trim()))]){
        const sameName=named.filter(r=>text(r.fields['商机名称']).trim()===name);
        const approvals=await this.all('surveyApprovals',['申请编号','申请状态','审批流程','商机名称','商机编号'],{conjunction:'and',conditions:[{field_name:'商机名称',operator:'is',value:[name]}]});
        let globallyUnique=true;
        if(approvals.some(r=>!text(r.fields['商机编号']).trim())){
          const global=await this.all('crmOpportunities',['商机名称','商机编号'],{conjunction:'and',conditions:[{field_name:'商机名称',operator:'is',value:[name]}]});
          globallyUnique=global.filter(r=>text(r.fields['商机名称']).trim()===name).length===1;
        }
        for(const row of approvals){
          if(text(row.fields['商机名称']).trim()!==name||!row.record_id)continue;
          const code=text(row.fields['商机编号']).trim();
          if(!code&&!globallyUnique){ambiguous=true;continue;}
          const candidates=code?sameName.filter(o=>text(o.fields['商机编号']).trim()===code):sameName;
          if(candidates.length!==1){if(candidates.length>1)ambiguous=true;continue;}
          const opportunity=candidates[0],link=approvalLink(row.fields['申请编号']);
          found.set(row.record_id,{recordId:row.record_id,applicationNo:link.label,url:link.url,flowName:text(row.fields['审批流程']),status:text(row.fields['申请状态']),opportunityId:opportunity.record_id!,opportunityName:name,opportunityNo:text(opportunity.fields['商机编号'])});
        }
      }
      if(ambiguous)return this.remember(no,result('ambiguous','存在同名商机且审批记录未能用商机编号唯一对应，请先核对来源'));
      const approvals=[...found.values()].sort((a,b)=>a.applicationNo.localeCompare(b.applicationNo,'zh-CN'));
      return this.remember(no,approvals.length?result('matched','',approvals):result('not_found','该合同对应商机暂无勘察工单审批流'));
    }catch(error){
      const message=error instanceof Error?error.message:'源数据读取失败';
      return result('unavailable',stage+'暂不可读取'+(message.includes('1254302')?'：资料读取应用缺少CRM高级权限，请管理员开放所需表的只读访问':'：'+message));
    }
  }
  private remember(no:string,value:SurveyApprovalResult){
    if(this.cache.size>=200)this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(no,{expires:Date.now()+30000,value});return value;
  }
}
