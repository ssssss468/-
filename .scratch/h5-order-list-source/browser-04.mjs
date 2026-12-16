const task = await useTaskSpace('h5-order-list-source-20261216');
const page = task.page('p1');
console.log((await page.snapshot({scope:'full_page'})).slice(-7500));
