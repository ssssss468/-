import type { ReactNode } from 'react';
import type { BusinessRecord } from '../../../../shared/api.interface';

interface Props {
  rows: BusinessRecord[];
  renderCard: (row: BusinessRecord) => ReactNode;
}

export default function ProjectRelationGroups({ rows, renderCard }: Props) {
  const active: BusinessRecord[] = rows.filter(
    (row: BusinessRecord) => row.effectiveStatus === '当前有效',
  );
  const pending: BusinessRecord[] = rows.filter(
    (row: BusinessRecord) =>
      !row.effectiveStatus ||
      row.effectiveStatus === '待核实' ||
      row.effectiveStatus === '日期异常',
  );
  const other: BusinessRecord[] = rows.filter(
    (row: BusinessRecord) => !active.includes(row) && !pending.includes(row),
  );
  return (
    <div className="project-relation-groups">
      <section className="relation-group" aria-label="当前有效关系">
        <div className="relation-group-heading">
          <h3>当前有效</h3>
          <span>{active.length}</span>
        </div>
        {active.length ? (
          active.map(renderCard)
        ) : (
          <p className="relation-group-empty">暂无当前有效关系</p>
        )}
      </section>
      <section className="relation-group pending-group" aria-label="待核实关系">
        <div className="relation-group-heading">
          <h3>待核实</h3>
          <span>{pending.length}</span>
        </div>
        {pending.length ? (
          pending.map(renderCard)
        ) : (
          <p className="relation-group-empty">暂无待核实关系</p>
        )}
      </section>
      {other.length > 0 && (
        <details className="other-relations">
          <summary>其他关系（{other.length}）</summary>
          {other.map(renderCard)}
        </details>
      )}
    </div>
  );
}
