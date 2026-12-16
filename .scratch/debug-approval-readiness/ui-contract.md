# 页面与共享契约

页面票采用pending_debug_approval，中文“待审批及编码回填”。

DebuggingDocument新增可选readiness字段，结构为 `{ready: boolean; reasons: string[]; preserved?: boolean}`。服务端可通过结构兼容返回更多字段；ready=false且preserved不为true时禁止新现场执行。preserved=true表示已开始历史事实保留，不因新门槛锁定已开始任务。

预约、查看和子系统关联仍按服务端canEdit与原权限规则可用。页面不能独立推断授权成功。后台未返回readiness的旧响应维持旧契约兼容，但pending_debug_approval状态本身须显示等待且阻止开始执行。

UI负责shared和client，后端负责server。后端协调服务应在调试文档返回readiness字段，外部失败原因放reasons逐项展示。
