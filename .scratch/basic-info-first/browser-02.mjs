const task=await useTaskSpace('basic-info-first-20261216');const p=task.page('p1');
await p.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/d3fd654a-d01e-49b3-9f90-27a4edea3004');
console.log(await p.snapshot());
