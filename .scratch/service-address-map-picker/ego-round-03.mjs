const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.evaluate(() => {
  document.querySelector('button[aria-label="销售合同"]').click();
});
console.log(await page.snapshot({ scope: 'full_page' }));
