const task = await createTaskSpace('grid-association-dispatch-qa-20261216');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5397/delivery/provider-assignment/isolated');
console.log(await page.snapshot({scope:'full_page'}));
