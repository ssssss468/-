const task = await useTaskSpace('hide-delivery-coordinates-20261216');
const page = task.page('p1');
console.log(await page.snapshot({ scope: 'full_page' }));
console.log(await page.evaluate(async () => ({
  text: document.body.innerText, evidence: await fetch('/__evidence').then(response => response.json()),
})));
