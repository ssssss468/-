const fs = require('node:fs');
const path = require('node:path');
const cookies = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE, '.pw-browser/aiservice-session.json'), 'utf8'));
const headers = {cookie: cookies.map(c => `${c.name}=${c.value}`).join('; '), 'x-suda-csrf-token': cookies.find(c => c.name === 'suda-csrf-token')?.value || ''};
const url = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/api/delivery-migrated/mobile-work';
(async () => {
 const start = Date.now();
 const res = await fetch(url, {headers, redirect: 'manual', signal: AbortSignal.timeout(30000)});
 const body = await res.text();
 let parsed; try { parsed = JSON.parse(body); } catch {}
 const result = {http: res.status, milliseconds: Date.now()-start, location: res.headers.has('location') ? '[redirect]' : undefined, count: Array.isArray(parsed) ? parsed.length : undefined, shape: Array.isArray(parsed) ? 'array' : typeof parsed, error: typeof parsed?.message === 'string' ? parsed.message.slice(0, 250) : typeof parsed?.error === 'string' ? parsed.error.slice(0, 250) : undefined};
 console.log(JSON.stringify(result));
 if (!res.ok || !Array.isArray(parsed)) process.exitCode = 1;
})().catch(e => {console.error(JSON.stringify({failure: e.name, message: e.message})); process.exitCode = 1});
