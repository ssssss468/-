const fs = require('node:fs');
const assert = require('node:assert/strict');
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers = {cookie:cookies.map(cookie=>cookie.name+'='+cookie.value).join('; '),'x-suda-csrf-token':cookies.find(cookie=>cookie.name==='suda-csrf-token')?.value??''};
(async()=>{
  const response = await fetch('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/api/delivery-migrated/construction/tickets/9f31c945-27e0-4de1-830e-d783c2b7fd72/review',{headers,signal:AbortSignal.timeout(45000)});
  assert.equal(response.status,200);
  const body = await response.json();
  const result = {at:new Date().toISOString(),http:response.status,ticketNo:body.ticket.ticketNo,node:body.ticket.currentNode,status:body.ticket.status,revision:body.revision,canReview:body.canReview,canChangeResult:body.canChangeResult,reviewMode:body.reviewMode,reviewBlockReason:body.reviewBlockReason,review:body.execution.state.review,historyCount:body.execution.state.reviewHistory?.length??0,productionWrites:0};
  fs.writeFileSync(__dirname+'/'+(process.argv[2]??'production-before')+'.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
