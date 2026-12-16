const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
console.log(await page.snapshot({ scope: 'full_page' }));
