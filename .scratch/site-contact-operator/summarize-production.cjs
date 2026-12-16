const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));
const release = read('release.json').data;
const pc = read('production-pc.json');
const h5 = read('production-h5.json');
const sharedViews = read('production-shared-views.json');
const debugging = read('production-debugging.json');
const online = read('online-sync.json');

assert.equal(release.status, 'finished');
assert.deepEqual(release.error_logs, []);
for (const evidence of [pc.create, pc.detail, h5.create, h5.detail, sharedViews.provider, sharedViews.association, debugging]) {
  assert.equal(evidence.pass, true);
  assert.equal(evidence.releaseMatches, true);
}
assert.equal(debugging.saveDisabled, true);
assert.equal(debugging.businessWrites, 0);

const result = {
  at: new Date().toISOString(),
  release,
  application: 'app_17jva2s4uvj',
  checks: [
    { name: 'PC新建现场联系人及无运营方输入', pass: pc.create.pass },
    { name: 'PC详情联系人、联系方式及运营方同源回显', pass: pc.detail.pass },
    { name: '服务商查看工单同源回显', pass: sharedViews.provider.pass },
    { name: '项目关联页同源回显', pass: sharedViews.association.pass },
    { name: 'H5新建现场联系人及无运营方输入', pass: h5.create.pass },
    { name: 'H5完整资料同源回显', pass: h5.detail.pass },
    { name: 'SC-202612-064当前调试人运营方填写入口及原值', pass: debugging.pass },
  ],
  sample: {
    ticketNo: 'SC-202612-064',
    ticketId: '9f31c945-27e0-4de1-830e-d783c2b7fd72',
    revision: debugging.api.revision,
    taskStatus: debugging.api.taskStatus,
    canEdit: debugging.api.canEdit,
    operatorInfo: debugging.api.operatorInfo,
    inputMatchesApi: debugging.inputValue === debugging.api.operatorInfo,
    saveDisabledWithoutModification: debugging.saveDisabled,
  },
  browserTaskSpaceFinished: true,
  businessWrites: 0,
  onlineBaseline: online,
  boundaries: [
    '生产仅做页面和GET只读验收，没有创建工单或保存运营方。',
    '保存、冲突、越权拒绝、刷新重开和PC/H5创建成功链由隔离真实组件与服务HTTP验证。',
    '真实多账号接力、生产保存和真机操作未在本轮实测。',
    'WorkBuddy在线基线跳转登录，未同步。',
  ],
};
fs.writeFileSync(path.join(__dirname, 'production.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({
  checks: result.checks,
  sample: result.sample,
  businessWrites: 0,
  onlineBaselineSynced: online.synced,
}, null, 2));
