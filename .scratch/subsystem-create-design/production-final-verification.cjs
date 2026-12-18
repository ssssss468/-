const fs=require('node:fs');
const assert=require('node:assert/strict');
const {createAdapter,SOURCE,readSession}=require('../../scripts/subsystem-history/adapter.cjs');
const {collectSnapshot,buildPlan,protectedFingerprint,digest,NUMBER_FIELD,SYSTEM_FIELD,text}=require('../../scripts/subsystem-history/core.cjs');
const directory='.scratch/subsystem-create-history/private/production-preview';
async function main(){
 const before=JSON.parse(fs.readFileSync(directory+'/snapshot.json','utf8'));
 const plan=JSON.parse(fs.readFileSync(directory+'/plan.json','utf8'));
 const journal=JSON.parse(fs.readFileSync(directory+'/journal.json','utf8'));
 assert.equal(journal.summary.written,plan.summary.ready);
 assert.ok(!Object.keys(journal.summary).some(key=>/failed|conflict|uncertain|pending|retryable/.test(key)));
 const adapter=createAdapter({envFile:'D:/workbuddy数据/艾服务开发/aiservice-src/.env.local'});
 const after=await collectSnapshot(adapter,SOURCE);const byId=new Map(after.records.map(r=>[r.record_id,r]));
 const numbers=new Map();let protectedUnchanged=0,expectedFields=0,exceptionsUnchanged=0;
 for(const entry of plan.entries){const current=byId.get(entry.recordId);assert.ok(current,'Missing original ID');assert.equal(protectedFingerprint(current),entry.protectedFingerprint,'Protected fields changed '+entry.recordId);protectedUnchanged++;
  if(entry.status==='ready'){const target=journal.records[entry.recordId].target;assert.equal(text(current.fields[NUMBER_FIELD]),target[NUMBER_FIELD]);assert.equal(text(current.fields[SYSTEM_FIELD]),target[SYSTEM_FIELD]);expectedFields++;}
  if(entry.status==='exception'){assert.equal(digest(current.fields),digest(entry.before.fields));exceptionsUnchanged++;}}
 for(const row of after.records){const number=text(row.fields[NUMBER_FIELD]);if(number){assert.ok(!numbers.has(number),'Duplicate number '+number);numbers.set(number,row.record_id);}}
 const fresh=buildPlan(after);fs.writeFileSync(directory+'/after-snapshot.json',JSON.stringify(after,null,2));fs.writeFileSync(directory+'/after-plan.json',JSON.stringify(fresh,null,2));assert.equal(fresh.summary.ready,0);
 const root='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';const headers=readSession('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json');
 async function request(path,body){const r=await fetch(root+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(120000)});assert.ok(r.ok,'HTTP '+r.status);return r.json();}
 const referenceBefore=JSON.parse(fs.readFileSync('.scratch/subsystem-create-history/private/references-before.json','utf8'));
 const detail=await request('/api/delivery-migrated/tickets/9f31c945-27e0-4de1-830e-d783c2b7fd72');
 const licenses=await request('/api/delivery-migrated/software-licenses/list',{page:1,page_size:50});
 fs.writeFileSync('.scratch/subsystem-create-history/private/references-after.json',JSON.stringify({detail,licenses},null,2));
 const references={ticketIdentical:digest(detail)===digest(referenceBefore.detail),licenseIdentical:digest(licenses)===digest(referenceBefore.licenses),ticketStatus:detail.status,ticketNode:detail.currentNode,licenseTotal:licenses.data.total};
 const result={at:new Date().toISOString(),beforeTotal:before.total,afterTotal:after.total,originalIdsPreserved:protectedUnchanged,protectedFieldsIdentical:protectedUnchanged,updatedAndReread:expectedFields,exceptionRecordsIdentical:exceptionsUnchanged,assignedNumbers:numbers.size,allNumbersUnique:true,nextPlan:fresh.summary,journal:journal.summary,sourceReferenceChecks:references};
 fs.writeFileSync('.scratch/subsystem-create-design/production-final-verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));assert.equal(references.ticketIdentical,true);assert.equal(references.licenseIdentical,true);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
