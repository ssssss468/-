import type { BusinessRecord } from '@shared/api.interface';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { display } from './RecordEditor';
function snapshotText(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return value;
    const labels: Record<string, string> = { contractNo: '合同号', version: '条款版本', type: '责任类型',
      trigger: '起算事件', startBasis: '起算依据', periodMonths: '服务周期（月）', fixedStart: '约定开始日期',
      fixedEnd: '约定结束日期', scope: '覆盖范围', evidence: '条款依据', package: '服务包型',
      serviceMode: '服务方式', feeBoundary: '费用边界' };
    return Object.entries(parsed).filter(([key, v]) => labels[key] && v !== undefined && v !== '')
      .map(([key, v]) => `${labels[key]}：${String(v)}`).join('\n') || value;
  } catch { return value; }
}
export default function ResponsibilityDetail({
  selected,
  onClose,
}: {
  selected: BusinessRecord | null;
  onClose: () => void;
}) {
  return (
    <>
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) onClose();
          }}
        >
          <DialogContent className="business-dialog responsibility-dialog">
            <DialogHeader>
              <DialogTitle>
                {display(selected, '责任类型')} ·{' '}
                {display(selected, '服务责任编号')}
              </DialogTitle>
              <DialogDescription className="sr-only">
                服务责任详情
              </DialogDescription>
            </DialogHeader>
            <div className="responsibility-detail-body">
              <dl className="details-grid">
                {[
                  '责任状态',
                  '资料核实状态',
                  '合同号',
                  '合同服务条款',
                  '条款版本',
                  '记录来源',
                  '批次号',
                  '触发类型',
                  '触发日期',
                  '服务包型',
                  '服务方式',
                  '我方责任口径',
                  '服务开始日期',
                  '服务结束日期',
                  '实际执行方式',
                  '执行服务商',
                ].filter((field) => selected.values[field] || selected.labels[field]?.length).map((field) => (
                  <div key={field}>
                    <dt>{field}</dt>
                    <dd>{display(selected, field)}</dd>
                  </div>
                ))}
              </dl>
              {[
                '覆盖范围说明',
                '包含服务',
                '不包含事项',
                '费用边界',
                '服务要求',
                '周期服务要求',
                '起算规则',
                '起算事件及凭据',
                '来源系统',
                '来源事件ID',
                '条款依据',
                '终止日期',
                '终止依据',
                '到期衔接状态',
              ].map((field) => (
                <div className="responsibility-detail-field" key={field}>
                  <h3>{field}</h3>
                  <p>{display(selected, field)}</p>
                </div>
              ))}
              {selected.values['条款快照'] && <details className="responsibility-detail-field">
                <summary>生成时的条款约定</summary>
                <p className="whitespace-pre-wrap">{snapshotText(selected.values['条款快照'])}</p>
              </details>}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
