import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-customer-rating-qr/aiservice-src/.scratch/customer-evaluation-qr';
const before=JSON.parse(await fs.readFile(dir+'/production-before.json','utf8'));
const task=await useTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
if(!before.find(r=>r.id==='9f31c945-27e0-4de1-830e-d783c2b7fd72')?.hasToken)throw Error('需现有码，避免自动写入');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/9f31c945-27e0-4de1-830e-d783c2b7fd72?category=construction&task=construction');
await page.waitForFunction(()=>!!document.querySelector('nav[aria-label="施工服务进度"]'));
await page.evaluate(()=>[...document.querySelectorAll('nav[aria-label="施工服务进度"] button')].find(n=>n.textContent.includes('客户评价')).click());
await page.waitForFunction(()=>!!document.querySelector('img[alt="施工客户评价二维码"]')?.naturalWidth&&[...document.querySelectorAll('button')].some(n=>n.textContent.includes('复制二维码')));
const rows=[];
for(const width of [390,320,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
 const row=await page.evaluate(()=>{const image=document.querySelector('img[alt="施工客户评价二维码"]'),r=image.getBoundingClientRect(),history=document.querySelector('[aria-label="施工暂存历史"]');return {viewport:innerWidth,image:{left:r.left,right:r.right,width:r.width},copyButton:[...document.querySelectorAll('button')].some(n=>n.textContent.includes('复制二维码')),beforeHistory:!!(image.compareDocumentPosition(history)&Node.DOCUMENT_POSITION_FOLLOWING)};});
 if(!row.copyButton||!row.beforeHistory||row.image.left<0||row.image.right>width)throw Error(JSON.stringify(row));rows.push(row);
}
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/88de5e08-5e27-4576-83a2-360beed46142?category=debugging&task=debugging');
await page.waitForFunction(()=>!!document.querySelector('nav button')&&document.body.textContent.includes('调试执行情况'));
await page.evaluate(()=>[...document.querySelectorAll('nav button')].find(n=>n.textContent.includes('客户评价')).click());
const debug=await page.evaluate(()=>({waiting:document.body.textContent.includes('提交回单后，生成客户评价二维码'),hasQr:!!document.querySelector('img[alt="调试客户评价二维码"]')}));
await fs.writeFile(dir+'/production-dom.json',JSON.stringify({rows,debug,productionSubmissions:0,clipboardWriteAttempted:false},null,2));console.log({rows,debug});
