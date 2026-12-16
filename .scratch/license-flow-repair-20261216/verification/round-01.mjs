const task=await createTaskSpace('license-authorization-independent-20261216');const page=task.page('p1');await page.goto('http://127.0.0.1:18849');console.log(await page.snapshot());
