// Local mobile browser regression. Requires playwright-core and a Chromium browser.
// Override the browser executable with APPOINTMENT_BROWSER when needed.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { build } = require('vite');
const root = path.resolve(__dirname, '..');

// Exercise both real panels. Replace only the HTTP/SDK boundary and unrelated location, media and QR modules.
const entry = `
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Construction from '@client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';
import Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import { constructionStateSchema } from '@shared/delivery-source/construction-execution';
import { debuggingState } from '@shared/delivery-source/debugging-execution';
import '@client/src/index.css';
const scene = new URLSearchParams(location.search).get('scene');
const doc = scene === 'construction'
  ? {ticketId:'demo',revision:0,state:constructionStateSchema.parse({}),appointmentAt:null,requirements:[],requirementsReady:true}
  : {ticketId:'demo',revision:0,state:debuggingState.parse({}),status:'pending_debugging',canEdit:true,fields:{debugMode:scene,source:{acceptanceRequirement:'online'},values:{subsystemIds:['a']},subsystems:[],surveyAttachments:[]}};
window.doc = JSON.parse(localStorage.getItem(scene) || 'null') || doc;
window.posts = [];
window.reads = 0;
window.api = async (data) => {
  if (!data) {
    window.reads++;
    if (window.mode==='unreachable') throw Error('offline');
    return {data:structuredClone(window.doc)};
  }
  window.posts.push(data);
  if(data.action!=='appointment')throw Error('unexpected command');
  await new Promise(resolve=>setTimeout(resolve,120));
  if(window.mode==='fail'||window.mode==='unreachable')throw Error('unavailable');
  if(window.mode==='conflict'){
    window.doc.revision++;
    throw Error('conflict');
  }
  if(data.revision!==window.doc.revision) throw Error('stale');
  window.doc.revision++;
  (scene==='construction'?window.doc:window.doc.state).appointmentAt=data.appointmentAt;
  localStorage.setItem(scene,JSON.stringify(window.doc));
  if(window.mode==='timeout')throw Error('response lost');
  return {data:structuredClone(window.doc)};
};
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={new QueryClient()}>
    {scene==='construction'?<Construction ticket={{id:'demo',currentNode:'construction',status:'pending_construction'}}/>:<Debugging ticketId="demo"/>}
  </QueryClientProvider>);
`;
async function bundle() {
  const result = await build({
    root, configFile:false, logLevel:'error', publicDir:false,
    resolve:{alias:{'@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},
    plugins:[{
      name:'appointment-fixture',enforce:'pre',
      resolveId(name) {
        if(name==='appointment.tsx')return path.join(root,name);
        if((name.startsWith('@lark-apaas/') && !name.endsWith('.css')) || /\/(?:TicketAttachment|amap-checkin|ui\/image)$/.test(name) || name==='qrcode')return '\0boundary';
      },
      load(id) {
        if(id===path.join(root,'appointment.tsx'))return entry;
        if(id==='\0boundary')return `
          export const axiosForBackend=Object.assign(({data})=>window.api(data),{get:url=>url?.includes('subsystem-association')?Promise.resolve({data:{ticketId:'demo',revision:0,canEdit:true,selected:[],items:[],hasMore:false}}):window.api(),post:(_,data)=>window.api(data)});
          export const resolveAppUrl=x=>x,getDataloom=()=>{},getDefaultBucketId=()=>{},TicketAttachment=()=>null,Image=()=>null,locateForCheckin=async()=>({address:'测试地址',longitude:113,latitude:23});
          export default ()=>null;
        `;
      },
    }],
    build:{write:false,cssCodeSplit:false,rollupOptions:{input:'appointment.tsx',output:{codeSplitting:false}}},
  });
  return {js:result.output.find(f=>f.isEntry).code,css:result.output.find(f=>f.fileName.endsWith('.css')).source};
}

(async()=>{
  const {js,css} = await bundle();
  const browser = await chromium.launch({headless:true,executablePath:process.env.APPOINTMENT_BROWSER});
  try {
    const page=await browser.newPage({viewport:{width:375,height:700},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai'});
    page.setDefaultTimeout(8000);
    page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,200));});
    page.on('pageerror',error=>console.error(error.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='appointment.test')return route.abort();
      if(url.pathname==='/app.js')return route.fulfill({body:js,contentType:'application/javascript'});
      if(url.pathname==='/styles.css')return route.fulfill({body:css,contentType:'text/css'});
      return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>'});
    });
    const button=name=>page.getByRole('button',{name});
    const row=button(/选择日期和时间|修改/);
    const mode=value=>page.evaluate(value=>window.mode=value,value);
    const posts=()=>page.evaluate(()=>window.posts.length);
    const screenshot=async label=>{if(process.env.APPOINTMENT_SCREENSHOTS)await page.screenshot({path:path.join(process.env.APPOINTMENT_SCREENSHOTS,label+'.png')});};
    async function choose(hour,minute) {
      await row.tap();
      await page.getByLabel('小时').selectOption(hour);
      await page.getByLabel('分钟').selectOption(minute);
    }
    for(const scene of ['construction','onsite','remote']) {
      await page.goto('http://appointment.test/?scene='+scene);
      if(scene==='remote'){
        await button(/现场核查/).first().tap();
        await page.getByLabel(/设备清单是否一致/).selectOption('一致');
        await button(/预约上门/).tap();
      }
      await choose('09','30');
      await screenshot(scene+'-picker');
      assert(await page.getByRole('dialog').evaluate(dialog=>dialog.scrollWidth<=dialog.clientWidth));
      await button('取消').tap();
      assert.equal(await posts(),0);
      await choose('09','30');
      assert.equal(await posts(),0);
      await button('确定').tap();
      await page.getByText('预约已保存').waitFor();
      assert.equal(await posts(),1);
      await screenshot(scene+'-saved');
      await row.tap();
      assert.equal(await page.getByLabel('小时').inputValue(),'09');
      await button('确定').tap();
      assert.equal(await posts(),1);
      if(scene==='remote'){
        await button(/现场核查/).first().tap();
        assert.equal(await page.getByLabel(/设备清单是否一致/).inputValue(),'一致');
        await button(/预约上门/).tap();
      }
      await page.context().setOffline(true);
      await choose('10','12');
      await button('确定').tap();
      await page.getByText(/网络未连接/).waitFor();
      await page.context().setOffline(false);
      await choose('11','15');
      assert.equal(await posts(),1);
      await page.locator('button[data-day]:not([data-selected-single="true"])').first().tap();
      await button('确定').tap();
      await page.getByText('预约已保存').waitFor();
      assert.equal(await posts(),2);
      const times=await page.evaluate(()=>window.posts.map(x=>new Date(x.appointmentAt).toLocaleDateString()));
      assert.notEqual(times[0],times[1]);
      await page.setViewportSize({width:636,height:489});
      await mode('fail');
      await choose('14','03');
      await button('确定').tap();
      await button('重试保存').waitFor();
      await screenshot(scene+'-failed');
      assert.match(await row.innerText(),/11:15/);
      await mode('normal');
      await button('重试保存').tap();
      await page.getByText('预约已保存').waitFor();
      assert.equal(await posts(),4);
      await mode('timeout');
      await choose('17','24');
      await button('确定').tap();
      await page.getByText('预约已保存').waitFor();
      assert.match(await row.innerText(),/17:24/);
      assert.equal(await posts(),5);
      await mode('unreachable');
      await choose('15','00');
      await button('确定').tap();
      await button('核对保存结果').waitFor();
      await mode('normal');
      await button('核对保存结果').tap();
      await button('重试保存').waitFor();
      assert.equal(await posts(),6);
      await mode('conflict');
      await choose('13','08');
      await button('确定').tap();
      await page.getByText(/核对最新时间/).waitFor();
      assert.equal(await button('重试保存').count(),0);
      assert.equal(await posts(),7);
      await page.reload();
      await button(/预约上门/).first().tap();
      await page.getByText('预约已保存').waitFor();
      assert.match(await row.innerText(),/17:24/);
      assert.equal(await posts(),0);
      await button(/下一步/).tap();
      await row.waitFor({state:'hidden'});
      await page.setViewportSize({width:375,height:700});
      await page.evaluate(scene=>{
        const old=JSON.parse(localStorage.getItem(scene));
        if(scene==='construction')old.state.signIn={time:'now',address:'测试地址',longitude:113,latitude:23};
        else if(scene==='remote')old.canEdit=false;
        else old.state.receiptAt=new Date().toISOString();
        localStorage.setItem(scene,JSON.stringify(old));
      },scene);
      await page.reload();
      await button(/预约上门/).first().tap();
      await page.locator('p:visible').filter({hasText:/不能修改|当前仅可查看/}).first().waitFor();
      assert.equal(await row.count(),0);
      assert.equal(await posts(),0);
      console.log('PASS',scene,'cancel, confirm, same value, cross-day, retry, timeout, offline readback, conflict, reload, next, lock');
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
