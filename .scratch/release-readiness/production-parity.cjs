const fs = require('node:fs');
const assert = require('node:assert/strict');
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const host = 'm9odojouw5.feishuapp.com';
const matching = cookies.filter(c=>host.endsWith(c.domain.replace(/^\./,'')));
const headers = {
  cookie:matching.map(c=>c.name+'='+c.value).join('; '),
  'x-suda-csrf-token':matching.find(c=>c.name==='suda-csrf-token')?.value ?? '',
};
const base = 'https://'+host+'/app/app_17jva2s4uvj/api/delivery-migrated';
async function read(route) {
  const response=await fetch(base+route,{headers,redirect:'error',signal:AbortSignal.timeout(45000)});
  assert.equal(response.status,200,route);
  return response.json();
}
const normalize=value=>value ?? '';
(async()=>{
  const id='0e25751b-0f74-4dee-ab37-b9ce727b37b9';
  const document=await read('/delivery/tickets/'+id+'/fields');
  const [association,work]=await Promise.all([
    read('/project-association/'+id+'/ticket'),
    read('/mobile-work/'+id),
  ]);
  assert.ok(association.document,'关联详情必须读取共同投影');
  const after=await read('/delivery/tickets/'+id+'/fields');
  assert.equal(document.revision,after.revision,'读取期间发生工单版本变化，应重新核验');
  assert.equal(association.document.revision,after.revision);
  const checks=[];
  const compare=(field,expected,actual)=>{
    checks.push({field,equal:JSON.stringify(normalize(expected))===JSON.stringify(normalize(actual))});
  };
  compare('ticketId',document.ticketId,association.document.ticketId);
  compare('mobileTicketId',document.ticketId,work.id);
  for(const field of ['contractNo','contractName','projectName','salesDisplayName','materialRows','subsystems'])
    compare('association.'+field,document[field],association.document[field]);
  for(const field of ['serviceAddress','serviceLevel','parkingContact','parkingContactPhone','operatorInfo','constructionChecklistUrl','constructionProjectList','constructionProjectListUrl','debugProjectList','debugProjectListUrl'])
    compare('association.'+field,document.values[field],association.document.values[field]);
  compare('mobile.contractNo',document.contractNo,work.info?.contractNo);
  compare('mobile.contractName',document.contractName,work.info?.contractName);
  compare('mobile.materialRows',document.materialRows,work.info?.materialRows);
  compare('mobile.salesName',document.salesDisplayName || document.source.salesName,work.info?.salesName);
  compare('mobile.serviceAddress',document.values.serviceAddress,work.serviceAddress);
  compare('mobile.serviceLevel',document.values.serviceLevel || document.source.serviceLevel,work.info?.serviceLevel);
  const result={at:new Date().toISOString(),ticketId:id,revision:after.revision,checks,passed:checks.every(c=>c.equal),productionWrites:0};
  fs.writeFileSync('.scratch/release-readiness/results/production-parity.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
  assert.equal(result.passed,true);
})().catch(error=>{console.error(error.message);process.exitCode=1});
