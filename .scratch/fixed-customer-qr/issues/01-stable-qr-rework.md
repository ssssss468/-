# 01 固定调试客户二维码并复验打回闭环

Status: ready-for-agent
Execution: released-isolated-verified
Blocked by: None

- [x] 首次生成后令牌固定，退回及再次回单不换码。
- [x] 退回清除本轮回单、客户确认和完成标记，保留历史。
- [x] 同码在退回期间可读但禁止提前确认，重提后可再次确认。
- [x] 无效令牌拒绝，重复确认幂等，审核通过后仍可查看。
- [x] release7719704990496296229 finished @c54cfed，生产只读回查。真实客户扫码仍待验。
