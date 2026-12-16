const fs = require('node:fs');

const commit = '389fff5b9ff24d92d0f1b65d8a45aa41c0be4a90';
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const headers = {
  cookie: cookies.map(cookie => `${cookie.name}=${cookie.value}`).join('; '),
  'x-suda-csrf-token': cookies.find(cookie => cookie.name === 'suda-csrf-token')?.value ?? '',
};
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const page = `${base}/delivery/tickets`;

(async () => {
  const response = await fetch(page, { headers, redirect: 'manual', signal: AbortSignal.timeout(20000) });
  const html = await response.text();
  const urls = [...html.matchAll(/(?:src|href)=["']([^"']+\.js)["']/g)].map(match => new URL(match[1], page));
  console.log(JSON.stringify({ pageStatus: response.status, jsAssets: urls.map(url => url.pathname) }));
  for (const url of urls) {
    if (!url.pathname.includes(commit)) continue;
    const asset = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
    const body = await asset.text();
    console.log(JSON.stringify({
      release: '7719799987019074492',
      commit,
      pageStatus: response.status,
      assetStatus: asset.status,
      url: url.pathname,
      hasPeerBg: body.includes('peer bg-background'),
      hasOpaqueOverlay: body.includes('right-10 flex items-center bg-background'),
      hasFocusHide: body.includes('peer-focus:hidden'),
    }));
  }
})().catch(error => {
  console.error(error.message);
  process.exit(1);
});
