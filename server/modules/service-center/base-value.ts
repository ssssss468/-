import type {
  BusinessRecord,
  EntityDefinition,
  FieldDefinition,
  FieldValue,
} from '@shared/api.interface';

export interface BaseRow {
  record_id?: string;
  fields: Record<string, unknown>;
}
export function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number')
    return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join('、');
  if (typeof value === 'object') {
    if ('text' in value) return text(value.text);
    if ('value' in value) return text(value.value);
    if ('name' in value) return text(value.name);
  }
  return '';
}
export function numberField(value: unknown): number | '' {
  if (value === null || value === undefined || value === '') return '';
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : '';
}
export function ids(value: unknown): string[] {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    if ('link_record_ids' in value) return ids(value.link_record_ids);
    if ('record_ids' in value) return ids(value.record_ids);
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown): string[] => {
    if (typeof item === 'string' && /^rec[a-zA-Z0-9]+$/.test(item))
      return [item];
    if (typeof item === 'object' && item !== null) {
      if ('record_ids' in item && Array.isArray(item.record_ids))
        return ids(item.record_ids);
      if ('id' in item && typeof item.id === 'string') return [item.id];
      if ('record_id' in item && typeof item.record_id === 'string')
        return [item.record_id];
    }
    return [];
  });
}
const LINK_ID_PATTERN =
  /^(rec[a-zA-Z0-9]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
export function linkIds(value: unknown): string[] {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    if ('link_record_ids' in value) return linkIds(value.link_record_ids);
    if ('record_ids' in value) return linkIds(value.record_ids);
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown): string[] => {
    if (typeof item === 'string' && LINK_ID_PATTERN.test(item)) return [item];
    if (typeof item === 'object' && item !== null) {
      if ('record_ids' in item && Array.isArray(item.record_ids))
        return linkIds(item.record_ids);
      if ('id' in item && typeof item.id === 'string') return [item.id];
      if ('record_id' in item && typeof item.record_id === 'string')
        return [item.record_id];
    }
    return [];
  });
}
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
});
export function date(value: unknown): string {
  if (
    typeof value === 'number' ||
    (typeof value === 'string' && /^\d{13}$/.test(value))
  ) {
    return dayFormat.format(new Date(Number(value)));
  }
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)
    ? value.slice(0, 10)
    : '';
}
export function dateTime(value: unknown): string {
  if (
    typeof value === 'number' ||
    (typeof value === 'string' && /^\d{13}$/.test(value))
  ) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date(Number(value)));
    const pick = (type: string) => parts.find(part => part.type === type)?.value ?? '';
    return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}`;
  }
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)
    ? value.slice(0, 16).replace('T', ' ')
    : '';
}
export function effectiveStatus(
  values: Record<string, unknown>,
  partyValid: boolean,
  today: string,
): string {
  if (ids(values['所属项目']).length !== 1) return '待核实';
  const entityIds: string[] = ids(values['运营／使用方'] ?? values['联系人']);
  if (entityIds.length !== 1) return '待核实';
  if (text(values['关系确认状态']) === '停用') return '已结束';
  if (text(values['关系确认状态']) !== '有效' || !partyValid) return '待核实';
  const start: string = date(values['生效日期']);
  const end: string = date(values['结束日期']);
  if (start && end && end < start) return '日期异常';
  if (start && start > today) return '未生效';
  if (end && end < today) return '已结束';
  return '当前有效';
}
export function projectRow(
  row: BaseRow,
  def: Pick<EntityDefinition, 'nameField' | 'fields'>,
): BusinessRecord {
  const values: Record<string, FieldValue> = {};
  for (const field of def.fields) {
    const raw: unknown = row.fields[field.key];
    if (field.type === 'link') values[field.key] = ids(raw);
    else if (field.type === 'checkbox') values[field.key] = raw === true;
    else if (field.type === 'date') values[field.key] = date(raw);
    else if (field.type === 'multiSelect')
      values[field.key] = Array.isArray(raw)
        ? raw.map(text)
        : text(raw)
          ? [text(raw)]
          : [];
    else values[field.key] = text(raw);
  }
  return {
    id: row.record_id ?? '',
    name: text(row.fields[def.nameField]),
    values,
    labels: {},
  };
}
export function validateValues(
  def: EntityDefinition,
  source: Record<string, FieldValue>,
  creating: boolean,
): Record<string, FieldValue> {
  const result: Record<string, FieldValue> = {};
  for (const [key, value] of Object.entries(source)) {
    const f: FieldDefinition | undefined = def.fields.find(
      (item: FieldDefinition) => item.key === key,
    );
    if (!f || f.readOnly) throw new Error('不能修改字段：' + key);
    if (f.type === 'checkbox') {
      if (typeof value !== 'boolean') throw new Error(key + '必须为勾选值');
    } else if (f.type === 'link' || f.type === 'multiSelect') {
      if (
        !Array.isArray(value) ||
        value.some((item: string) => typeof item !== 'string')
      )
        throw new Error(key + '格式错误');
      if (
        f.type === 'link' &&
        (value.some((item: string) => !/^rec[a-zA-Z0-9]+$/.test(item)) ||
          (!f.multiple && value.length > 1))
      )
        throw new Error(key + '请选择一条有效档案');
      if (
        f.type === 'multiSelect' &&
        value.some((item: string) => !f.options?.includes(item))
      )
        throw new Error(key + '含无效选项');
    } else {
      if (typeof value !== 'string' || value.length > 8000)
        throw new Error(key + '格式错误或内容过长');
      if (f.type === 'select' && value && !f.options?.includes(value))
        throw new Error(key + '选项无效');
      if (
        f.type === 'date' &&
        value &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          new Date(value).toISOString().slice(0, 10) !== value)
      )
        throw new Error(key + '日期无效');
    }
    result[key] = typeof value === 'string' ? value.trim() : value;
  }
  for (const f of def.fields) {
    const current: FieldValue | undefined = result[f.key];
    if (
      f.required &&
      (creating || f.key in result) &&
      (!current || (Array.isArray(current) && current.length === 0))
    )
      throw new Error('请填写' + f.label);
  }
  const start: string = text(result['生效日期']);
  const end: string = text(result['结束日期']);
  if (start && end && end < start) throw new Error('结束日期不能早于生效日期');
  return result;
}
