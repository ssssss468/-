const task=await createTaskSpace('mobile-client-entry');const page=task.page('p1');await page.goto('http://127.0.0.1:5382/app/app_17jva2s4uvj/delivery/m/start');console.log(await page.snapshot());
