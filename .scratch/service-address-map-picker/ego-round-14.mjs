const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
console.log(await page.snapshot({ scope: 'full_page' }));
