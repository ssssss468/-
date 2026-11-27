import type { ReactNode } from 'react';
import type { BusinessRecord } from '../../../../shared/api.interface';
import ProjectRelationGroups from './ProjectRelationGroups';

interface Props {
  operators: BusinessRecord[];
  contacts: BusinessRecord[];
  renderOperator: (row: BusinessRecord) => ReactNode;
  renderContact: (row: BusinessRecord) => ReactNode;
}
function operatorIds(row: BusinessRecord, field: string): string[] {
  const value = row.values[field];
  return Array.isArray(value) ? value : [];
}
export default function ProjectPeoplePanel({
  operators,
  contacts,
  renderOperator,
  renderContact,
}: Props) {
  const assigned = new Set<string>();
  const shownOperators = new Set<string>();
  const ordered: BusinessRecord[] = [...operators].sort(
    (a: BusinessRecord, b: BusinessRecord) =>
      Number(b.effectiveStatus === '当前有效') -
      Number(a.effectiveStatus === '当前有效'),
  );
  const contactBlocks = new Map<string, BusinessRecord[]>();
  for (const row of ordered) {
    const ids = operatorIds(row, '运营／使用方');
    if (ids.length !== 1 || shownOperators.has(ids[0])) continue;
    shownOperators.add(ids[0]);
    const linked = contacts.filter((contact: BusinessRecord) => {
      const units = operatorIds(contact, '对接运营／使用方');
      return units.length === 1 && units[0] === ids[0];
    });
    linked.forEach((contact: BusinessRecord) => assigned.add(contact.id));
    contactBlocks.set(row.id, linked);
  }
  const unassigned: BusinessRecord[] = contacts.filter(
    (row: BusinessRecord) => !operatorIds(row, '对接运营／使用方').length,
  );
  const other: BusinessRecord[] = contacts.filter(
    (row: BusinessRecord) => !assigned.has(row.id) && !unassigned.includes(row),
  );
  return (
    <div className="project-people-panel">
      <ProjectRelationGroups
        rows={operators}
        renderCard={(row: BusinessRecord) => (
          <div className="operator-contact-set" key={row.id}>
            {renderOperator(row)}
            {contactBlocks.has(row.id) && (
              <div className="operator-project-contacts">
                <h4>
                  该运营／使用方的项目联系人（{contactBlocks.get(row.id).length}
                  ）
                </h4>
                {contactBlocks.get(row.id).length ? (
                  contactBlocks.get(row.id).map(renderContact)
                ) : (
                  <p className="relation-group-empty">
                    尚未登记归属该运营／使用方的项目联系人
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      />
      <section
        className="project-only-contacts"
        aria-label="未登记运营使用方的项目联系人"
      >
        <h3>
          未登记运营／使用方的项目联系人 <span>{unassigned.length}</span>
        </h3>
        <ProjectRelationGroups rows={unassigned} renderCard={renderContact} />
      </section>
      {other.length > 0 && (
        <section
          className="project-only-contacts"
          aria-label="其他归属的项目联系人"
        >
          <h3>
            其他已登记归属的项目联系人 <span>{other.length}</span>
          </h3>
          <ProjectRelationGroups rows={other} renderCard={renderContact} />
        </section>
      )}
    </div>
  );
}
