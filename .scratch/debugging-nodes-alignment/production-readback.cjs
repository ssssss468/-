const fs = require('node:fs');
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const headers = {
  cookie: cookies.map(c => c.name + '=' + c.value).join('; '),
  'x-suda-csrf-token': cookies.find(c => c.name === 'suda-csrf-token')?.value ?? '',
};
(async () => {
  const response = await fetch(base + '/api/delivery-migrated/debugging/manager/tickets/88de5e08-5e27-4576-83a2-360beed46142',
    {headers, redirect:'manual', signal:AbortSignal.timeout(20000)});
  const body = await response.text();
  let data;
  try { data = JSON.parse(body); } catch {}
  const result = {
    at: new Date().toISOString(), method:'GET', status: response.status,
    authenticated: response.ok && !!data?.ticketId,
    hasInspectionContext: !!data?.inspectionContext,
    checklistStatus: data?.inspectionContext?.checklistStatus ?? null,
    attachmentCount: data?.inspectionContext?.files?.length ?? null,
    bodyKind: data ? 'json' : 'non-json',
    message: typeof data?.message === 'string' ? data.message : undefined,
  };
  const constructionResponse = await fetch(base + '/api/delivery-migrated/construction/tickets/88de5e08-5e27-4576-83a2-360beed46142',
    {headers, redirect:'manual', signal:AbortSignal.timeout(20000)});
  let construction;
  try { construction = await constructionResponse.json(); } catch {}
  const rule = construction?.requirements?.find(item => item.key === 'checklist');
  result.construction = {
    status: constructionResponse.status,
    hasChecklistRequirement: !!rule,
    min: rule?.min ?? null, max: rule?.max ?? null, stage: rule?.stage ?? null,
    requirementsReady: construction?.requirementsReady ?? null,
  };
  fs.writeFileSync(__dirname + '/production-readback.json', JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
})().catch(error => {
  fs.writeFileSync(__dirname + '/production-readback.json', JSON.stringify({error:error.message}) + '\n');
  console.error(error.message);
  process.exitCode = 1;
});
