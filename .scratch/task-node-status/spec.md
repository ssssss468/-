# 三类任务节点状态与施工排版

Status: ready-for-agent
Execution: released (release7719733540274982148 finished @46af6e1)

用户要求：施工、验收、调试任务下每个节点显示参考截图中的“已完成/未完成”，并调整施工多节点排版。

影响：ConstructionExecutionPanel、DebuggingExecutionPanel、AcceptanceExecutionPanel、mobile.css；PC复用面板同时增加文字状态。施工改三列卡片，按原顺序横向读完一行再进入下一行，最多六节点两行。调试保留横滑，增加独立状态行。验收当前只有资料提交一个业务节点，不制造上传、备注等虚拟流程节点。

完成依据：沿用持久化事实。施工预约看appointmentAt，签到看有效签到，三个影像节点看submittedAt，客户验收看customerReceivedAt；影像上传/暂存不冒充正式完成，提示说明提交后标记。调试预约看appointmentAt，签到看已有到访记录（修复签退后签到反变未完成），三个服务任务看state.done，客户评价看customerAt，暂存签退看最新到访outAt，回程看returnPunch。验收看state=complete。选中态为蓝色、完成文字为绿色、未完成文字为中性灰，彼此独立。远程调试不新增现场专用节点，无需客户施工不显示客户验收。

不变更：状态机、接口、提交校验、权限、清单和附件要求；未保存内容不驱动状态。退回时以服务端当前轮清理后的状态显示。

检查：双端类型、样式及源码lint、构建和两个仓库门禁；实际React组件隔离HTTP页面用DOM点击，在320/375/430宽度核查文字、顺序、三列、无页面溢出、选中与完成独立、现场/远程/只读/已完成与未完成状态。隔离页面结果不称生产真实业务验收。

上线基准：origin/sprint/default @5236775；最新finished release7719715010415840288 @a4e8c3b。并发增量发布前重新fetch并合入。
