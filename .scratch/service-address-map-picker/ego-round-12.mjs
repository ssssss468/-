const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5186/?realmap=1');
await page.waitForFunction(() => !!document.querySelector('nav button'), undefined, { timeout: 5000 });
await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'edit').click());
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === '地图选址'), undefined, { timeout: 5000 });
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '地图选址').click());
await page.waitForFunction(() => window.AMap || document.querySelector('[role=alert]'), undefined, { timeout: 25000 });
console.log(await page.snapshot({ scope: 'full_page' }));
