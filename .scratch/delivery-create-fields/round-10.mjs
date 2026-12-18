const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#btnGoList').click());
await page.reload();
await page.waitForFunction(() => document.querySelector('#mobile')?.contentDocument?.body.innerText.includes('QA'));
console.log(await page.evaluate(() => ({
  text: document.querySelector('#mobile').contentDocument.body.innerText,
  buttons: [...document.querySelector('#mobile').contentDocument.querySelectorAll('button')].map(button => ({ id: button.id, text: button.innerText })),
})));
