const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const ticketId = '4b59ef05-5e3b-4c48-82b8-931bd421d125';
const cookiePath = 'C:/Users/AZP-G0568/.pw-browser/aiservice-session.json';
const cookies = JSON.parse(fs.readFileSync(cookiePath,'utf8'));
const headers = {
  cookie: cookies.map(item => item.name + '=' + item.value).join('; '),
  'x-suda-csrf-token': cookies.find(item => item.name === 'suda-csrf-token')?.value ?? '',
};
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const phase = process.argv[2] === 'after' ? 'after' : 'before';
(async () => {
  const records = [];
  for (const [name,url] of [
    ['ticket', '/api/delivery-migrated/tickets/' + ticketId],
    ['fields', '/api/delivery-migrated/delivery/tickets/' + ticketId + '/fields'],
  ]) {
    const response = await fetch(base + url, {headers,redirect:'manual',signal:AbortSignal.timeout(20000)});
    let data;
    try { data = await response.json(); } catch {}
    if (!response.ok || !data) throw Error(name + ' read failed with HTTP ' + response.status);
    if (name === 'ticket') records.push({
      name,status:response.status,ticketId:data.id,ticketNo:data.ticketNo,
      currentNode:data.currentNode,ticketStatus:data.status,
      needConstruction:data.needConstruction,debugMode:data.dispatchMode,
      revision:data.deliveryRevision,
    });
    else records.push({
      name,status:response.status,ticketId:data.ticketId,revision:data.revision,
      needConstruction:data.needConstruction,debugMode:data.debugMode,
      acceptanceRequirement:data.source?.acceptanceRequirement, valuesHash:hash(data.values),
      hasConstructionStaff:!!data.values?.constructionStaffId,
      hasDebugStaff:!!data.values?.debugStaffId,hasAssistStaff:!!data.values?.assistDebugStaffId,
    });
  }
  const result = {at:new Date().toISOString(),phase,method:'GET',records};
  const evidence = path.join(__dirname,'evidence');
  fs.mkdirSync(evidence,{recursive:true});
  if (phase === 'after') {
    const before = JSON.parse(fs.readFileSync(path.join(evidence,'production-before.json'),'utf8'));
    result.requirementsUnchanged = before.records[1].needConstruction === records[1].needConstruction
      && before.records[1].debugMode === records[1].debugMode;
    result.valuesUnchanged = before.records[1].valuesHash === records[1].valuesHash;
    result.revisionUnchanged = before.records[1].revision === records[1].revision;
  }
  fs.writeFileSync(path.join(evidence,'production-' + phase + '.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
})().catch(error => {console.error(error.message);process.exitCode = 1;});
