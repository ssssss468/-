import type { BusinessRecord } from '../../../../shared/api.interface';
import { display } from './RecordEditor';

export default function DispatchOwner({
  record,
  showSource = true,
}: {
  record: BusinessRecord;
  showSource?: boolean;
}) {
  const name: string = display(record, '默认接单负责人');
  const assigned: boolean = name !== '—';
  return (
    <span className="dispatch-owner">
      <strong>{assigned ? name : '待配置'}</strong>
      {showSource && (
        <small>
          {assigned
            ? display(record, '接单负责人来源') === '—'
              ? '项目指定'
              : display(record, '接单负责人来源')
            : display(record, '接单责任归属') === '服务商负责'
              ? '服务商负责人待指定'
              : display(record, '接单责任归属') === '我方网格负责'
                ? '网格或人员待配置'
                : '接单责任归属待核实'}
        </small>
      )}
    </span>
  );
}
