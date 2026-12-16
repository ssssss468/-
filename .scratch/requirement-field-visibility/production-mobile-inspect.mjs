const task=await useTaskSpace('requirement-field-visibility-20261216');
const page=task.page('p2');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/home');
await page.waitForFunction(() => {
  const frame=document.querySelector('iframe[title="交付工单移动端"]');
  return frame?.contentDocument?.body?.innerText?.includes('SC-202612-067');
},undefined,{timeout:30000});
console.log(await page.snapshot({scope:'full_page'}));
