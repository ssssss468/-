const task = await useTaskSpace('h5-order-list-source-20261216');
const page = task.page('p1');
console.log(await page.evaluate(() => ({
 dialogs:[...document.querySelectorAll('[role="dialog"]')].map(el=>el.innerText),
 inputs:[...document.querySelectorAll('[role="dialog"] input')].map(el=>({name:el.name,type:el.type,value:el.value})),
})));
