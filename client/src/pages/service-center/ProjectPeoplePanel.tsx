import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import type { BusinessRecord, EntityKey } from '@shared/api.interface';
import { display } from './RecordEditor';
import './project-people.css';

interface Props {
  operators: BusinessRecord[];
  contacts: BusinessRecord[];
  linkArchives: boolean;
  renderActions: (row: BusinessRecord, key: EntityKey) => ReactNode;
}

function relationIds(row: BusinessRecord, field: string): string[] {
  const value = row.values[field];
  return Array.isArray(value) ? value : [];
}
function statusRank(row: BusinessRecord): number {
  const status = row.effectiveStatus;
  if (status === '当前有效') return 0;
  return !status || status === '待核实' || status === '日期异常' ? 1 : 2;
}
function isProjectAdmin(row: BusinessRecord): boolean {
  return row.values['客户项目管理员'] === true;
}
function fieldText(row: BusinessRecord, field: string): string {
  const value = display(row, field);
  return value === '—' ? '' : value;
}
function period(row: BusinessRecord): string {
  const start = fieldText(row, '生效日期');
  const end = fieldText(row, '结束日期');
  return start && end ? start + ' 至 ' + end : start ? '自 ' + start : end ? '至 ' + end : '';
}
function Status({ row }: { row: BusinessRecord }) {
  return <span className={'status-pill ' + (statusRank(row) === 0 ? 'active' : 'pending')}>
    {row.effectiveStatus || '待核实'}
  </span>;
}
function ArchiveName({ row, contact, enabled }: { row: BusinessRecord; contact: boolean; enabled: boolean }) {
  const field = contact ? '联系人' : '运营／使用方';
  const id = relationIds(row, field)[0];
  const name = fieldText(row, field) || field + '未登记';
  return id && enabled ? <Link to={'/directory/' + (contact ? 'contacts' : 'parties') + '/' + id}>{name}</Link> : name;
}

export default function ProjectPeoplePanel({ operators, contacts, linkArchives, renderActions }: Props) {
  const assigned = new Set<string>();
  const ordered = [...operators].sort((a, b) => statusRank(a) - statusRank(b));
  const groups = new Map<string, { operators: BusinessRecord[]; contacts: BusinessRecord[] }>();
  const operatorsById = new Map<string, string>();
  for (const row of ordered) {
    const ids = relationIds(row, '运营／使用方');
    const key = ids.length === 1 ? ids[0] : row.id;
    const group = groups.get(key);
    if (group) group.operators.push(row);
    else groups.set(key, { operators: [row], contacts: [] });
    if (ids.length === 1) operatorsById.set(ids[0], key);
  }
  for (const row of contacts) {
    const ids = relationIds(row, '对接运营／使用方');
    if (ids.length !== 1) continue;
    const key = operatorsById.get(ids[0]);
    const group = key ? groups.get(key) : undefined;
    if (group) {
      group.contacts.push(row);
      assigned.add(row.id);
    }
  }

  const contactList = (rows: BusinessRecord[], showOperator = false) => {
    const ordered = [...rows].sort((a, b) => Number(isProjectAdmin(b)) - Number(isProjectAdmin(a)));
    const list = (items: BusinessRecord[]) => (
      <ul className="people-contact-list">
        {items.map(row => {
          const phone = fieldText(row, '联系电话');
          const position = fieldText(row, '原系统职位');
          const dates = period(row);
          return <li key={row.id} className="people-contact-row">
            <div className="people-contact-name">
              <strong><ArchiveName row={row} contact enabled={linkArchives} /></strong>
              {isProjectAdmin(row) && <span className="primary-tag">客户项目管理员</span>}
            </div>
            <span>{fieldText(row, '项目职责') || '—'}</span>
            <span className="people-phone">
              {phone && /^[+\d\s-]{6,}$/.test(phone)
                ? <UniversalLink to={'tel:' + phone.replace(/\s/g, '')}>{phone}</UniversalLink>
                : phone || '—'}
            </span>
            <div className="people-contact-end"><Status row={row} />{renderActions(row, 'contactRelations')}</div>
            {showOperator && <div className="people-contact-extra">对接方　{fieldText(row, '对接运营／使用方') || '—'}</div>}
            {(position || dates) && <details className="people-contact-extra">
              <summary>更多信息</summary>
              {position && <div>原系统职位　{position}</div>}
              {dates && <div>有效期　{dates}</div>}
            </details>}
          </li>;
        })}
      </ul>
    );
    const active = ordered.filter(row => statusRank(row) === 0);
    const pending = ordered.filter(row => statusRank(row) === 1);
    const historical = ordered.filter(row => statusRank(row) === 2);
    return <>
      {active.length > 0 && list(active)}
      {pending.length > 0 && <details className="people-contact-fold" open={!active.length || pending.some(isProjectAdmin)}>
        <summary>待核实 <span>{pending.length} 位</span></summary>
        {list(pending)}
      </details>}
      {historical.length > 0 && <details className="people-contact-fold">
        <summary>历史及其他 <span>{historical.length} 位</span></summary>
        {list(historical)}
      </details>}
    </>;
  };

  const operatorDetail = (row: BusinessRecord) => {
    const scope = fieldText(row, '负责范围');
    const dates = period(row);
    return (scope || dates) && <div className="people-operator-meta">
      {scope && <span>负责范围　{scope}</span>}
      {dates && <span>有效期　{dates}</span>}
    </div>;
  };
  const unassigned = contacts.filter(row => !relationIds(row, '对接运营／使用方').length);
  const other = contacts.filter(row => !assigned.has(row.id) && relationIds(row, '对接运营／使用方').length);
  return <div className="project-people-panel compact-people">
    {!operators.length && !contacts.length && <p className="people-empty">暂无运营方与项目联系人</p>}
    {[...groups.entries()].map(([key, group]) => {
      const [primary, ...additional] = group.operators;
      return <section className="people-group" key={key}>
        <div className="people-group-heading">
          <h3><ArchiveName row={primary} contact={false} enabled={linkArchives} /></h3>
          <Status row={primary} />
          <span className="people-count">{group.contacts.length} 位联系人</span>
          {renderActions(primary, 'partyRelations')}
        </div>
        {operatorDetail(primary)}
        {group.contacts.length > 0 && contactList(group.contacts)}
        {additional.length > 0 && <details className="people-contact-fold">
          <summary>该运营方的其他项目关系 <span>{additional.length} 条</span></summary>
          {additional.map(row => <div key={row.id} className="people-additional-relation">
            <Status row={row} />{operatorDetail(row)}{renderActions(row, 'partyRelations')}
          </div>)}
        </details>}
      </section>;
    })}
    {unassigned.length > 0 && <section className="people-group">
      <div className="people-group-heading"><h3>未关联运营方</h3><span className="people-count">{unassigned.length} 位联系人</span></div>
      {contactList(unassigned)}
    </section>}
    {other.length > 0 && <section className="people-group">
      <div className="people-group-heading"><h3>其他对接方</h3><span className="people-count">{other.length} 位联系人</span></div>
      {contactList(other, true)}
    </section>}
  </div>;
}
