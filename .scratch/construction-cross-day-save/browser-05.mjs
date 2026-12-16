const task=await useTaskSpace('construction cross day save');
const page=task.page('p1');
await page.fetch('/api/fixture/reset',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
await page.goto('http://127.0.0.1:5284');
await page.waitForFunction(()=>!!document.querySelector('[data-missing=before]'));
await import('./browser-02.mjs');
