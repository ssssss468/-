const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const expected = 'f92fa51b175d84ae9edc07cc0129ec9d28ab0423';
async function main() {
  const cookies = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE, '.pw-browser/aiservice-session.json'), 'utf8'));
  const origin = 'https://m9odojouw5.feishuapp.com';
  const base = origin + '/app/app_17jva2s4uvj';
  async function read(url) {
    const response = await fetch(url, {
      headers: new URL(url).origin === origin ? { cookie: cookies.map(c => `${c.name}=${c.value}`).join('; ') } : {},
      redirect: 'manual', signal: AbortSignal.timeout(20000),
    });
    return { status: response.status, body: await response.text() };
  }
  const pc = await read(base), h5 = await read(base + '/delivery/m/home');
  assert.equal(pc.status, 200); assert.equal(h5.status, 200);
  assert.ok(pc.body.includes('/' + expected + '/'), 'PC must load released commit');
  assert.ok(h5.body.includes('/' + expected + '/'), 'H5 must load released commit');
  const scripts = [...pc.body.matchAll(/<script[^>]+src=["']([^"']+)/g)]
    .map(m => new URL(m[1], base + '/').href).filter(url => url.includes('/assets/index-'));
  let bundle;
  for (const url of scripts) {
    const item = await read(url); assert.equal(item.status, 200);
    bundle = (bundle || '') + item.body;
  }
  assert.ok(bundle, 'main bundle found');
  const markers = Object.fromEntries(['地图选址', 'addressSource', 'addressMapOverlay', 'addressMapConfirm', 'btnAddressMap', '运营方/使用方信息']
    .map(marker => [marker, bundle.includes(marker)]));
  assert.ok(Object.values(markers).every(Boolean), 'new map controls, payload and existing fields deployed');
  const result = { commit: expected, pcStatus: pc.status, h5Status: h5.status, markers, businessWrites: false };
  fs.writeFileSync(path.join(__dirname, 'production-readback.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
