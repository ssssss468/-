import type { BusinessRecord } from '@shared/api.interface';
import { display } from './RecordEditor';

export default function DispatchOwner({
  record,
  showSource = true,
}: {
  record: BusinessRecord;
  showSource?: boolean;
}) {
  const name: string = display(record, '实际接单负责人');
  const assigned: boolean = name !== '—';
  return (
    <span className="dispatch-owner">
      <strong>{assigned ? name : '待配置'}</strong>
      {showSource && (
        <small>
          {assigned ? display(record, '接单负责人来源') : record.values['接单配置说明'] ? String(record.values['接单配置说明']) : display(record, '项目指定接单负责人') !== '—'
            ? '指定人员待核实' : '网格或人员待配置'}
        </small>
      )}
    </span>
  );
}
