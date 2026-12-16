const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// This entry serves the live production H5. Historical prototype modules are not injected.
const template = path.join(__dirname, 'live-h5-entry.template.html');
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--output')) throw Error('Use --output <path> for an isolated output');
const output = args.length ? path.resolve(args[1]) : path.resolve(__dirname, '../outputs/aiservice-construction-h5-flow.html');
const html = fs.readFileSync(template, 'utf8');
if (!html.includes('data-h5-entry="production-20261216"') || !html.includes('title="正式H5本人任务" src="https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m"')) throw Error('Formal H5 entry is missing');
if (/aicomLogin|aicomUser|DEMO_LOGIN_API|localStorage|Math\.random/.test(html)) throw Error('Local simulated identity must not be reintroduced');
if (/<iframe[^>]+src="[^"]*review/.test(html)) throw Error('Review must remain an explicit secondary link');
if ([...new Set(html.match(/app_[a-z0-9]+/g) || [])].join(',') !== 'app_17jva2s4uvj') throw Error('Unexpected application id');
for (const block of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(block[1]);
fs.writeFileSync(output, html);
console.log(JSON.stringify({output, bytes: Buffer.byteLength(html), productionEntry: true}));
