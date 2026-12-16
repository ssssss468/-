const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
console.log(await page.snapshot({scope:'full_page'}));
