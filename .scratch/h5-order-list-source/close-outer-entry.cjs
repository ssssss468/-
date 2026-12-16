const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const root = 'C:/Users/AZP-G0568/Documents/Codex/2026-12-01/https-akeparking-feishu-cn-wiki-xlccwoee6imfurkut1sca1skn7j';
const output = path.join(root, 'outputs/aiservice-construction-h5-flow.html');
const builder = path.join(root, 'work/build-construction-h5.cjs');
const template = path.join(root, 'work/live-h5-entry.template.html');
const evidence = path.join(__dirname, 'outer-entry-verification.json');
const backupDir = path.join(__dirname, 'outer-entry-backup');
fs.mkdirSync(backupDir, {recursive: true});
for (const [source, name] of [[output, 'aiservice-construction-h5-flow.before.html'], [builder, 'build-construction-h5.before.cjs']]) {
  const target = path.join(backupDir, name);
  if (!fs.existsSync(target)) fs.copyFileSync(source, target);
}
const original = fs.readFileSync(path.join(backupDir, 'aiservice-construction-h5-flow.before.html'), 'utf8');
const section = id => {
  const start = original.indexOf(`<section id="${id}"`);
  const end = original.indexOf('</section>', start);
  if (start < 0 || end < 0) throw Error('Historical section missing '+id);
  return original.slice(start, end + '</section>'.length);
};
const oldFlow = section('flow');
const oldFields = section('fields');
const matrixLine = original.split('\n').find(line => line.includes("$('matrix').innerHTML="));
if (!matrixLine) throw Error('Historical matrix missing');
const matrix = vm.runInNewContext(matrixLine.slice(matrixLine.indexOf('=') + 1), {
  esc: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'),
}, {timeout:1000});
const fields = oldFields.replace('<div id="matrix"></div>', `<div id="matrix">${matrix}</div>`);
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>艾服务 H5 · 正式工单入口</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f5fa;color:#20334d;font:15px/1.75 system-ui,'Microsoft YaHei',sans-serif}
header.page{padding:24px 32px;background:white;border-bottom:1px solid #dce4ef}h1{margin:0;font-size:24px}h2{font-size:19px}p{margin:8px 0}.muted{color:#60728a}
button,a{font:inherit}a{color:#2867dd}button{cursor:pointer;border:1px solid #d4ddeb;background:white;border-radius:9px;padding:9px 14px;color:inherit}
.bar,.entry-links{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}.bar button.active{background:#2867dd;color:white;border-color:#2867dd}
.entry-links a{display:inline-block;text-decoration:none;padding:10px 14px;border:1px solid #cad8ed;border-radius:9px;background:white}.entry-links a.primary{background:#2867dd;color:white;border-color:#2867dd}
main{max-width:1470px;margin:24px auto;padding:0 24px}.panel{background:white;border:1px solid #dce4ef;border-radius:12px;padding:20px}
.wide{display:none}.wide.active{display:block}.notice{background:#fff7e8;color:#755720;border:1px solid #ead6ae;border-radius:9px;padding:14px;margin:16px 0}
.live-frame{width:100%;height:calc(100vh - 330px);min-height:650px;border:1px solid #dce4ef;border-radius:12px;background:white;margin-top:18px}
.flow{display:grid;gap:10px}.flow .item{padding:15px;border:1px solid #dce4ef;border-radius:9px}.flow .item b{color:#245bc4}.tablewrap{overflow:auto}
table{border-collapse:collapse;width:100%;background:white;font-size:13px}td,th{text-align:left;vertical-align:top;border:1px solid #dce4ef;padding:12px}th{background:#eaf0f8}
[hidden]{display:none!important}@media(max-width:650px){header.page{padding:18px}main{padding:0 10px;margin-top:15px}.panel{padding:14px}.bar button,.entry-links a{padding:8px 10px}.live-frame{min-height:650px;height:calc(100vh - 290px)}h1{font-size:20px}}
@media print{.bar,.entry-links,.live-frame,#experience{display:none!important}.wide{display:block!important}main{max-width:none;padding:0}.panel{border:0;padding:0}}
</style>
</head>
<body data-h5-entry="production-20261216">
<header class="page">
<h1>艾服务 H5 · 正式工单入口</h1>
<p class="muted">工单由正式系统读取。当前登录人员、本人任务和办理权限以正式页面显示为准。</p>
<nav class="bar" aria-label="H5与说明">
<button type="button" class="active" data-view="experience" aria-pressed="true">体验 H5</button>
<button type="button" data-view="flow" aria-pressed="false">流程与职责</button>
<button type="button" data-view="fields" aria-pressed="false">字段与来源</button>
</nav>
</header>
<main>
<section id="experience" class="wide active" aria-label="正式H5工单">
<div class="panel">
<h2>正式工单</h2>
<p>本人任务按实际分工展示。管理员和交付经理可以在管理建单入口查看权限内已提交的工单。</p>
<nav class="entry-links" aria-label="正式系统入口">
<a class="primary" href="${base}/delivery/m" target="_blank" rel="noopener">单独打开本人任务</a>
<a href="${base}/delivery/m/home" target="_blank" rel="noopener">管理建单与已提交工单</a>
<a href="${base}/delivery/review-scenes" target="_blank" rel="noopener">评审样例（管理员）</a>
</nav>
<p class="muted">评审样例只包含登记的测试场景。实际任务请使用本人任务入口。若内嵌页面无法完成登录或获取定位，请单独打开正式页面。</p>
</div>
<iframe class="live-frame" title="正式H5本人任务" src="${base}/delivery/m" allow="geolocation"></iframe>
</section>
<div id="historyNote" class="notice" hidden>以下内容为历史原型说明，原文保留用于追溯。当前业务流程、字段和办理规则以正式系统页面及艾服务总基线为准。</div>
${oldFlow}
${fields}
</main>
<script>
(() => {
 const views = new Set(['experience','flow','fields']);
 const show = name => {
  if (!views.has(name)) name = 'experience';
  document.querySelectorAll('[data-view]').forEach(button => {
   const active = button.dataset.view === name;
   button.classList.toggle('active', active);
   button.setAttribute('aria-pressed', String(active));
  });
  views.forEach(id => document.getElementById(id).classList.toggle('active', id === name));
  document.getElementById('historyNote').hidden = name === 'experience';
 };
 document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => show(button.dataset.view)));
 show('experience');
})();
</script>
</body>
</html>
`;
for (const block of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(block[1]);
const templateChecks = {
  oneFrame: (html.match(/<iframe\b/g) || []).length === 1,
  defaultFormalList: html.includes(`src="${base}/delivery/m"`),
  noReviewIframe: !/<iframe[^>]+src="[^"]*review/.test(html),
  hasManagementLink: html.includes(`href="${base}/delivery/m/home"`),
  explicitReviewLink: html.includes(`href="${base}/delivery/review-scenes"`),
  noDemoLoginOrStorage: !/aicomLogin|aicomUser|DEMO_LOGIN_API|localStorage|Math\.random|手机号验证码|模拟定位|模拟后台合同/.test(html),
  officialAppOnly: [...new Set(html.match(/app_[a-z0-9]+/g) || [])].join(',') === 'app_17jva2s4uvj',
  historicalFlowPreserved: html.includes(oldFlow),
  historicalFieldsPreserved: html.includes(fields),
  historicalFieldsTextPreserved: fields.replace(`<div id="matrix">${matrix}</div>`, '<div id="matrix"></div>') === oldFields,
  oneSafeScript: (html.match(/<script\b/g) || []).length === 1,
};
for (const [key, value] of Object.entries(templateChecks)) if (!value) throw Error('Entry validation failed '+key);
fs.writeFileSync(template, html);
const builderSource = String.raw`const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// This entry serves the live production H5. Historical prototype modules are not injected.
const template = path.join(__dirname, 'live-h5-entry.template.html');
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--output')) throw Error('Use --output <path> for an isolated output');
const output = args.length ? path.resolve(args[1]) : path.resolve(__dirname, '../outputs/aiservice-construction-h5-flow.html');
const html = fs.readFileSync(template, 'utf8');
if (!html.includes('data-h5-entry="production-20261216"') || !html.includes('title="正式H5本人任务" src="${base}/delivery/m"')) throw Error('Formal H5 entry is missing');
if (/aicomLogin|aicomUser|DEMO_LOGIN_API|localStorage|Math\.random/.test(html)) throw Error('Local simulated identity must not be reintroduced');
if (/<iframe[^>]+src="[^"]*review/.test(html)) throw Error('Review must remain an explicit secondary link');
if ([...new Set(html.match(/app_[a-z0-9]+/g) || [])].join(',') !== 'app_17jva2s4uvj') throw Error('Unexpected application id');
for (const block of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(block[1]);
fs.writeFileSync(output, html);
console.log(JSON.stringify({output, bytes: Buffer.byteLength(html), productionEntry: true}));
`;
new vm.Script(builderSource);
fs.writeFileSync(builder, builderSource);
fs.writeFileSync(output, html);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const result = {
  at: new Date().toISOString(), output, template, builder, backupDir,
  changedExistingFiles: [output, builder], newSourceFiles: [template],
  previousOutputSha256: hash(original), outputSha256: hash(html),
  preservedFlowSha256: hash(oldFlow), preservedFieldsSha256: hash(oldFields),
  checks: templateChecks,
  oldInjectorScriptsStillCalled: false,
  productionWrites: 0, notificationsSent: 0,
};
fs.writeFileSync(evidence, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
