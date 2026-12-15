const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const cookieFile = path.join(process.env.USERPROFILE, '.pw-browser/aiservice-session.json');
const cookies = JSON.parse(fs.readFileSync(cookieFile, 'utf8'));
const cookie = cookies.map(item => `${item.name}=${item.value}`).join('; ');
const origin = 'https://m9odojouw5.feishuapp.com';
const base = `${origin}/app/app_17jva2s4uvj`;
async function read(url) {
  const response = await fetch(url, {
    headers: new URL(url).origin === origin ? { cookie } : {},
    redirect: 'manual',
    signal: AbortSignal.timeout(20000),
  });
  return { status: response.status, body: await response.text() };
}
(async () => {
  const h5 = await read(`${base}/delivery/m/home`);
  assert.equal(h5.status, 200);
  assert.ok(h5.body.includes('/276ee4df24884f0085a09737b9028ab2c6af2bb1/'));
  const pc = await read(base);
  assert.equal(pc.status, 200);
  const scripts = [...pc.body.matchAll(/<script[^>]+src=["']([^"']+)/g)]
    .map(match => new URL(match[1], base + '/').href);
  let restoredLabel = false;
  let h5Restored = false;
  for (const url of scripts) {
    if (!url.includes('/assets/index-')) continue;
    const bundle = await read(url);
    assert.equal(bundle.status, 200);
    restoredLabel ||= bundle.body.includes('运营方/使用方信息');
    h5Restored ||= bundle.body.includes('fOperator') && bundle.body.includes('operatorInfo: p.operator');
  }
  assert.ok(restoredLabel, 'PC live bundle should contain restored field label');
  assert.ok(h5Restored, 'H5 raw HTML in live bundle should include the input and payload mapping');
  const result = {
    h5Status: h5.status,
    h5ControlAndPayloadRestored: h5Restored,
    pcStatus: pc.status,
    pcBundleRestoredLabel: restoredLabel,
    businessWrites: false,
  };
  fs.writeFileSync(path.join(__dirname, 'production-readback.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
