const fs = require('node:fs');
const path = require('node:path');
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/api/delivery-migrated';
async function main() {
  const cookies = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE, '.pw-browser/aiservice-session.json'), 'utf8'));
  const cookie = cookies.map(c => `${c.name}=${c.value}`).join('; ');
  const csrf = cookies.find(c => c.name === 'suda-csrf-token')?.value;
  const results = [];
  for (const route of [
    '/delivery/map-config',
    '/maps/search?keyword=' + encodeURIComponent('佛山市顺德区伦教街道办事处'),
    '/maps/reverse?longitude=113.220148&latitude=22.867626',
  ]) {
    const response = await fetch(base + route, {
      headers: { cookie, ...(csrf ? { 'x-suda-csrf-token': csrf } : {}) },
      redirect: 'manual', signal: AbortSignal.timeout(20000),
    });
    const text = await response.text();
    let payload;
    try { payload = JSON.parse(text); } catch {}
    const entry = { route: route.split('?')[0], status: response.status, json: !!payload };
    if (response.ok && payload) {
      if (route.includes('map-config')) entry.configured = !!payload.key;
      else if (route.includes('/search')) {
        entry.count = payload.items?.length;
        entry.first = payload.items?.[0] && { name: payload.items[0].name, address: payload.items[0].address, longitude: payload.items[0].longitude, latitude: payload.items[0].latitude };
      } else entry.location = payload;
    } else entry.authenticatedApiAvailable = false;
    results.push(entry);
  }
  const result = { businessWrites: false, results };
  fs.writeFileSync(path.join(__dirname, 'production-map-readonly.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
