const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
console.log(await page.snapshot({ scope: 'full_page' }));
