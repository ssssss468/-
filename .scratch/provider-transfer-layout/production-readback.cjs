const fs = require('node:fs');
const assert = require('node:assert/strict');
const release = JSON.parse(fs.readFileSync(__dirname + '/release.json', 'utf8').replace(/^\uFEFF/, '')).data;
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const headers = {
  cookie: cookies.map(c => c.name + '=' + c.value).join('; '),
  'x-suda-csrf-token': cookies.find(c => c.name === 'suda-csrf-token')?.value ?? '',
};
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const id = '6117f95c-c060-455b-aca4-4c71a29240d1';
(async () => {
  assert.equal(release.status, 'finished');
  assert.deepEqual(release.error_logs, []);
  assert.equal(release.commit_id, '4e0f70cb062402f60c57ea30b12b77d49656f8b1');
  const page = await fetch(base + '/delivery/tickets/' + id, { headers, signal: AbortSignal.timeout(20000) });
  const html = await page.text();
  assert.equal(page.status, 200);
  const assets = [];
  for (const match of html.matchAll(/<script[^>]*src=["']([^"']+\.js)['"]/g)) {
    const url = new URL(match[1], base + '/delivery/m');
    if (!url.pathname.includes(release.commit_id)) continue;
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
    const code = await response.text();
    assets.push({
      path: url.pathname, status: response.status,
      transferTitles: ['转派施工服务商', '转派调试服务商', '指派协助调试服务商'].every(s => code.includes(s)),
      newLayout: code.includes('grid-rows-[auto_minmax(0,1fr)_auto]'),
      fullWidth: code.includes('w-full min-w-0 [&_[data-slot=select-value]]:min-w-0'),
    });
  }
  assert(assets.some(a => a.status === 200 && a.transferTitles && a.newLayout && a.fullWidth));
  const response = await fetch(base + '/api/delivery-migrated/delivery/tickets/' + id + '/fields', { headers, signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200);
  const doc = await response.json();
  const result = {
    at: new Date().toISOString(), release: release.release_id, commit: release.commit_id,
    pageStatus: page.status, assets,
    fields: { status: response.status, ticketId: doc.ticketId, revision: doc.revision,
      needConstruction: doc.needConstruction, constructionTransferState: doc.constructionTransferState },
    requestMethods: ['GET'], productionTransferOrNotification: false,
  };
  fs.writeFileSync(__dirname + '/production-readback.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
