const task = await createTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5186');
console.log(await page.snapshot({ scope: 'full_page' }));
