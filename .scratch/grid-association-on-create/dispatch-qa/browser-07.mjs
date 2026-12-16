const task = await useTaskSpace('grid-association-dispatch-qa-20261216');
const page = task.page('p1');
console.log(await page.snapshot({scope:'full_page'}));
console.log(await page.fetch('/qa/state'));
