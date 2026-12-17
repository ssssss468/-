import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const task = await useTaskSpace('mobile-create-direct'), page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy/delivery/m/create');
await page.waitForFunction(() => document.querySelector('iframe') || document.getElementById('employee-phone'),
  undefined, { timeout: 30000 });
const assets = await page.evaluate(async () => {
  const script = [...document.scripts].find(item => item.type === 'module' && item.src)?.src;
  if (!script) return { found: false };
  const response = await fetch(script, { cache: 'no-store' });
  const text = await response.text();
  return { found: response.ok, path: new URL(script).pathname,
    gate: text.includes('createEntryGate'),
    timeout: text.includes('读取超时，请重新加载'),
    expiredParentOrigin: text.includes("window.parent.location.origin"),
    uiVersion: window.__platform__?.uiVersion || null };
});
assert.equal(assets.found, true); assert.equal(assets.gate, true); assert.equal(assets.timeout, true);
assert.equal(assets.expiredParentOrigin, true);
const context = await page.evaluate(async () => {
  const token = document.cookie.match(/(?:^|;\s*)suda-csrf-token=([^;]+)/)?.[1];
  const response = await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/mobile-work/context',
    { headers: token ? { 'x-suda-csrf-token': decodeURIComponent(token) } : {} });
  const body = await response.json();
  return { status: response.status, canManage: body.canManage };
});
assert.equal(context.status, 200); assert.equal(context.canManage, true);
const entry = await page.evaluate(() => {
  const doc = document.querySelector('iframe')?.contentDocument;
  return { path: location.pathname, requiresSmsLoginInThisBrowser: !!document.getElementById('employee-phone'),
    framePresent: !!doc, listVisible: !!doc && doc.getElementById('viewList')?.getBoundingClientRect().height > 0,
    formVisible: !!doc && doc.getElementById('viewForm')?.getBoundingClientRect().height > 0 };
});
if (entry.framePresent) assert.equal(entry.listVisible, false);
const result = { assets, context, entry, businessWrites: 0, notifications: 0, realPhone: false };
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-link-auth/aiservice-src/.scratch/mobile-create-direct/production-check.json', JSON.stringify(result, null, 2));
console.log(result);
