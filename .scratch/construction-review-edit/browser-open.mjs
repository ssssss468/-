const task = await createTaskSpace("construction-review-edit-20261216");
const page = task.page("p1");
await page.goto("https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/construction-review/9f31c945-27e0-4de1-830e-d783c2b7fd72");
console.log(await page.snapshot());
