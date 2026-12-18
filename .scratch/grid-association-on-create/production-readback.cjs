const fs = require('node:fs');
const assert = require('node:assert/strict');
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const headers = {
  cookie: cookies.map(cookie => cookie.name + '=' + cookie.value).join('; '),
  'x-suda-csrf-token': cookies.find(cookie => cookie.name === 'suda-csrf-token')?.value ?? '',
};
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const stage = process.argv[2] === 'after' ? 'after' : 'before';
const ids = { current: '9f31c945-27e0-4de1-830e-d783c2b7fd72', legacy: 'd0b3fa9c-8b1b-44e3-8852-13b11d64fdc5' };
async function get(path) {
  const response = await fetch(base + path, { headers, signal: AbortSignal.timeout(30000) });
  const text = await response.text();
  let value;
  try { value = JSON.parse(text); } catch { value = {}; }
  return { status: response.status, value, text };
}
(async () => {
  const [ticketResponse, legacyResponse, associationResponse, providerResponse, fieldsResponse] = await Promise.all([
    get('/api/delivery-migrated/tickets/' + ids.current),
    get('/api/delivery-migrated/tickets/' + ids.legacy),
    get('/api/delivery-migrated/project-association/' + ids.legacy),
    get('/api/delivery-migrated/provider-assignment/' + ids.current),
    get('/api/delivery-migrated/delivery/tickets/' + ids.current + '/fields'),
  ]);
  const snapshot = response => {
    const ticket = response.value.ticket ?? response.value;
    return { http: response.status, ticketNo: ticket.ticketNo, revision: ticket.deliveryRevision,
      status: ticket.status, currentNode: ticket.currentNode, projectId: ticket.projectId,
      constructionStaffId: ticket.deliveryFields?.constructionStaffId,
      debugStaffId: ticket.deliveryFields?.debugStaffId,
      subsystemIds: ticket.deliveryFields?.subsystemIds,
      keys: Object.keys(response.value) };
  };
  const result = {
    at: new Date().toISOString(), stage, current: snapshot(ticketResponse), legacy: snapshot(legacyResponse),
    legacyAssociation: { http: associationResponse.status, mode: associationResponse.value.job?.mode ?? 'legacy',
      target: associationResponse.value.job?.target, state: associationResponse.value.job?.state,
      gridAssociation: associationResponse.value.gridAssociation, canComplete: associationResponse.value.canComplete },
    provider: { http: providerResponse.status, keys: Object.keys(providerResponse.value), state: providerResponse.value.job?.state },
    fields: { http: fieldsResponse.status, revision: fieldsResponse.value.revision,
      constructionStaffId: fieldsResponse.value.values?.constructionStaffId,
      debugStaffId: fieldsResponse.value.values?.debugStaffId,
      subsystemIds: fieldsResponse.value.values?.subsystemIds },
    writesPerformed: false, notificationsSent: false,
  };
  if (stage === 'after') {
    const previous = JSON.parse(fs.readFileSync(__dirname + '/production-before.json', 'utf8'));
    assert.equal(result.current.http, 200);
    for (const key of ['revision', 'status', 'currentNode', 'projectId', 'constructionStaffId', 'debugStaffId']) {
      assert.deepEqual(result.current[key], previous.current[key], `current ticket ${key} changed`);
    }
    assert.equal(result.legacy.http, 200);
    assert.deepEqual(result.fields, previous.fields, 'current ticket assignments or revision changed');
    assert.equal(result.legacyAssociation.mode, 'legacy');
    assert.equal(result.legacyAssociation.gridAssociation, false);
    const blockedCreation = await get('/api/delivery-migrated/project-association/' + ids.legacy + '/create-options?kind=project');
    assert.equal(blockedCreation.status, 403);
    result.legacyCreation = { http: blockedCreation.status,
      message: blockedCreation.value.error?.message ?? blockedCreation.value.message };
    const release = JSON.parse(fs.readFileSync(__dirname + '/release.json', 'utf8')).data;
    assert.equal(release.status, 'finished');
    assert.deepEqual(release.error_logs, []);
    const page = await get('/delivery/associate/' + ids.legacy);
    const assets = [];
    for (const match of page.text.matchAll(/<script[^>]*src=["']([^"']+\.js)['"]/g)) {
      const url = new URL(match[1], base);
      if (!url.pathname.includes(release.commit_id)) continue;
      const resource = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
      const source = await resource.text();
      assets.push({ status: resource.status, path: url.pathname, gridPage: source.includes('关联项目和子系统'),
        createProject: source.includes('新建正式项目'), createSubsystem: source.includes('新建正式子系统'),
        preparationPreserved: source.includes('到访前准备'), externalDebugBriefingPreserved: source.includes('调试交底资料（必填）') });
    }
    assert(assets.some(asset => asset.status === 200 && asset.gridPage && asset.createProject && asset.createSubsystem));
    result.release = { id: release.release_id, commit: release.commit_id, pageStatus: page.status, assets };
  }
  fs.writeFileSync(__dirname + `/production-${stage}.json`, JSON.stringify(result, null, 2));
  console.log({ stage, currentStatus: result.current.status, currentNode: result.current.currentNode,
    fields: result.fields, legacyAssociation: result.legacyAssociation, release: result.release, writesPerformed: false });
})().catch(error => { console.error(error.message); process.exitCode = 1; });
