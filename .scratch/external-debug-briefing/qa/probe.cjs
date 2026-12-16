const { launch } = require('./cdp.cjs');
(async () => {
  const seed = await (await fetch('http://127.0.0.1:18242/qa/reset', { method: 'POST', body: '{}' })).json();
  const c = await launch();
  try {
    await c.send('Page.navigate', { url: 'http://127.0.0.1:18242' + seed.url });
    await c.wait('document.querySelector("[role=combobox]")');
    console.log(await c.evaluate('document.body.innerText'));
    await c.evaluate(`document.querySelector('[aria-label="调试交底资料"]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerType:'mouse',ctrlKey:false}))`);
    await c.wait('document.querySelector("[role=option]")');
    console.log(await c.evaluate('[...document.querySelectorAll("[role=option]")].map(x=>({text:x.textContent,html:x.outerHTML.slice(0,230)}))'));
    await c.evaluate(`const o=[...document.querySelectorAll('[role=option]')].find(x=>x.textContent.includes('BEM'));o.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,pointerType:'mouse'}));o.click();`);
    console.log(await c.evaluate('document.body.innerText'));
  } finally { await c.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
