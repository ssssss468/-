const task = await useTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/0e25751b-0f74-4dee-ab37-b9ce727b37b9');
await page.waitForFunction(() => document.querySelector('[data-detail-field]') || document.body.innerText.includes('SC-202612-063'), undefined, {timeout:15000});
console.log(await page.evaluate(() => ({
  title:document.title,
  fields:[...document.querySelectorAll('[data-detail-field]')].map(e=>e.getAttribute('data-detail-field')),
  tabs:[...document.querySelectorAll('[role="tab"]')].map(e=>e.textContent),
  scripts:[...document.scripts].map(s=>s.src).filter(Boolean).map(src=>src.split('?')[0]),
})));
