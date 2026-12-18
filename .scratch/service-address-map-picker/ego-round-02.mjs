const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.reload();
await page.waitForFunction(() => document.querySelector('button') || document.querySelector('vite-error-overlay'), undefined, { timeout: 10000 });
console.log(await page.snapshot({ scope: 'full_page' }));
