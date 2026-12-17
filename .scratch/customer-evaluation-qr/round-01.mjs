const task=await createTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
await page.goto('http://127.0.0.1:5299?scene=construction');
console.log(await page.snapshot({scope:'full_page'}));
