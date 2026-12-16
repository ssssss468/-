const task=await useTaskSpace('customer-evaluation-dom');console.log(await task.page('p1').snapshot({scope:'full_page'}));
