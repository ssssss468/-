const entries = await listTaskSpaces();
const prior = entries.find(entry => entry.name === 'employee-sms-aliyun');
const task = prior ? await useTaskSpace(prior.name) : await createTaskSpace('employee-sms-aliyun');
const page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy/delivery/m/start');
await page.waitForFunction(() => document.body.innerText.includes('欢迎使用艾服务'), undefined, { timeout: 30000 });
const result = await page.evaluate(async () => {
  const csrf = document.cookie.match(/(?:^|;\s*)suda-csrf-token=([^;]+)/)?.[1];
  const response = await fetch('/app/app_17jva2s4uvj/api/employee-auth/sms-gateway-status', {
    headers: csrf ? { 'x-suda-csrf-token': decodeURIComponent(csrf) } : {},
  });
  return { status: response.status, diagnostic: await response.json(),
    fourDigitInput: document.getElementById('employee-code')?.maxLength === 4,
    page: location.pathname };
});
if (result.status !== 200 || result.diagnostic.provider !== 'aliyun' || !result.fourDigitInput)
  throw Error(JSON.stringify(result));
const fs = await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-link-auth/aiservice-src/.scratch/sms-aliyun/production-check.json', JSON.stringify(result, null, 2));
console.log(result);
