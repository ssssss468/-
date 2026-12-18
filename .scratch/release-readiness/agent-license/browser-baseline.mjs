const task = await createTaskSpace("readiness-license-20261216");
const page = task.page("p1");
await page.goto("http://127.0.0.1:18874");
await page.waitForFunction(() => window.licenseTest?.requests.length === 1);
console.log(await page.snapshot());
console.log(await page.evaluate(async () => {
  window.licenseTest.finish(0, 'Initial fixture');
  await new Promise(resolve => setTimeout(resolve, 50));
  const submit = () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  submit();
  await new Promise(resolve => setTimeout(resolve, 50));
  submit();
  await new Promise(resolve => setTimeout(resolve, 50));
  window.licenseTest.finish(2, 'LATEST fixture');
  await new Promise(resolve => setTimeout(resolve, 50));
  const afterNew = document.querySelector('tbody').textContent;
  window.licenseTest.finish(1, 'STALE fixture');
  await new Promise(resolve => setTimeout(resolve, 50));
  const afterOld = document.querySelector('tbody').textContent;
  const result = { afterNew, afterOld, staleOverwroteLatest: afterOld.includes('STALE fixture') };
  window.baselineResult = result;
  return result;
}));
const fs = await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-license/aiservice-src/.scratch/release-readiness-license/baseline-race.json',
  JSON.stringify(await page.evaluate(() => window.baselineResult), null, 2));
