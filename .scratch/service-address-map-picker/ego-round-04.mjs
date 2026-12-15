const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
console.log(await page.evaluate(() => ({
  requests: window.testState?.requests,
  scripts: [...document.scripts].map(s => s.src),
  errors: [...document.querySelectorAll('vite-error-overlay')].map(e => e.shadowRoot?.textContent?.slice(0, 500)),
})));
