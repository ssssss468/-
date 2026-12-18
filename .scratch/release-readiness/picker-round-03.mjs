const task = await useTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
console.log(await page.snapshot());
console.log(await page.evaluate(() => ({ text: document.body.innerText, buttons: [...document.querySelectorAll('button')].map(b => ({text:b.textContent, disabled:b.disabled})) })));
