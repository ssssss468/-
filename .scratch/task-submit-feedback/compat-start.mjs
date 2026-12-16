const task=await createTaskSpace('施工调试提交缺项验收');await task.page('p1').goto('http://127.0.0.1:5198/?construction');console.log(await task.page('p1').snapshot());
