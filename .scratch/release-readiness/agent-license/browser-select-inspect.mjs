const task = await useTaskSpace("readiness-license-20261216");
const page = task.page("p1");
console.log(await page.evaluate(() => {
  const input=document.getElementById('apply_type');
  const selector=input.closest('.ant-select');
  selector.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));
  return selector.outerHTML;
}));
console.log(await page.snapshot());
