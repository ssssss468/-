const fs=require('node:fs');
const dir=__dirname;
const verification='# 施工调试客户评价二维码位置修正\n\n2026-12-18。基线01a97015；修复施工合并时丢失的节点内 `{stage === customer ? qrBlock : null}`。调试入口调整已由正式2be4b90/最新版本包含，无需重复代码。\n\n隔离真实组件16组通过：施工/调试待评价、已评价、只读，320/390/1440布局，PNG复制成功、拒绝与不支持保存回退；无token施工自动生成且无业务写入，调试未回单保留等待文案。双端类型、改动文件Oxlint、Stylelint、子系统来源、调试节点交互、提交后再编辑2/2、Vite6465通过。\n\n发布：release7720327469303598345 finished @8ee1111c9a3bc46c62c176c48f14d59240afe419，error_logs=[]。合并最新sprint/default后复跑专项和构建。正式页面只读回查：已登录施工工单客户评价节点二维码和复制按钮320/390/1440通过，新版JS命中图片剪贴板与保存回退；生产读取revision不变。生产业务写入、通知、剪贴板操作0；真实手机原生剪贴板和真机未验。\n';
fs.writeFileSync(dir+'/verification-current.md',verification);
fs.writeFileSync(dir+'/release-current.json',JSON.stringify({release_id:'7720327469303598345',commit_id:'8ee1111c9a3bc46c62c176c48f14d59240afe419',status:'finished',error_logs:[]},null,2));
console.log('证据已写入');
