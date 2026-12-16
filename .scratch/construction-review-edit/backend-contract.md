# 审核编辑后端契约

reviewInfo保留execution.state.review作为当前结果，新增reviewMode: initial/amend/unavailable、canChangeResult:boolean、reviewBlockReason:string；canReview表示当前审核结果可保存（包括已审核后的备注更正），不等同于可改变结论。

execution.state.reviewHistory数组每项：submittedAt、changedAt、operator、previous（旧review或null）、next（新review）。review字段仍为result/reason/reviewer/at。所有既有数据默认reviewHistory=[]。同结果同原因请求不追加历史、不增加版本、不重新流转或通知。

后续办理/客户确认后可同结论更正原因，不能改相反结论；页面可保留当前选项和保存按钮，并根据canChangeResult禁用相反选项、显示reviewBlockReason。064已通过进入调试但尚未办理，允许更改结论；不得只因离开construction就一律锁死。
