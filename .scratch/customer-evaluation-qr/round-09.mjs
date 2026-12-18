const task=await useTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
await page.evaluate(()=>{const tab=[...document.querySelectorAll('[role="tab"]')].find(n=>n.textContent==='工单轨迹与进度');tab.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0,ctrlKey:false}));});
await page.waitForFunction(()=>!!document.querySelector('[role="tabpanel"][aria-labelledby]')&&document.querySelector('[role="tab"][aria-selected="true"]')?.textContent==='工单轨迹与进度');
console.log(await page.snapshot({scope:'full_page'}));
