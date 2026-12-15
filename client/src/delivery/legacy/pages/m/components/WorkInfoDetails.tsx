import { briefingFile } from '../../../../BriefingFile';
import type {MobileWorkInfo} from '@shared/delivery-source/mobile-work-info';
import type {ReactNode} from 'react';
import {formatDateTime} from '../utils';
/** 勘察工单已取消：详情不再展示勘察单号与勘察清单（2026-12-15 用户指令清理残留）。 */
/** 2026-12-15 用户要求：施工清单/施工交底资料/调试交底资料三字段在施工人员执行工单可见（服务商确认页回填后展示）。 */
export default function WorkInfoDetails({work}:{work:{ticketNo:string;projectName:string|null;serviceAddress:string|null;info?:MobileWorkInfo}}){
 const info=work.info;
 const checklist:ReactNode = info?.constructionChecklistUrl
   ? <a className="break-all text-primary underline" href={info.constructionChecklistUrl} target="_blank" rel="noreferrer">点击查看文档</a>
   : null;
 const rows:[string,ReactNode][]=[['工单号',work.ticketNo],['项目名称',work.projectName],['服务地址',work.serviceAddress],['车场联系人',info?.parkingContact],['预期施工开始时间',info?.plannedConstructionStart?formatDateTime(info.plannedConstructionStart):null],['预期施工结束时间',info?.plannedConstructionEnd?formatDateTime(info.plannedConstructionEnd):null],['施工服务商',info?.constructionStaffName],['施工清单',checklist],['施工交底资料',briefingFile(info?.constructionProjectList, info?.constructionProjectListUrl)],['调试交底资料',briefingFile(info?.debugProjectList, info?.debugProjectListUrl)],['调试要求',info?.debugRequirement]];
 return <section className="space-y-4 rounded-xl border bg-background p-4"><h2 className="font-semibold">工单详情</h2><dl className="space-y-4">{rows.map(([label,value])=><div key={label} className="grid grid-cols-[128px_minmax(0,1fr)] gap-3 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{value||'待来源系统回填'}</dd></div>)}</dl></section>;
}
