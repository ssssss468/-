const fs = require('node:fs');

const path = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
const before = '<section id="datetime-placeholder-20261216"><h2>预期施工时间空态提示（2026-12-16）</h2><p>PC交付新建与H5新建的预期施工开始/结束时间空态统一显示“请选择时间”。提示用空值覆盖层，填值后隐藏；不改变datetime-local格式转换、必填校验、日历按钮或提交规则。相关详情与列表只展示已有值，不加空态提示。</p><p>PC交付新建与H5新建共用同一字段语义；两个入口均显示“请选择时间”。项目关联详情、服务商指派详情、PC/H5工单详情及列表卡片为已有值展示，不显示空态提示。release7719743035894057936 finished @dd252ee；本地总基线v3.43为唯一依据。</p></section>';
const after = '<section id="datetime-placeholder-20261216"><h2>预期施工时间空态提示（2026-12-16）</h2><p>PC交付新建与H5新建的预期施工开始/结束时间空态统一显示“请选择时间”。提示用空值覆盖层，填值后隐藏；不改变datetime-local格式转换、必填校验、日历按钮或提交规则。相关详情与列表只展示已有值，不加空态提示。PC空态覆盖层已改为不透明，非聚焦只显示“请选择时间”；聚焦后隐藏并露出原生日期分段，避免和原生格式提示叠字。</p><p>PC交付新建与H5新建共用同一字段语义；两个入口均显示“请选择时间”。项目关联详情、服务商指派详情、PC/H5工单详情及列表卡片为已有值展示，不显示空态提示。release7719743035894057936 finished @dd252ee；release7719797987274312977 finished @4eeff17为叠字修复。本地总基线v3.69为唯一依据。</p></section>';
const html = fs.readFileSync(path, 'utf8');
if (!html.includes(before)) {
  throw new Error('datetime placeholder section not found');
}
fs.writeFileSync(path, html.replace(before, after), 'utf8');
console.log('external flow html updated');
