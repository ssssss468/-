const task = await useTaskSpace("remove-old-dispatch-20261216");
const page = task.page("p1");
await page.reload();
console.log(await page.snapshot());
