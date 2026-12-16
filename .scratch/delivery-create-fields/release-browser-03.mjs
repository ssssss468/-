const task = await useTaskSpace('delivery-create-fields-release-20261216');
const page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/home');
console.log(await page.evaluate(() => ({
  frames: [...document.querySelectorAll('iframe')].map(frame => ({ title: frame.title, src: frame.src, accessible: Boolean(frame.contentDocument), text: frame.contentDocument?.body?.innerText?.slice(0, 500) })),
  text: document.body.innerText.slice(0, 1400),
})));
