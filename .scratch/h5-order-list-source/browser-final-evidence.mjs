const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.evaluate(()=>[...document.querySelectorAll('a')].find(a=>a.href.endsWith('/delivery/m/home')).click());
await page.waitForFunction(()=>document.querySelector('iframe')?.contentDocument?.querySelector('#ticketList')?.innerText.includes('SC-202612-066'),undefined,{timeout:45000});
console.log({screenshot:await page.screenshot({path:'C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/production-h5-verified.png'})});
