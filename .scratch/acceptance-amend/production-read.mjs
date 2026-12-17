import fs from 'node:fs/promises';
const task = await useTaskSpace('acceptance-amend'), page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy/delivery/m/start');
await page.waitForFunction(() => !!document.getElementById('employee-phone') || !!document.querySelector('nav[aria-label="客户端入口"]'),
  undefined, { timeout: 30000 });
const result = await page.evaluate(async () => {
  const token = document.cookie.match(/(?:^|;\s*)suda-csrf-token=([^;]+)/)?.[1];
  const response = await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/acceptance/tickets/4b59ef05-5e3b-4c48-82b8-931bd421d125',
    { headers: token ? { 'x-suda-csrf-token': decodeURIComponent(token) } : {} });
  const body = await response.json();
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({
    files: body.files?.map(file => ({ name: file.name, filePath: file.filePath })), note: body.note,
  })));
  return { status: response.status, revision: body.revision, state: body.state, canEdit: body.canEdit,
    canSubmit: body.canSubmit, fileCount: body.files?.length, hasDraft: body.hasDraft ?? false,
    historyCount: body.submissionHistory?.length || 0, submittedAt: body.submittedAt ?? null,
    contentHash: [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join('') };
});
if (result.status !== 200) throw Error(JSON.stringify(result));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-link-auth/aiservice-src/.scratch/acceptance-amend/production-before.json',
  JSON.stringify(result, null, 2));
console.log(result);
