const task=await useTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
await page.evaluate(()=>[...document.querySelectorAll('[role="tab"]')].find(n=>n.textContent==='工单轨迹与进度').click());
console.log(await page.snapshot({scope:'full_page'}));
