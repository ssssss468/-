# 预期施工时间空态提示

Status: ready-for-agent
Execution: released (release7719743035894057936 finished @dd252ee)

2026-12-16用户要求预期施工开始/结束时间空态显示“请选择时间”，并同步其他出现相同可录入字段的页面。

检索结论：可录入字段只有两处——PC交付新建弹窗与H5新建页。项目关联详情、服务商指派详情、PC/H5工单详情及列表卡片均为已有值展示，无空态输入，不改。其他datetime-local控件属于不同业务字段，不在本轮“这几个字段”范围。

实现：datetime-local原生placeholder不可稳定展示，PC用相对容器空值覆盖层，H5用datetime-input包装、空态class控制提示并同步input/reset。填值后提示隐藏，日历按钮仍可点，aria-hidden不新增重复朗读。不改变required、时间格式转换、提交校验、合同上下文或其他字段。

基准：origin/sprint/default @564daf3；release7719740595681578259 finished @806d234。
