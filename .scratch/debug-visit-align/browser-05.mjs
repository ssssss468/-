const task=await useTaskSpace('调试预约签到对齐验收');const page=task.page('p1');await page.evaluate(()=>document.querySelector('[aria-label="预约上门时间"] button').click());console.log(await page.snapshot());
