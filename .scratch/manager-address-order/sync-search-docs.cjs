const fs = require('node:fs');

const externalPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
const external = fs.readFileSync(externalPath, 'utf8');
if (external.includes('id="assist-search-select-20261216"')) throw new Error('外部说明已有本任务');

const section = '<section id="assist-search-select-20261216" data-group="交付执行" data-endpoint="H5端"><h2>协助调试服务商下拉搜索（本地待发布）</h2><p>群卡独立派单页和PC/H5共用调试派单面板的协助调试服务商统一改为可搜索下拉。打开显示启用中人员，输入姓名本地过滤；选中后回显、关闭弹层，再按原提交、版本、权限和通知逻辑回填工单。</p><p>本地候选尚未提交或发布。客户端类型、变更文件Oxlint及隔离真实React DOM 8项通过；生产人员目录、真实群卡、实际回填和个人通知收卡未验收。</p></section>';
const next = external.replace('</main>', section + '</main>');
if (next === external) throw new Error('外部说明main结束标记缺失');
if (fs.readFileSync(externalPath, 'utf8') !== external) throw new Error('外部说明被并发更新，请重试');
fs.writeFileSync(externalPath, next);
console.log({ externalUpdated: true, id: 'assist-search-select-20261216' });
