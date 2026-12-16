const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = __dirname;
const release = JSON.parse(fs.readFileSync(path.join(root, 'release.json'), 'utf8').replace(/^\uFEFF/, '')).data;
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const headers = {cookie: cookies.map(cookie => cookie.name + '=' + cookie.value).join('; ')};
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
(async () => {
  assert.equal(release.status, 'finished');
  assert.deepEqual(release.error_logs, []);
  const response = await fetch(base + '/delivery/m', {headers, signal: AbortSignal.timeout(20000)});
  const html = await response.text();
  assert.equal(response.status, 200);
  const assets = [];
  for (const match of html.matchAll(/<script[^>]*src=["']([^"']+\.js)['"]/g)) {
    const url = new URL(match[1], base + '/delivery/m');
    if (!url.pathname.includes(release.commit_id)) continue;
    const resource = await fetch(url, {headers, signal: AbortSignal.timeout(20000)});
    const source = await resource.text();
    assets.push({status: resource.status, path: url.pathname, history: source.includes('本次完成情况'), makeup: source.includes('补卡'), hours: source.includes('工时')});
  }
  assert(assets.some(asset => asset.status === 200 && asset.history && asset.makeup && asset.hours));
  const result = {at: new Date().toISOString(), release: release.release_id, commit: release.commit_id, pageStatus: response.status, assets, businessWrites: false};
  fs.writeFileSync(path.join(root, 'production-readback.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
