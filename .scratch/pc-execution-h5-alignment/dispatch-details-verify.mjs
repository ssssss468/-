const name = 'production candidate pc execution verification';
const existing = (await listTaskSpaces()).find(space => space.name === name);
const task = existing ? await useTaskSpace(name) : await createTaskSpace(name);
const page = task.page('p1');
const results = [];

function check(name, passed, detail = '') {
  results.push({ name, passed, detail });
  if (!passed) throw new Error(`${name}: ${detail}`);
}

const state = () => page.evaluate(() => ({
  text: document.body.innerText,
  gets: window.fixture.gets,
  posts: window.fixture.posts,
  assist: window.assist,
  transfer: window.transfer,
  submitDisabled: [...document.querySelectorAll('button')].some(button => button.textContent?.includes('提交协助调试服务商') && button.disabled),
}));

await page.goto('http://127.0.0.1:5199/?scenario=ok&run=1');
await page.waitForFunction(() => document.body.innerText.includes('调试服务商：张调试'), undefined, { timeout: 10000 });
let current = await state();
check('info tab mounts dispatch panel', current.text.includes('工单信息') && current.text.includes('调试服务商派单'));
check('open performs reads only', current.posts.length === 0 && current.gets.some(url => url.includes('/assist-debug')) && current.gets.some(url => url.includes('/transfer')), JSON.stringify({ gets: current.gets, posts: current.posts }));

await page.click('text=工单轨迹与进度');
await page.waitForFunction(() => document.body.innerText.includes('交付执行记录'), undefined, { timeout: 10000 });
current = await state();
check('execution tab hides dispatch controls', !current.text.includes('调试服务商派单') && !current.text.includes('协助调试服务商') && !current.text.includes('补发调试通知') && !current.text.includes('新的内部调试服务商'));

await page.click('text=工单信息');
await page.waitForFunction(() => document.body.innerText.includes('调试服务商派单'), undefined, { timeout: 10000 });
current = await state();
check('tab switching performs no writes', current.posts.length === 0, JSON.stringify(current.posts));

await page.selectOption('select[aria-label="协助调试服务商"]', { label: '李协助' });
await page.click('text=提交协助调试服务商');
await page.waitForFunction(() => window.assist.assistDebugStaffName === '李协助', undefined, { timeout: 10000 });
current = await state();
check('assist submission writes once and reads back', current.posts.length === 1 && current.posts[0].url.includes('/assist-debug') && current.assist.revision === 4, JSON.stringify(current.posts));
check('duplicate submit is disabled', current.submitDisabled);

await page.click('text=补发调试通知');
await page.waitForFunction(() => window.fixture.posts.length === 2, undefined, { timeout: 10000 });
current = await state();
check('notify endpoint unchanged', current.posts[1].url.includes('/reassign-notify') && current.posts[1].body && Object.keys(current.posts[1].body).length === 0, JSON.stringify(current.posts[1]));

await page.click('loc=role:combobox[name="新的内部调试服务商"]');
await page.waitForFunction(() => document.body.innerText.includes('王内部'), undefined, { timeout: 10000 });
await page.click('text=王内部');
await page.click('text=确认内部转派并推送');
await page.waitForFunction(() => window.assist.debugStaffName === '王内部', undefined, { timeout: 10000 });
current = await state();
check('internal transfer posts staff and revision', current.posts[2].url.includes('/transfer/internal') && current.posts[2].body.staffId === 'debug-c' && current.posts[2].body.revision === 4, JSON.stringify(current.posts[2]));

await page.click('text=外部转派');
await page.waitForFunction(() => document.body.innerText.includes('确认发送'), undefined, { timeout: 10000 });
await page.click('text=确认发送');
await page.waitForFunction(() => window.transfer.externalState === 'pending', undefined, { timeout: 10000 });
current = await state();
check('external transfer endpoint unchanged', current.posts[3].url.includes('/transfer/external'), JSON.stringify(current.posts[3]));

await page.goto('http://127.0.0.1:5199/?scenario=readonly&run=1');
await page.waitForFunction(() => document.body.innerText.includes('调试服务商：张调试'), undefined, { timeout: 10000 });
current = await state();
check('no permission remains read-only', current.posts.length === 0 && !current.text.includes('提交协助调试服务商') && !current.text.includes('补发调试通知') && !current.text.includes('新的内部调试服务商') && !current.text.includes('外部转派'), JSON.stringify({ gets: current.gets, posts: current.posts }));

await page.goto('http://127.0.0.1:5199/?scenario=ok&run=2');
await page.waitForFunction(() => document.body.innerText.includes('调试服务商派单'), undefined, { timeout: 10000 });
await page.evaluate(() => { window.fixture.failAssistReads = 1; window.cache.invalidateQueries({ queryKey: ['debugging-assist', 'fixture-ticket'] }); });
await page.waitForFunction(() => document.body.innerText.includes('调试服务商信息读取失败') && document.body.innerText.includes('重试读取'), undefined, { timeout: 10000 });
await page.click('text=重试读取');
await page.waitForFunction(() => document.body.innerText.includes('调试服务商：张调试'), undefined, { timeout: 10000 });
current = await state();
check('failed read retry restores panel', current.posts.length === 0 && current.gets.filter(url => url.includes('/assist-debug')).length >= 2, JSON.stringify(current.gets));

console.log(JSON.stringify({ results }, null, 2));
