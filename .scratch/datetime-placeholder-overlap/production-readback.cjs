const fs = require('node:fs');
const assert = require('node:assert/strict');

const release = JSON.parse(fs.readFileSync(__dirname + '/release.json', 'utf8')).data;
assert.equal(release.status, 'finished');
assert.deepEqual(release.error_logs, []);
assert.ok(release.commit_id.startsWith('4eeff17'));

const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const headers = {
  cookie: cookies.map(cookie => `${cookie.name}=${cookie.value}`).join('; '),
  'x-suda-csrf-token': cookies.find(cookie => cookie.name === 'suda-csrf-token')?.value ?? '',
};
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const pageUrl = `${base}/delivery/tickets`;

(async () => {
  const pageResponse = await fetch(pageUrl, { headers, redirect: 'manual', signal: AbortSignal.timeout(20000) });
  const html = await pageResponse.text();
  const sources = [...html.matchAll(/<(?:script|link)[^>]*(?:src|href)=["']([^"']+\.(?:js|css))['"]/g)].map(match => match[1]);
  const assets = [];
  for (const source of sources) {
    const url = new URL(source, pageUrl);
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
    const body = await response.text();
    assets.push({
      path: url.pathname,
      status: response.status,
      hasFocusPlaceholder: body.includes('peer bg-background') || /peer\)\s*:\s*focus\s*~\s*\.peer-focus\\?:hidden/.test(body),
      hasOpaquePlaceholder: body.includes('right-10 flex items-center bg-background') || /peer\)\s*:\s*focus\s*~\s*\.peer-focus\\?:hidden/.test(body),
    });
  }
  const current = assets.filter(asset => asset.path.includes(release.commit_id));
  assert.equal(pageResponse.status, 200);
  assert.ok(current.some(asset => asset.hasFocusPlaceholder && asset.hasOpaquePlaceholder), JSON.stringify(current));
  const result = {
    at: new Date().toISOString(),
    release: release.release_id,
    commit: release.commit_id,
    pageStatus: pageResponse.status,
    assets,
    current,
    businessWrites: 0,
  };
  fs.writeFileSync(__dirname + '/production-readback.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ok: true, pageStatus: pageResponse.status, current }, null, 2));
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
