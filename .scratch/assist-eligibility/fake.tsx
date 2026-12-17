import {assistBlockedReason} from '@shared/delivery-source/assist-eligibility';
const status=new URLSearchParams(location.search).get('status')||'pending_project';
const row={ticketType:'delivery',status,dispatchMode:'onsite',currentNode:status==='pending_project'?null:status==='pending_acceptance'?'acceptance':'construction'};
(window as any).fixture={writes:0,row};
const read=()=>({revision:0,canAssist:!assistBlockedReason(row),assistBlockedReason:assistBlockedReason(row),options:[{id:'helper',name:'苏柳方'}]});
export const axiosForBackend={get:async()=>({data:read()}),post:async()=>{(window as any).fixture.writes++;return {data:read()}}};
