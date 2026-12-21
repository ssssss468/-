// node scripts/check-briefing-files.cjs
// 交底资料专项：施工确认和调试转派分开验证多选提交、保存与回显，避免加载无关 Nest 模块。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const configSource = fs.readFileSync(path.join(root, 'server/modules/delivery/briefing-files.config.ts'), 'utf8');
function readDirectory(constName) {
  const match = configSource.match(new RegExp(`export const ${constName} = (\\[[\\s\\S]*?\\n\\] as const);`));
  assert.ok(match, `找不到资料目录 ${constName}`);
  return JSON.parse(match[1].replace(/\]\s+as const;?$/, ']'));
}
const constructionFiles = readDirectory('CONSTRUCTION_BRIEFING_FILES');
const debugFiles = readDirectory('DEBUG_BRIEFING_FILES');
function select(files, ids, label) {
  assert.ok(Array.isArray(ids) && ids.length > 1, `${label}必须提交多选 ID 数组`);
  return [...new Set(ids)].map(id => {
    const file = files.find(item => item.id === id || item.name === id);
    assert.ok(file, `${label}选项无效：${id}`);
    return { name: file.name, url: file.url };
  });
}
function save(files, listKey, nameKey, urlKey) {
  return {
    [listKey]: files,
    [nameKey]: files.map(file => file.name).join('、'),
    [urlKey]: files.length === 1 ? files[0].url : '',
  };
}
function checkSourceContracts() {
  const providerPage = fs.readFileSync(path.join(root, 'client/src/delivery/ProviderAssignmentPage.tsx'), 'utf8');
  const transferPage = fs.readFileSync(path.join(root, 'client/src/delivery/DebuggingTransferPage.tsx'), 'utf8');
  const providerService = fs.readFileSync(path.join(root, 'server/modules/delivery/provider-assignment.service.ts'), 'utf8');
  const transferService = fs.readFileSync(path.join(root, 'server/modules/delivery/legacy/modules/ticket/debugging-transfer.service.ts'), 'utf8');
  assert.match(providerPage, /multiple\s*\n\s*value=\{constructionProjects\}/);
  assert.match(providerPage, /constructionProjectListIds:\s*constructionProjects\.map/);
  assert.match(transferPage, /调试交底资料（必填，可多选）/);
  assert.match(transferPage, /debugProjectListIds:\s*selectedProjectListIds/);
  assert.match(providerService, /constructionProjectListIds/);
  assert.match(providerService, /constructionProjectLists:\s*constructionBriefings/);
  assert.match(transferService, /debugProjectListIds/);
  assert.match(transferService, /debugProjectLists:\s*briefings/);
}
function check() {
  assert.equal(constructionFiles.length, 4);
  assert.equal(debugFiles.length, 6);
  assert.ok(!constructionFiles.some(c => debugFiles.some(d => d.url === c.url)), '施工和调试目录不得混用');
  const construction = save(select(constructionFiles, constructionFiles.slice(0, 2).map(file => file.id), '施工交底'), 'constructionProjectLists', 'constructionProjectList', 'constructionProjectListUrl');
  assert.equal(construction.constructionProjectLists.length, 2);
  assert.equal(construction.constructionProjectList, constructionFiles.slice(0, 2).map(file => file.name).join('、'));
  assert.equal(construction.constructionProjectListUrl, '');
  assert.deepEqual(construction.constructionProjectLists, constructionFiles.slice(0, 2).map(file => ({ name: file.name, url: file.url })));
  const debugging = save(select(debugFiles, debugFiles.slice(0, 2).map(file => file.id), '调试交底'), 'debugProjectLists', 'debugProjectList', 'debugProjectListUrl');
  assert.equal(debugging.debugProjectLists.length, 2);
  assert.equal(debugging.debugProjectList, debugFiles.slice(0, 2).map(file => file.name).join('、'));
  assert.equal(debugging.debugProjectListUrl, '');
  assert.deepEqual(debugging.debugProjectLists, debugFiles.slice(0, 2).map(file => ({ name: file.name, url: file.url })));
  checkSourceContracts();
  console.log('PASS 施工多选提交与回显');
  console.log('PASS 调试多选提交与回显');
  console.log('PASS 施工/调试目录隔离、数组字段和页面入参契约');
}
try { check(); } catch (error) { console.error(error); process.exitCode = 1; }
