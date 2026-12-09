import {BadRequestException} from '@nestjs/common';
import {eq,ilike,sql,type SQL} from 'drizzle-orm';
import {ticket,contract,serviceProject,staff} from '../../database/schema';
import type {TicketListParams} from '@shared/delivery-source/api.interface';
const pattern=(v:string)=>'%'+v.trim().replace(/[\\%_]/g,'\\$&')+'%';
export function ticketColumnConditions(q:TicketListParams):SQL[]{
 const result:SQL[]=[];
 const project=sql`CASE WHEN ${ticket.status}='pending_project' THEN NULL ELSE COALESCE(${ticket.projectId},(SELECT ${contract.projectId} FROM ${contract} WHERE ${contract.id}=${ticket.contractId})) END`;
 if(q.ticketNo?.trim())result.push(ilike(ticket.ticketNo,pattern(q.ticketNo)));
 if(q.projectName?.trim())result.push(sql`EXISTS(SELECT 1 FROM ${serviceProject} WHERE ${serviceProject.id}=${project} AND ${serviceProject.name} ILIKE ${pattern(q.projectName)})`);
 if(q.projectManagerName?.trim())result.push(sql`EXISTS(SELECT 1 FROM ${staff} WHERE ${staff.id}::text=COALESCE(NULLIF(${ticket.deliveryFields}->>'projectManagerStaffId',''),(SELECT ${serviceProject.gridStaffId}::text FROM ${serviceProject} WHERE ${serviceProject.id}=${project})) AND ${staff.name} ILIKE ${pattern(q.projectManagerName)})`);
 if(q.salesUserId?.trim())result.push(sql`(COALESCE(NULLIF(${ticket.deliveryFields}->'manualSource','null'::jsonb),(SELECT ${contract.deliverySource} FROM ${contract} WHERE ${contract.id}=${ticket.contractId})))->>'salesUserId'=${q.salesUserId.trim()}`);
 if(q.salesName?.trim())result.push(sql`EXISTS(SELECT 1 FROM ${staff} WHERE ${staff.platformUserId}=(COALESCE(NULLIF(${ticket.deliveryFields}->'manualSource','null'::jsonb),(SELECT ${contract.deliverySource} FROM ${contract} WHERE ${contract.id}=${ticket.contractId})))->>'salesUserId' AND ${staff.name} ILIKE ${pattern(q.salesName)})`);
 if(q.contractNo?.trim())result.push(sql`EXISTS(SELECT 1 FROM ${contract} WHERE ${contract.id}=${ticket.contractId} AND ${contract.docNo} ILIKE ${pattern(q.contractNo)})`);
 if(q.currentNode)result.push(eq(ticket.currentNode,q.currentNode));
 if(q.createdFrom&&q.createdTo&&new Date(q.createdFrom)>=new Date(q.createdTo))throw new BadRequestException('创建时间结束日期不得早于开始日期');
 if(q.createdFrom)result.push(sql`${ticket.createdAt} >= ${q.createdFrom}::timestamptz`);
 if(q.createdTo)result.push(sql`${ticket.createdAt} < ${q.createdTo}::timestamptz`);
 return result;
}
