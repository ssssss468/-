import type { BusinessRecord } from '../../../../shared/api.interface';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { display } from './RecordEditor';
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
                  '我方责任口径',
                  '服务开始日期',
                  '服务结束日期',
                  '实际执行方式',
                  '执行服务商',
                ].map((field) => (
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
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
