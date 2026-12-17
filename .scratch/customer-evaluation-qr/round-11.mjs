import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-customer-rating-qr/aiservice-src/.scratch/customer-evaluation-qr';
const task=await useTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
await page.evaluate(()=>[...document.querySelectorAll('nav[aria-label="施工服务进度"] button')].find(n=>n.textContent.includes('客户评价')).click());
await page.waitForFunction(()=>!!document.querySelector('img[alt="施工客户评价二维码"]')?.naturalWidth);
const rows=[];
for(const width of [1440,390,320]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
 const row=await page.evaluate(()=>{const image=document.querySelector('img[alt="施工客户评价二维码"]'),r=image.getBoundingClientRect(),history=document.querySelector('[aria-label="施工暂存历史"]');return {viewport:innerWidth,image:{left:r.left,right:r.right,width:r.width},copyButton:[...document.querySelectorAll('button')].some(n=>n.textContent.includes('复制二维码')),beforeHistory:!!(image.compareDocumentPosition(history)&Node.DOCUMENT_POSITION_FOLLOWING)};});
 if(!row.copyButton||!row.beforeHistory||row.image.left<0||row.image.right>width)throw Error(JSON.stringify(row));rows.push(row);
}
await fs.writeFile(dir+'/production-dom.json',JSON.stringify({at:new Date().toISOString(),route:'PC工单轨迹共用执行组件',rows,mobileEmployeeLoginRequired:true,productionSubmissions:0,clipboardWriteAttempted:false},null,2));console.log(rows);
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
