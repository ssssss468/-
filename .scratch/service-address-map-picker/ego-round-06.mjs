const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('DOC-MAP-ISOLATED')).click());
await page.waitForFunction(() => document.body.textContent.includes('无需验收'), undefined, { timeout: 5000 });
console.log(await page.evaluate(() => ({ requestCount: window.testState.requests.length, contextApplied: document.body.textContent.includes('无需施工') })));
