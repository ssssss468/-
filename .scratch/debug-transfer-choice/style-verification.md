# 调试转派弹窗样式调整

2026-12-17。弹窗宽度560px，标题20px，正文14px，中文无衬线字体。内部/外部单选采用整块点击卡片及蓝色选中态，窄屏单列，外部说明浅底显示，固定底部44px以上操作按钮。仅作用于该弹窗。原必选、选人、版本、提交与推送规则保持。

实际React隔离浏览器在320/390/1440宽度、内外两个分支共6组检查通过，无溢出，标题字号与选人显隐正确。4项组件/原因回归、客户端类型、改动Oxlint、Stylelint及Vite生产构建通过。未生产转派、发通知，真机未验。
2026-12-17 调试转派弹窗样式正式上线。release7720243701977664750 finished @996177d5a5547440faff5aa7ee0a283fc773b8ca，error_logs=[]。560px弹窗、20px标题/14px正文及中文无衬线字体、内外部整块单选卡片和蓝色选中态，手机单列、浅底说明及44px操作按钮。原流程保持。6组实际React宽度/状态、4项组件回归、客户端类型/Oxlint/Stylelint/Vite通过。主应用和员工入口新版JS及正式样式HTTP200通过。未生产转派或发通知，真机未验。证据ais-debug-transfer-choice/aiservice-src/.scratch/debug-transfer-choice/style-verification.md。
